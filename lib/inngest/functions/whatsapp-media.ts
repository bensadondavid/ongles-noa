import { put, del } from "@vercel/blob";
import { prisma } from "@/lib/data/prisma";
import { preparePhoto } from "@/lib/whatsapp/photo";
import { getWhatsAppConfig } from "@/lib/whatsapp/config";
import {
  privateBlobOptions,
  whatsappStoreId,
} from "@/lib/whatsapp/private-blob";
import {
  mediaType,
  readMedia,
  validMediaUrl,
} from "@/lib/whatsapp/media-policy";
import { inngest } from "../client";
import { mediaRequested } from "../events";

const inbox = prisma.whatsAppInboundMessage;

async function storeMedia(id: string) {
  const message = await inbox.findUnique({ where: { id } });
  if (!message?.mediaId || message.mediaStatus !== "pending") return;
  const storage = privateBlobOptions();
  const { accessToken, apiVersion, phoneNumberId } = getWhatsAppConfig();
  const options = {
    headers: { Authorization: "Bearer " + accessToken },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  } as const;
  const meta = await fetch(
    `https://graph.facebook.com/${apiVersion}/${message.mediaId}?phone_number_id=${phoneNumberId}`,
    options,
  );
  if (!meta.ok) throw new Error("Media lookup failed");
  const info = await meta.json();
  const mime = mediaType(message.type, info.mime_type);
  const limit = (message.type === "image" ? 5 : 16) * 1024 * 1024;
  if (!mime || Number(info.file_size) > limit) {
    await inbox.updateMany({
      where: { id, mediaStatus: "pending" },
      data: { mediaStatus: "unsupported" },
    });
    return;
  }
  const data = await readMedia(
    await fetch(validMediaUrl(info.url), options),
    limit,
  );
  if (info.file_size && Number(info.file_size) !== data.length)
    throw new Error("Incomplete media");
  const file =
    message.type === "image" ? await preparePhoto(data, mime) : { data, mime };
  const blob = await put("whatsapp/" + id, file.data, {
    access: "private",
    ...storage,
    contentType: file.mime,
    addRandomSuffix: true,
  });
  // Another attempt may have won, or the admin may have deleted the conversation.
  const saved = await inbox.updateMany({
    where: { id, mediaStatus: "pending" },
    data: {
      mediaStatus: "ready",
      mediaPath: blob.pathname,
      mediaStoredAt: new Date(),
      mediaSize: file.data.length,
      mediaMimeType: file.mime,
    },
  });
  if (!saved.count) await del(blob.pathname, storage);
}

export const downloadWhatsAppMedia = inngest.createFunction(
  {
    id: "download-whatsapp-media",
    triggers: mediaRequested,
    concurrency: 3,
    retries: 4,
    onFailure: async ({ event }) => {
      await inbox.updateMany({
        where: { id: event.data.event.data.id, mediaStatus: "pending" },
        data: { mediaStatus: "failed" },
      });
    },
  },
  async ({ event }) => {
    // Keep the bytes and temporary URLs out of Inngest step results.
    if (!whatsappStoreId()) return;
    try {
      await storeMedia(event.data.id);
    } catch {
      throw new Error("WhatsApp media import failed");
    }
  },
);

// Recover even when dispatch failed after the webhook committed the message.
export const recoverWhatsAppMedia = inngest.createFunction(
  {
    id: "recover-whatsapp-media",
    triggers: { cron: "0 * * * *" },
  },
  async ({ step }) => {
    if (!whatsappStoreId()) return;
    const rows = await step.run("pending", () =>
      inbox.findMany({
        where: {
          mediaStatus: "pending",
          createdAt: { lt: new Date(Date.now() - 300000) },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true },
        take: 50,
      }),
    );
    if (rows.length)
      await step.sendEvent(
        "recover",
        rows.map(({ id }) => mediaRequested.create({ id })),
      );
  },
);
