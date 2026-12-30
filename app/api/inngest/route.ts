import { cleanWhatsAppMedia } from "@/lib/inngest/functions/whatsapp-retention";
import {
  downloadWhatsAppMedia,
  recoverWhatsAppMedia,
} from "@/lib/inngest/functions/whatsapp-media";
import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";
import {
  appointmentReminderSender,
  dailyAppointmentReminderScheduler,
  lateAppointmentReminderScheduler,
} from "@/lib/inngest/functions/appointment-reminder";

export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    cleanWhatsAppMedia,
    downloadWhatsAppMedia,
    recoverWhatsAppMedia,
    dailyAppointmentReminderScheduler,
    lateAppointmentReminderScheduler,
    appointmentReminderSender,
  ],
});
