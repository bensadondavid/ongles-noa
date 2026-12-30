"use server";

import { revalidatePath } from "next/cache";
import { del } from "@vercel/blob";
import { privateBlobOptions } from "@/lib/whatsapp/private-blob";
import { inngest } from "@/lib/inngest/client";
import { mediaRequested } from "@/lib/inngest/events";
import { z } from "zod";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";
import { isWhatsAppReplyWindowOpen } from "@/lib/whatsapp/reply-window";

const replySchema = z.object({
  inboundMessageId: z.string().min(1),
  text: z.string().trim().min(1).max(4_096),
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
    text: formData.get("text"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Écris un message de 1 à 4 096 caractères.",
    };
  }

  const inboundMessage = await prisma.whatsAppInboundMessage.findUnique({
    where: { id: parsed.data.inboundMessageId },
    select: { fromPhone: true, messageId: true },
  });

  if (!inboundMessage) {
    return { status: "error", message: "Ce message n’existe plus." };
  }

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
  try {
    result = await sendWhatsAppText({
      phone: inboundMessage.fromPhone,
      text: parsed.data.text,
      replyToMessageId: inboundMessage.messageId,
    });
  } catch (error) {
    console.error("Échec de la réponse WhatsApp", error);
    return {
      status: "error",
      message: "L’envoi WhatsApp a échoué. Réessaie dans quelques instants.",
    };
  }

  try {
    await prisma.whatsAppOutboundMessage.create({
      data: {
        messageId: result.id,
        toPhone: inboundMessage.fromPhone,
        text: parsed.data.text,
        replyToMessageId: inboundMessage.messageId,
        status: result.status,
      },
    });
  } catch (error) {
    console.error("Réponse WhatsApp envoyée mais non enregistrée", error);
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
      select: { id: true },
    }),
  ]);
  const paths = incoming.flatMap((row) =>
    row.mediaPath ? [row.mediaPath] : [],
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
  return prisma.$queryRaw<ChatMessage[]>`
    SELECT * FROM (
      SELECT id, true AS incoming, "receivedAt" AS time, text, type, "mediaStatus",
        "mediaFilename", "mediaMimeType", "readAt" IS NULL AS unread
      FROM "WhatsAppInboundMessage" WHERE "fromPhone" = ${phone}
      UNION ALL
      SELECT id, false, "sentAt", text, 'text', NULL, NULL, NULL, false
      FROM "WhatsAppOutboundMessage" WHERE "toPhone" = ${phone}
    ) history
    WHERE (${cursor?.time ?? null}::timestamp IS NULL OR
      (time,id) < (${cursor?.time ?? null}::timestamp,${cursor?.id ?? ""}))
    ORDER BY time DESC, id DESC LIMIT 50`;
}

export async function loadMediaStates(ids: string[]) {
  await verifAdmin();
  const requested = z.array(z.string().max(100)).max(50).parse(ids);
  return prisma.whatsAppInboundMessage.findMany({
    where: { id: { in: requested } },
    select: { id: true, mediaStatus: true, mediaMimeType: true },
  });
}
