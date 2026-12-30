import { mediaType } from "./media-policy.ts";
const WHATSAPP_MESSAGE_ID_PATTERN = /^wamid\.[A-Za-z0-9+/=_-]{1,512}$/;
const WHATSAPP_PHONE_PATTERN = /^[1-9]\d{6,14}$/;

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function isWhatsAppEvent(event: unknown) {
  return asRecord(event).object === "whatsapp_business_account";
}

export type InboundMessage = {
  messageId: string;
  fromPhone: string;
  replyToMessageId?: string;
  profileName?: string;
  type: string;
  text?: string;
  receivedAt: Date;
  mediaId?: string;
  mediaMimeType?: string;
  mediaFilename?: string;
  mediaStatus?: string;
  isVoice?: boolean;
};

function getInboundMessageText(message: Record<string, unknown>) {
  const interactive = asRecord(message.interactive);
  const candidates = [
    asRecord(message.text).body,
    asRecord(message.button).text,
    asRecord(interactive.button_reply).title,
    asRecord(interactive.list_reply).title,
    asRecord(message.image).caption,
    asRecord(message.video).caption,
    asRecord(message.document).caption,
    asRecord(message.reaction).emoji,
  ];

  const text = candidates.find(
    (candidate): candidate is string =>
      typeof candidate === "string" && Boolean(candidate.trim()),
  );

  return text?.trim().slice(0, 4096);
}

export function extractInboundMessages(event: unknown): InboundMessage[] {
  const messages: InboundMessage[] = [];

  for (const entry of asArray(asRecord(event).entry)) {
    for (const change of asArray(asRecord(entry).changes)) {
      const value = asRecord(asRecord(change).value);
      const contactNames = new Map<string, string>();

      for (const item of asArray(value.contacts)) {
        const contact = asRecord(item);
        const profileName = asRecord(contact.profile).name;
        if (
          typeof contact.wa_id === "string" &&
          WHATSAPP_PHONE_PATTERN.test(contact.wa_id) &&
          typeof profileName === "string" &&
          profileName.trim()
        ) {
          contactNames.set(contact.wa_id, profileName.trim().slice(0, 200));
        }
      }

      for (const item of asArray(value.messages)) {
        const message = asRecord(item);
        if (
          typeof message.id !== "string" ||
          !WHATSAPP_MESSAGE_ID_PATTERN.test(message.id) ||
          typeof message.from !== "string" ||
          !WHATSAPP_PHONE_PATTERN.test(message.from) ||
          typeof message.timestamp !== "string" ||
          !/^\d{1,16}$/.test(message.timestamp)
        ) {
          continue;
        }

        const receivedAt = new Date(Number(message.timestamp) * 1000);
        if (Number.isNaN(receivedAt.getTime())) {
          continue;
        }

        const type =
          typeof message.type === "string" && message.type.length <= 50
            ? message.type
            : "unknown";
        const text = getInboundMessageText(message);

        const media = asRecord(message[type]);
        const isMedia = ["audio", "image", "video", "document"].includes(type);
        const mime = mediaType(type, media.mime_type);
        const mediaId =
          typeof media.id === "string" && /^\d{1,64}$/.test(media.id)
            ? media.id
            : undefined;
        const contextId = asRecord(message.context).id;
        messages.push({
          ...(typeof contextId === "string" &&
          WHATSAPP_MESSAGE_ID_PATTERN.test(contextId)
            ? { replyToMessageId: contextId }
            : {}),
          ...(isMedia
            ? {
                mediaId,
                mediaMimeType: mime ?? undefined,
                mediaFilename:
                  typeof media.filename === "string"
                    ? media.filename.slice(0, 200)
                    : undefined,
                isVoice: type === "audio" && media.voice === true,
                mediaStatus: !mediaId
                  ? "missing"
                  : media.mime_type && !mime
                    ? "unsupported"
                    : "pending",
              }
            : {}),
          messageId: message.id,
          fromPhone: message.from,
          profileName: contactNames.get(message.from),
          type,
          text,
          receivedAt,
        });
      }
    }
  }

  return messages;
}

export function logMessageStatuses(event: unknown) {
  const failedIds: string[] = [];
  for (const entry of asArray(asRecord(event).entry)) {
    for (const change of asArray(asRecord(entry).changes)) {
      const value = asRecord(asRecord(change).value);
      for (const item of asArray(value.statuses)) {
        const status = asRecord(item);
        if (
          typeof status.status !== "string" ||
          !["sent", "delivered", "read", "failed"].includes(status.status)
        ) {
          continue;
        }

        // Only log allowlisted fields. Meta error details can contain personal data.
        const messageId =
          typeof status.id === "string" &&
          WHATSAPP_MESSAGE_ID_PATTERN.test(status.id)
            ? status.id
            : undefined;
        const errorCodes = asArray(status.errors)
          .map((error) => asRecord(error).code)
          .filter(
            (code): code is number =>
              typeof code === "number" &&
              Number.isSafeInteger(code) &&
              code >= 0,
          );
        const log = JSON.stringify({
          event: "whatsapp.message_status",
          route: "/api/webhook/whatsapp",
          status: status.status,
          messageId,
          errorCodes,
        });

        if (status.status === "failed") {
          if (
            messageId && process.env.WHATSAPP_PHONE_NUMBER_ID &&
            asRecord(value.metadata).phone_number_id === process.env.WHATSAPP_PHONE_NUMBER_ID
          ) failedIds.push(messageId);
          console.error(log);
        } else {
          console.info(log);
        }
      }
    }
  }
  return failedIds;
}
