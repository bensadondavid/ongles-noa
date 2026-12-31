import { NextRequest, NextResponse } from "next/server";
import { DateTime } from "luxon";
import { z } from "zod";
import { prisma } from "@/lib/data/prisma";
import { Prisma } from "@/lib/data/prisma/client";
import { requireAdmin } from "@/lib/auth/require-admin";
import { normalizePhoneNumber, supportedPhoneCountries } from "@/lib/phone";
import { scheduleAppointmentReminder } from "@/lib/inngest/reminders";

import { handleMove } from "@/lib/booking/move-appointment";
import { buildSchedule, SLOT_MIN, TIME_ZONE } from "@/lib/booking/admin-schedule";

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  }
  const now = DateTime.now().setZone(TIME_ZONE);
  const exclude = req.nextUrl.searchParams.get("moving");
  const today = now.startOf("day").toJSDate();
  const [rules, bookings] = await Promise.all([
    prisma.availabilityRule.findMany({
      where: { date: { gte: today } },
      select: { date: true, startMin: true, endMin: true },
    }),
    prisma.appointment.findMany({
      where: { ...(exclude ? {id: {not:exclude}} : {}), endsAt: { gt: today }, status: { not: "CANCELLED" } },
      select: { startsAt: true, endsAt: true, customerName: true, status: true },
    }),
  ]);
  return NextResponse.json(buildSchedule(rules, bookings, now), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

const bookingSchema = z.object({
  date: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  serviceIds: z.array(z.string().min(1)).min(1).max(6),
  optionIds: z.array(z.string().min(1)).max(8),
  customer: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("registered"), userId: z.string().min(1) }),
    z.object({
      kind: z.literal("guest"),
      name: z.string().trim().min(1).max(120),
      email: z.email(),
    }),
  ]),
  phone: z.string().trim().min(8),
  phoneCountry: z.enum(supportedPhoneCountries),
  message: z.string().trim().max(1000).optional(),
});

export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 401 });
  }

  const parsed = bookingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }
  const data = parsed.data;
  if (new Set(data.serviceIds).size !== data.serviceIds.length ||
      new Set(data.optionIds).size !== data.optionIds.length) {
    return NextResponse.json({ error: "Prestation ou option en double" }, { status: 400 });
  }

  let phone: string;
  try {
    phone = normalizePhoneNumber(data.phone, data.phoneCountry);
  } catch {
    return NextResponse.json({ error: "Numéro de téléphone invalide" }, { status: 400 });
  }

  const start = DateTime.fromISO(`${data.date}T${data.time}`, { zone: TIME_ZONE });
  if (!start.isValid || start.toFormat("yyyy-MM-dd'T'HH:mm") !== `${data.date}T${data.time}` ||
      start <= DateTime.now().setZone(TIME_ZONE)) {
    return NextResponse.json({ error: "Date ou heure invalide" }, { status: 400 });
  }

  try {
    // La disponibilité et les collisions sont relues dans la même transaction.
    // Une réservation publique concurrente utilise aussi l'isolation Serializable.
    const appointment = await prisma.$transaction(async (tx) => {
      const [services, options, user] = await Promise.all([
        tx.prestations.findMany({
          where: { id: { in: data.serviceIds }, isActive: true },
          select: { id: true, name: true, price: true },
        }),
        tx.options.findMany({
          where: { id: { in: data.optionIds }, isActive: true },
          select: { id: true, name: true, price: true },
        }),
        data.customer.kind === "registered"
          ? tx.user.findFirst({
              where: { id: data.customer.userId, role: "CLIENT" },
              select: { id: true, name: true, email: true },
            })
          : Promise.resolve(null),
      ]);
      if (services.length !== data.serviceIds.length || options.length !== data.optionIds.length) {
        throw new Error("INVALID_CATALOG");
      }
      if (data.customer.kind === "registered" && !user) throw new Error("INVALID_USER");

      if (data.customer.kind === "guest") {
        const existing = await tx.user.findFirst({
          where: { email: { equals: data.customer.email.trim(), mode: "insensitive" } },
          select: { id: true },
        });
        if (existing) throw new Error("EXISTING_USER");
      }

      const durationMin = services.length * SLOT_MIN;
      const end = start.plus({ minutes: durationMin });
      const dayStart = start.startOf("day").toJSDate();
      const dayEnd = start.plus({ days: 1 }).startOf("day").toJSDate();
      const startMin = start.hour * 60 + start.minute;
      const rules = await tx.availabilityRule.findMany({
        where: { date: { gte: dayStart, lt: dayEnd } },
        select: { startMin: true, endMin: true },
      });
      const fits = rules.some((rule) =>
        startMin >= rule.startMin &&
        (startMin - rule.startMin) % SLOT_MIN === 0 &&
        startMin + durationMin <= rule.endMin,
      );
      if (!fits) throw new Error("UNAVAILABLE");

      const collision = await tx.appointment.findFirst({
        where: {
          startsAt: { lt: end.toJSDate() },
          endsAt: { gt: start.toJSDate() },
          status: { not: "CANCELLED" },
        },
        select: { id: true },
      });
      if (collision) throw new Error("UNAVAILABLE");

      return tx.appointment.create({
        data: {
          userId: user?.id ?? null,
          startsAt: start.toJSDate(),
          endsAt: end.toJSDate(),
          status: "CONFIRMED",
          locale: "fr",
          customerName: user?.name ?? (data.customer.kind === "guest" ? data.customer.name : ""),
          customerEmail: user?.email ?? (data.customer.kind === "guest" ? data.customer.email.trim().toLowerCase() : ""),
          customerPhone: phone,
          message: data.message || null,
          appointmentItem: services.map(({ name, price }) => ({ name, price })),
          appointmentOption: options.map(({ name, price }) => ({ name, price })),
        },
      });
    }, { isolationLevel: "Serializable" });

    try {
      await scheduleAppointmentReminder(appointment.id);
    } catch (error) {
      console.error("Impossible de programmer le rappel du rendez-vous admin :", error);
    }
    return NextResponse.json({ appointmentId: appointment.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "UNAVAILABLE" ||
          (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
        return NextResponse.json({ error: "Ce créneau vient d'être pris ou n'est plus disponible" }, { status: 409 });
      }
      if (error.message === "EXISTING_USER") {
        return NextResponse.json({ error: "Cette adresse possède déjà un compte. Sélectionnez la cliente inscrite." }, { status: 409 });
      }
      if (error.message === "INVALID_USER" || error.message === "INVALID_CATALOG") {
        return NextResponse.json({ error: "Cliente, prestation ou option introuvable" }, { status: 400 });
      }
    }
    console.error("Création du rendez-vous admin impossible :", error);
    return NextResponse.json({ error: "Création impossible" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin(req))) return NextResponse.json({error:"Accès refusé"},{status:403});
  return handleMove(req,{kind:"admin"});
}
