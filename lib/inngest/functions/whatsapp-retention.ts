import { del } from "@vercel/blob";
import { prisma } from "@/lib/data/prisma";
import { privateBlobOptions } from "@/lib/whatsapp/private-blob";
import { planRetention, type StoredMedia } from "@/lib/whatsapp/retention";
import { inngest } from "../client";

// Run at the same minute as recovery to avoid a separate Neon wake-up.
// Keep paths local to this invocation, never in Inngest event data or results.
export const cleanWhatsAppMedia = inngest.createFunction(
  {
    id: "clean-whatsapp-media",
    triggers: { cron: "TZ=Asia/Jerusalem 0 4 * * *" },
    concurrency: 1,
    retries: 3,
  },
  async () => {
    const files = await prisma.$queryRaw<StoredMedia[]>`
    SELECT "mediaPath" AS path, type AS kind, "mediaStoredAt" AS "storedAt", "mediaSize" AS bytes
    FROM "WhatsAppInboundMessage" WHERE "mediaStatus"='ready' AND "mediaPath" IS NOT NULL
    UNION ALL
    SELECT "voicePath", 'audio', "sentAt", "voiceSize"
    FROM "WhatsAppOutboundMessage" WHERE "voicePath" IS NOT NULL
 `;
    const { paths, total, remaining } = planRetention(files, new Date());
    if (!paths.length) return { deleted: 0, total };
    const storage = privateBlobOptions();
    // Pathnames are unique per upload. Delete Blob first so a failed request remains retryable.
    for (let offset = 0; offset < paths.length; offset += 100) {
      const batch = paths.slice(offset, offset + 100);
      await del(batch, storage);
      await prisma.$transaction([
        prisma.whatsAppInboundMessage.updateMany({
          where: { mediaPath: { in: batch }, mediaStatus: "ready" },
          data: { mediaPath: null, mediaStatus: "expired", mediaId: null },
        }),
        prisma.whatsAppOutboundMessage.updateMany({
          where: { voicePath: { in: batch } },
          data: { voicePath: null },
        }),
      ]);
    }
    return { deleted: paths.length, total, remaining };
  },
);
