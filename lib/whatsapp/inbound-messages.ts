import { inngest } from "@/lib/inngest/client";
import { mediaRequested } from "@/lib/inngest/events";
import { prisma } from "@/lib/data/prisma";
import { sendNewWhatsAppMessagePush } from "@/lib/push/admin-push";
import type { InboundMessage } from "./webhook-payload";

export async function persistInboundMessages(messages: InboundMessage[]) {
  if (messages.length === 0) return;

  for (const message of messages) {
    const [created] = await prisma.whatsAppInboundMessage.createManyAndReturn({
      select: { id: true },
      data: [message],
      skipDuplicates: true,
    });
    if (!created) continue;
    if (message.mediaStatus === "pending") {
      try {
        await inngest.send(mediaRequested.create({ id: created.id }));
      } catch {
        console.error("WhatsApp media queued for recovery");
      }
    }

    try {
      await sendNewWhatsAppMessagePush(message);
    } catch (error) {
      // Le webhook reste acquitté après l'enregistrement du message.
      console.error(
        "Impossible de notifier le message WhatsApp entrant :",
        error,
      );
    }
  }
}
