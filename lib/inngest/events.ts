import { eventType } from "inngest";
import { z } from "zod";

const appointmentEventSchema = z.object({
  appointmentId: z.string().min(1),
});

export const appointmentCreatedEvent = eventType("appointment/created", {
  schema: appointmentEventSchema,
});

export const appointmentReminderRequestedEvent = eventType(
  "appointment/reminder.requested",
  {
    schema: appointmentEventSchema.extend({
      // Optional for events queued before the rescheduling rollout.
      startsAt: z.iso.datetime().optional(),
      reminderKey: z.string().optional(),
    }),
  },
);

export const mediaRequested = eventType("whatsapp/media.requested", {
  schema: z.object({ id: z.string().min(1) }),
});
