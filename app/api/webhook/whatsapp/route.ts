import { createHmac, timingSafeEqual } from "node:crypto";
import {
  extractInboundMessages,
  isWhatsAppEvent,
  logMessageStatuses,
} from "../../../../lib/whatsapp/webhook-payload.ts";

function getRequiredWebhookEnv(name: string) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Variable d'environnement manquante : ${name}`);
  }

  return value;
}

function hasValidMetaSignature(payload: string, signature: string | null) {
  if (!signature?.startsWith("sha256=")) {
    return false;
  }

  const expectedSignature = `sha256=${createHmac(
    "sha256",
    getRequiredWebhookEnv("META_APP_SECRET"),
  )
    .update(payload, "utf8")
    .digest("hex")}`;

  const received = Buffer.from(signature, "utf8");
  const expected = Buffer.from(expectedSignature, "utf8");

  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (
    mode !== "subscribe" ||
    !challenge ||
    token !== getRequiredWebhookEnv("WHATSAPP_VERIFY_TOKEN")
  ) {
    return new Response("Forbidden", { status: 403 });
  }

  return new Response(challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function POST(request: Request) {
  const payload = await request.text();

  if (!hasValidMetaSignature(payload, request.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: unknown;
  try {
    event = JSON.parse(payload) as unknown;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (!isWhatsAppEvent(event)) {
    return new Response("Ignored", { status: 200 });
  }

  const inboundMessages = extractInboundMessages(event);
  if (inboundMessages.length > 0) {
    const { persistInboundMessages } = await import(
      "@/lib/whatsapp/inbound-messages"
    );
    await persistInboundMessages(inboundMessages);
  }

  const failedIds = logMessageStatuses(event);
  if (failedIds.length) {
    const { prisma } = await import("@/lib/data/prisma");
    const failedAt = new Date();
    // Only the current provider ID can release a claim for manual retry.
    await prisma.$transaction([
      // A delayed failure for an old slot must never affect its replacement.
      prisma.appointment.updateMany({
        where: {
          OR: failedIds.map((id) => ({
            reminderTracking: { path: ["messageId"], equals: id },
          })),
        },
        data: { reminderTracking: { failedAt: failedAt.toISOString() } },
      }),
      prisma.waitlistEntry.updateMany({
        where: { slotMessageId: { in: failedIds } },
        data: { slotFailedAt: failedAt, notifiedAt: null, slotClaimedAt: null, slotMessageId: null },
      }),
      prisma.waitlistEntry.updateMany({
        where: { warningMessageId: { in: failedIds } },
        data: { warningFailedAt: failedAt, warnedAt: null, warningClaimedAt: null, warningMessageId: null },
      }),
    ]);
  }
  console.info("Webhook WhatsApp reçu et vérifié");

  return new Response("EVENT_RECEIVED", { status: 200 });
}
