"use server";

import { photoExpiry } from "@/lib/whatsapp/photo-expiry";
import { revalidatePath } from "next/cache";
import { isVoiceNote } from "@/lib/whatsapp/voice";
import { del, put } from "@vercel/blob";
import { privateBlobOptions } from "@/lib/whatsapp/private-blob";
import { inngest } from "@/lib/inngest/client";
import { mediaRequested } from "@/lib/inngest/events";
import { z } from "zod";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { sendWhatsAppText, sendWhatsAppVoice } from "@/lib/whatsapp/cloud-api";
import { isWhatsAppReplyWindowOpen } from "@/lib/whatsapp/reply-window";

const replySchema = z.object({
  inboundMessageId: z.string().min(1),
  text: z.string().trim().max(4_096),
  quoteId: z.string().min(1).max(100).optional(),
  voice: z.instanceof(File).optional(),
});

const phoneSchema = z.string().regex(/^[1-9]\d{6,14}$/);

export type ReplyState = {
  status: "idle" | "success" | "error";
  message: string;
};

export async function replyToWhatsAppMessage(
  _previousState: ReplyState,
  formData: FormData,
): Promise<ReplyState> {
  await verifAdmin();

  const parsed = replySchema.safeParse({
    inboundMessageId: formData.get("inboundMessageId"),
    text: formData.get("text") ?? "",
    quoteId: formData.get("quoteId") ?? undefined,
    voice: formData.get("voice") ?? undefined,
  });

  if (
    !parsed.success ||
    Boolean(parsed.data.text) === Boolean(parsed.data.voice)
  ) {
    return {
      status: "error",
      message: "Écris un message de 1 à 4 096 caractères.",
    };
  }

  const { voice, quoteId } = parsed.data;
  if (voice && !(await isVoiceNote(voice)))
    return { status: "error", message: "Vocal invalide ou trop volumineux." };

  const inboundMessage = await prisma.whatsAppInboundMessage.findUnique({
    where: { id: parsed.data.inboundMessageId },
    select: { fromPhone: true, messageId: true },
  });

  if (!inboundMessage) {
    return { status: "error", message: "Ce message n’existe plus." };
  }

  const phone = inboundMessage.fromPhone;
  // Never trust a client-supplied WhatsApp ID or quote another customer's thread.
  const quote = quoteId
    ? ((await prisma.whatsAppInboundMessage.findFirst({
        where: { id: quoteId, fromPhone: phone },
        select: { messageId: true },
      })) ??
      (await prisma.whatsAppOutboundMessage.findFirst({
        where: { id: quoteId, toPhone: phone },
        select: { messageId: true },
      })))
    : null;
  if (quoteId && !quote)
    return {
      status: "error",
      message: "Le message cité est introuvable dans cette conversation.",
    };
  const replyToMessageId = quote?.messageId;

  const latestInbound = await prisma.whatsAppInboundMessage.findFirst({
    where: { fromPhone: inboundMessage.fromPhone },
    orderBy: { receivedAt: "desc" },
    select: { receivedAt: true },
  });

  if (!latestInbound || !isWhatsAppReplyWindowOpen(latestInbound.receivedAt)) {
    return {
      status: "error",
      message:
        "La fenêtre de réponse de 24 h est terminée. Il faut envoyer un modèle approuvé.",
    };
  }

  let result: Awaited<ReturnType<typeof sendWhatsAppText>>;
  let voicePath: string | undefined;
  try {
    if (voice) {
      const stored = await put(
        "whatsapp/sent/" + crypto.randomUUID() + ".ogg",
        voice,
        {
          ...privateBlobOptions(),
          access: "private",
          contentType: "audio/ogg",
        },
      );
      voicePath = stored.pathname;
    }
  } catch {
    return {
      status: "error",
      message: "Stockage privé indisponible. Le vocal n’a pas été envoyé.",
    };
  }
  try {
    result = voice
      ? await sendWhatsAppVoice({ phone, voice, replyToMessageId })
      : await sendWhatsAppText({
          phone,
          text: parsed.data.text,
          replyToMessageId,
        });
  } catch {
    if (voicePath)
      await del(voicePath, privateBlobOptions()).catch(() =>
        console.error("Failed to clean up WhatsApp voice note"),
      );
    return {
      status: "error",
      message: "Envoi non confirmé. Vérifie la réception avant de réessayer.",
    };
  }

  try {
    await prisma.whatsAppOutboundMessage.create({
      data: {
        messageId: result.id,
        toPhone: inboundMessage.fromPhone,
        text: voice ? "Message vocal" : parsed.data.text,
        voicePath,
        voiceSize: voice?.size,
        replyToMessageId,
        status: result.status,
      },
    });
  } catch {
    console.error("WhatsApp reply accepted but history update failed");
    if (voicePath)
      await del(voicePath, privateBlobOptions()).catch(() =>
        console.error("Failed to clean up WhatsApp voice note"),
      );
    return {
      status: "success",
      message: "Message envoyé, mais l’historique n’a pas pu être mis à jour.",
    };
  }

  revalidatePath("/dashboard/messages");
  return {
    status: "success",
    message: "Message accepté par WhatsApp. Livraison en cours.",
  };
}

export async function deleteWhatsAppConversation(phone: string) {
  await verifAdmin();

  const parsedPhone = phoneSchema.safeParse(phone);
  if (!parsedPhone.success) {
    throw new Error("Numéro WhatsApp invalide");
  }

  // Delete only the snapshot shown at confirmation. Newly arriving messages survive.
  const [incoming, outgoing] = await prisma.$transaction([
    prisma.whatsAppInboundMessage.findMany({
      where: { fromPhone: phone },
      select: { id: true, mediaPath: true },
    }),
    prisma.whatsAppOutboundMessage.findMany({
      where: { toPhone: phone },
      select: { id: true, voicePath: true },
    }),
  ]);
  const paths = incoming.flatMap((row) =>
    row.mediaPath ? [row.mediaPath] : [],
  );
  paths.push(
    ...outgoing.flatMap((row) => (row.voicePath ? [row.voicePath] : [])),
  );
  if (paths.length) await del(paths, { ...privateBlobOptions() });
  await prisma.$transaction(async (tx) => {
    const removed = await tx.whatsAppInboundMessage.deleteMany({
      where: {
        id: { in: incoming.map((row) => row.id) },
        OR: [{ mediaPath: null }, { mediaPath: { in: paths } }],
      },
    });
    // Retry deletion if a pending file finished uploading during cleanup.
    if (removed.count !== incoming.length)
      throw new Error("Conversation changed");
    await tx.whatsAppOutboundMessage.deleteMany({
      where: { id: { in: outgoing.map((row) => row.id) } },
    });
  });
  revalidatePath("/dashboard/messages");
}

export async function retryMedia(id: string) {
  await verifAdmin();
  const result = await prisma.whatsAppInboundMessage.updateMany({
    where: { id, mediaStatus: "failed", mediaId: { not: null } },
    data: { mediaStatus: "pending" },
  });
  if (result.count)
    await inngest
      .send(mediaRequested.create({ id }))
      .catch(() => console.error("WhatsApp media queued for recovery"));
  revalidatePath("/dashboard/messages");
}

export async function markMessagesRead(ids: string[]) {
  await verifAdmin();
  const parsed = z.array(z.string().max(100)).max(500).parse(ids);
  await prisma.whatsAppInboundMessage.updateMany({
    where: { id: { in: parsed }, readAt: null },
    data: { readAt: new Date() },
  });
}

export type ChatMessage = {
  id: string;
  incoming: boolean;
  expiresAt: Date | null;
  quoteText: string | null;
  quoteType: string | null;
  time: Date;
  text: string | null;
  type: string;
  mediaStatus: string | null;
  mediaFilename: string | null;
  mediaMimeType: string | null;
  unread: boolean;
};

export async function loadMessages(
  phone: string,
  before?: { time: Date; id: string },
) {
  await verifAdmin();
  phoneSchema.parse(phone);
  const cursor = z
    .object({ time: z.date(), id: z.string().max(100) })
    .optional()
    .parse(before);
  // Merge both directions before applying the cursor so uneven threads have no gaps.
  const rows = await prisma.$queryRaw<
    (Omit<ChatMessage, "expiresAt"> & { mediaStoredAt: Date | null })[]
  >`
    WITH page AS (
      SELECT * FROM (
        SELECT id, true AS incoming, "receivedAt" AS time, text, type, "mediaStatus",
          "mediaFilename", "mediaMimeType", "readAt" IS NULL AS unread, "replyToMessageId","mediaStoredAt"
        FROM "WhatsAppInboundMessage" WHERE "fromPhone" = ${phone}
        UNION ALL
        SELECT id, false, "sentAt", CASE WHEN "voiceSize" IS NULL THEN text END,
          CASE WHEN "voiceSize" IS NULL THEN 'text' ELSE 'audio' END,
          CASE WHEN "voicePath" IS NOT NULL THEN 'ready' WHEN "voiceSize" IS NOT NULL THEN 'expired' END, NULL,
          CASE WHEN "voicePath" IS NOT NULL THEN 'audio/ogg' END, false, "replyToMessageId",NULL
        FROM "WhatsAppOutboundMessage" WHERE "toPhone" = ${phone}
      ) history
      WHERE (${cursor?.time ?? null}::timestamp IS NULL OR
        (time,id) < (${cursor?.time ?? null}::timestamp,${cursor?.id ?? ""}))
      ORDER BY time DESC, id DESC LIMIT 50
    )
    SELECT p.id,p.incoming,p.time,p.text,p.type,p."mediaStatus",p."mediaFilename",p."mediaMimeType",p.unread,p."mediaStoredAt",
      left(coalesce(i.text,o.text),140) AS "quoteText",
      coalesce(i.type,CASE WHEN o.id IS NOT NULL THEN 'text' END) AS "quoteType"
    FROM page p
    LEFT JOIN "WhatsAppInboundMessage" i ON i."messageId"=p."replyToMessageId" AND i."fromPhone"=${phone}
    LEFT JOIN "WhatsAppOutboundMessage" o ON o."messageId"=p."replyToMessageId" AND o."toPhone"=${phone}
    ORDER BY p.time DESC,p.id DESC`;
  return rows.map(({ mediaStoredAt, ...row }) => ({
    ...row,
    expiresAt: row.type === "image" ? photoExpiry(mediaStoredAt) : null,
  }));
}

export async function loadMediaStates(ids: string[]) {
  await verifAdmin();
  const requested = z.array(z.string().max(100)).max(50).parse(ids);
  const rows = await prisma.whatsAppInboundMessage.findMany({
    where: { id: { in: requested } },
    select: {
      id: true,
      mediaStatus: true,
      mediaMimeType: true,
      mediaStoredAt: true,
      type: true,
    },
  });
  return rows.map(({ mediaStoredAt, ...row }) => ({
    ...row,
    expiresAt: row.type === "image" ? photoExpiry(mediaStoredAt) : null,
  }));
}
