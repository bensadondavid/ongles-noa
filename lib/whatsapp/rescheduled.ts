import { DateTime } from "luxon";
import {
  normalizeWhatsAppPhoneNumber,
  sendWhatsAppTemplate,
  WhatsAppRejected,
} from "./cloud-api.ts";
import type { WhatsAppTemplateLanguage } from "./config.ts";

const bodies = {
  fr: "Bonjour 🌸\nTon rendez-vous chez noa-bensadon.art a été déplacé.\n\nAncien créneau : {{1}}\nNouveau créneau : {{2}}\n\nTon nouveau rendez-vous est confirmé. Si tu as une question, tu peux répondre à ce message.\nÀ bientôt, Noa 🤍",
  en: "Hello 🌸\nYour appointment with noa-bensadon.art has been rescheduled.\n\nPrevious appointment: {{1}}\nNew appointment: {{2}}\n\nThe new date and time are confirmed. If you have any questions, please reply to this message.\nSee you soon, Noa 🤍",
  he: "היי 🌸\nמועד התור שלך אצל noa-bensadon.art השתנה.\n\nהמועד הקודם: {{1}}\nהמועד החדש: {{2}}\n\nהתור במועד החדש מאושר. אם יש לך שאלה, אפשר להשיב להודעה הזו.\nלהתראות, נועה 🤍",
};

type Recipient = {
  customerPhone: string;
  locale: WhatsAppTemplateLanguage;
  startsAt: Date;
};

// Only the successful move transaction calls this. Never replay a send when
// the provider may have accepted it, even if saving the transcript fails.
export async function notifyMove(
  recipient: Recipient,
  previous: Date,
  save: (data: {
    messageId: string;
    toPhone: string;
    text: string;
  }) => Promise<unknown>,
  send = sendWhatsAppTemplate,
) {
  const params = [previous, recipient.startsAt].map((date) =>
    DateTime.fromJSDate(date, { zone: "Asia/Jerusalem" }).toFormat(
      "dd/MM/yyyy · HH:mm",
    ),
  );
  const text = bodies[recipient.locale]
    .replace("{{1}}", params[0])
    .replace("{{2}}", params[1]);
  try {
    const toPhone = normalizeWhatsAppPhoneNumber(recipient.customerPhone);
    const { id } = await send(
      toPhone,
      recipient.locale,
      "appointment_rescheduled",
      params,
    );
    try {
      await save({ messageId: id, toPhone, text });
    } catch {
      return "unlogged" as const;
    }
    return "accepted" as const;
  } catch (error) {
    return error instanceof WhatsAppRejected
      ? ("rejected" as const)
      : ("uncertain" as const);
  }
}
