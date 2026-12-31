import { prisma } from "@/lib/data/prisma";
import { NextRequest, NextResponse } from "next/server";
import { DateTime } from "luxon";
import { auth } from "@/lib/auth/auth";
import { z } from "zod";
import { isSlotAvailable } from "@/lib/booking/is-slot-available";
import { scheduleAppointmentReminder } from "@/lib/inngest/reminders";
import { normalizePhoneNumber, supportedPhoneCountries } from "@/lib/phone";
import { sendNewAppointmentPush } from "@/lib/push/admin-push";
import { snapshotAppointmentItems } from "@/lib/booking/appointment-pricing";
import { Prisma } from "@/lib/data/prisma/client";

const MAX_UPCOMING_APPOINTMENTS = 5;

const prestationSchema = z.object({
  name: z.string().min(1),
});
const optionSchema = z.object({
  name: z.string().min(1),
});
const confirmationSchema = z.object({
  date: z.string().min(1, "Date manquante"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide"),
  prestations: z.array(prestationSchema).min(1, "Aucune prestation sélectionnée"),
  options: z.array(optionSchema),
  tel: z.string().min(8),
  phoneCountry: z.enum(supportedPhoneCountries).default("IL"),
  message: z.string().trim().max(1000, "Message trop long").nullable().optional(),
  locale: z.enum(["fr", "he", "en"])
});


export async function POST(req: NextRequest) {

  try {
    const session = await auth.api.getSession({
      headers: req.headers,
    });

    if (!session) {
      return NextResponse.json(
        { error: "Session introuvable" },
        { status: 401 }
      );
    }

    const user = session.user;

    const body = await req.json();

    const result = confirmationSchema.safeParse(body);
      if (!result.success) {
        return NextResponse.json(
          {
            error: "Données invalides",
            details: result.error.flatten().fieldErrors,
          },
          { status: 400 }
        );
      }
    const { date, time, prestations, options, message, tel, phoneCountry, locale } = result.data;

    // Conserver les tarifs du catalogue au moment de la réservation. Les anciens
    // rendez-vous sans prix seront estimés avec les tarifs actuels dans l'admin.
    const [serviceCatalog, optionCatalog] = await Promise.all([
      prisma.prestations.findMany({ select: { name: true, price: true } }),
      prisma.options.findMany({ select: { name: true, price: true } }),
    ]);
    const pricedPrestations = snapshotAppointmentItems(prestations, serviceCatalog, "prestations");
    const pricedOptions = snapshotAppointmentItems(options, optionCatalog, "options");

    let customerPhone: string;
    try {
      customerPhone = normalizePhoneNumber(tel, phoneCountry);
    } catch {
      return NextResponse.json(
        { error: "Numéro de téléphone invalide" },
        { status: 400 }
      );
    }

    const slotAvailable = await isSlotAvailable({
      date,
      time,
      prestationCount: prestations.length,
    });

    if (!slotAvailable) {
      return NextResponse.json(
        { error: "Ce créneau n'est pas disponible" },
        { status: 409 }
      );
    }

    const selectedDate = DateTime.fromISO(date, {
  zone: "Asia/Jerusalem",
});

const [hour, minute = "0"] = time.split(":");
const startDateTime = DateTime.fromObject(
  {
    year: selectedDate.year,
    month: selectedDate.month,
    day: selectedDate.day,
    hour: Number(hour),
    minute: Number(minute),
  },
  {
    zone: "Asia/Jerusalem",
  }
);

    if (!startDateTime.isValid) {
      return NextResponse.json(
        { error: "Date ou heure invalide" },
        { status: 400 }
      );
    }

    const startsAt = startDateTime.toUTC().toJSDate();

    const durationMin = prestations.length * 120;

    const endsAt = new Date(
      startsAt.getTime() + durationMin * 60 * 1000
    );


   const createAppointment = () => prisma.$transaction(
      async (tx) => {
        // Serialize bookings for one account so concurrent requests cannot exceed the limit.
        await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${user.id} FOR UPDATE`;

        const upcomingCount = await tx.appointment.count({
          where: {
            userId: user.id,
            status: { in: ["PENDING", "CONFIRMED"] },
            endsAt: { gt: new Date() },
          },
        });
        if (upcomingCount >= MAX_UPCOMING_APPOINTMENTS) {
          throw new Error("APPOINTMENT_LIMIT_REACHED");
        }

        const conflictingAppointment = await tx.appointment.findFirst({
          where: {
            startsAt: {
              lt: endsAt,
            },
            endsAt: {
              gt: startsAt,
            },
            status: {
              not: "CANCELLED",
            },
          },
        });
        if (conflictingAppointment) {
          throw new Error("SLOT_ALREADY_BOOKED");
        }
        return tx.appointment.create({
          omit: { reminderTracking: true },
          data: {
            userId: user.id,
            appointmentItem: pricedPrestations,
            appointmentOption: pricedOptions,
            startsAt,
            endsAt,
            message,
            customerName: user.name,
            customerEmail: user.email,
            customerPhone,
            status: "CONFIRMED",
            locale : locale
          },
        });
      },
      {
        isolationLevel: "Serializable",
      }
    );

    let newAppointment: Awaited<ReturnType<typeof createAppointment>>;
    try {
      newAppointment = await createAppointment();
    } catch (error) {
      // A concurrent Serializable transaction may abort after waiting for the user lock.
      // Retry once to return the actual limit or slot error to the customer.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
        throw error;
      }
      newAppointment = await createAppointment();
    }

    try {
      await scheduleAppointmentReminder(newAppointment.id);
    } catch (error) {
      // La réservation reste valide même si le service de tâches est indisponible.
      console.error("Impossible de programmer le rappel WhatsApp :", error);
    }

    try {
      await sendNewAppointmentPush(newAppointment);
    } catch (error) {
      // Une erreur de notification ne doit jamais annuler la réservation.
      console.error("Impossible de notifier le nouveau rendez-vous :", error);
    }

    return NextResponse.json(
      {
        message: "Appointment created",
        appointment: newAppointment,
      },
      { status: 201 }
    );
  } catch (error) {
      if (error instanceof Error && error.message === "APPOINTMENT_LIMIT_REACHED") {
        return NextResponse.json(
          { error: "APPOINTMENT_LIMIT_REACHED" },
          { status: 409 }
        );
      }
      if (
        (error instanceof Error && error.message === "SLOT_ALREADY_BOOKED") ||
        (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")
      ) {
        return NextResponse.json(
          { error: "Ce créneau vient d'être réservé" },
          { status: 409 }
        );
      }
      console.error(error);
      return NextResponse.json(
        { error: "Erreur serveur" },
        { status: 500 }
      );
    }
}
