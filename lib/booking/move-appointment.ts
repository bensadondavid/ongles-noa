import "server-only";
import { NextRequest, NextResponse, after } from "next/server";
import { DateTime } from "luxon";
import { z } from "zod";
import { prisma } from "@/lib/data/prisma";
import { Prisma } from "@/lib/data/prisma/client";
import { scheduleAppointmentReminder } from "@/lib/inngest/reminders";
import { getAppointmentReminderAt } from "@/lib/whatsapp/reminder-schedule";
import { notifyMove } from "@/lib/whatsapp/rescheduled";
import { sendMovedAppointmentPush } from "@/lib/push/admin-push";
import { buildSchedule, moveTarget, TIME_ZONE } from "./admin-schedule";
import { canMoveOwnAppointment, clientMoveDay } from "./client-move";

const moveSchema = z.object({
  id: z.string().min(1),
  originalStart: z.iso.datetime(),
  date: z.iso.date(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  notify: z.boolean().default(true),
});

type Actor = { kind: "admin" } | { kind: "client"; userId: string };

// Each endpoint derives its actor from the session, never from the submitted JSON.
export async function handleMove(req: NextRequest, actor: Actor) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    (req.headers.has("origin") &&
      req.headers.get("origin") !== req.nextUrl.origin)
  )
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const parsed = moveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  const { id, originalStart, date, time, notify } = parsed.data;
  try {
    const moved = await prisma.$transaction(
      async (tx) => {
        const source = await tx.appointment.findUnique({
          where: {
            id,
            ...(actor.kind === "client" ? { userId: actor.userId } : {}),
          },
          select: { userId: true, startsAt: true, endsAt: true, status: true },
        });
        if (!source || +source.startsAt !== Date.parse(originalStart))
          return null;
        const now = DateTime.now().setZone(TIME_ZONE);
        if (
          actor.kind === "client" &&
          (!canMoveOwnAppointment(source, actor.userId, now.toMillis()) ||
            !clientMoveDay(DateTime.fromISO(date, { zone: TIME_ZONE }), now))
        )
          return null;
        const target = moveTarget(source, date, time, now);
        if (!target) return null;
        const { start, end, count } = target;
        const rules = await tx.availabilityRule.findMany({
          where: {
            date: {
              gte: start.startOf("day").toJSDate(),
              lt: start.plus({ days: 1 }).startOf("day").toJSDate(),
            },
          },
          select: { date: true, startMin: true, endMin: true },
        });
        if (
          !buildSchedule(rules, [], now)[date]?.slots.some(
            (s) => s.time === time && s.capacity >= count,
          )
        )
          return null;
        // The source may partially overlap its new time. Keep its ID and ledger intact.
        const collision = await tx.appointment.findFirst({
          where: {
            id: { not: id },
            status: { not: "CANCELLED" },
            startsAt: { lt: end.toJSDate() },
            endsAt: { gt: start.toJSDate() },
          },
          select: { id: true },
        });
        if (collision) return null;
        return tx.appointment.update({
          where: { id, startsAt: source.startsAt, status: "CONFIRMED" },
          data: {
            startsAt: start.toJSDate(),
            endsAt: end.toJSDate(),
            reminderSentAt: null,
            reminderTracking: Prisma.DbNull,
          },
          select: {
            id: true,
            startsAt: true,
            customerPhone: true,
            customerName: true,
            locale: true,
          },
        });
      },
      { isolationLevel: "Serializable" },
    );

    if (!moved) throw new Error("UNAVAILABLE");
    const previous = new Date(originalStart);
    if (actor.kind === "client")
      after(async () => {
        try {
          await sendMovedAppointmentPush(moved, previous);
        } catch {
          console.error("Move push failed");
        }
      });
    // Send only after commit. A duplicate PATCH with the old start cannot win twice.
    const notification =
      actor.kind === "admin" && notify
        ? await notifyMove(moved, previous, (data) =>
            prisma.whatsAppOutboundMessage.create({ data }),
          )
        : "skipped";
    let reminderFailed = false;
    if (getAppointmentReminderAt(moved.startsAt) <= new Date()) {
      try {
        await scheduleAppointmentReminder(id, moved.startsAt);
      } catch {
        reminderFailed = true;
      }
    }
    return NextResponse.json({ notification, reminderFailed });
  } catch (error) {
    if (
      (error instanceof Error && error.message === "UNAVAILABLE") ||
      (error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2034", "P2025"].includes(error.code))
    ) {
      return NextResponse.json(
        {
          error:
            "Le rendez-vous ou les disponibilités ont changé. Vérifie le planning.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Déplacement impossible." },
      { status: 500 },
    );
  }
}
