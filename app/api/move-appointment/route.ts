import { NextRequest, NextResponse } from "next/server";
import { DateTime } from "luxon";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/data/prisma";
import {
  buildSchedule,
  TIME_ZONE,
  SLOT_MIN,
} from "@/lib/booking/admin-schedule";
import {
  canMoveOwnAppointment,
  clientMoveDay,
} from "@/lib/booking/client-move";
import { handleMove } from "@/lib/booking/move-appointment";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return new NextResponse(null, { status: 401 });
  const userId = session.user.id;
  const id = req.nextUrl.searchParams.get("moving");
  if (!id) return new NextResponse(null, { status: 400 });
  const source = await prisma.appointment.findFirst({
    where: { id, userId },
    select: { userId: true, status: true, startsAt: true, endsAt: true },
  });
  const now = DateTime.now().setZone(TIME_ZONE);
  if (!source || !canMoveOwnAppointment(source, userId, now.toMillis()))
    return new NextResponse(null, { status: 409 });
  const from = now.plus({ days: 1 }).startOf("day").toJSDate();
  const until = now.plus({ months: 2 }).startOf("month").toJSDate();
  const [rules, bookings] = await Promise.all([
    prisma.availabilityRule.findMany({
      where: { date: { gte: from, lt: until } },
      select: { date: true, startMin: true, endMin: true },
    }),
    prisma.appointment.findMany({
      where: {
        id: { not: id },
        status: { not: "CANCELLED" },
        startsAt: { lt: until },
        endsAt: { gt: from },
      },
      select: { startsAt: true, endsAt: true, status: true },
    }),
  ]);
  const schedule = buildSchedule(
    rules,
    bookings.map((b) => ({ ...b, customerName: "" })),
    now,
  );
  const count = (+source.endsAt - +source.startsAt) / 60000 / SLOT_MIN;
  // Never expose the internal schedule, other customers or booking details.
  const dates: Record<string, string[]> = {};
  for (const [date, day] of Object.entries(schedule)) {
    if (!clientMoveDay(DateTime.fromISO(date, { zone: TIME_ZONE }), now))
      continue;
    const times = day.slots
      .filter(
        (s) =>
          s.capacity >= count &&
          DateTime.fromISO(date + "T" + s.time, {
            zone: TIME_ZONE,
          }).toMillis() !== +source.startsAt,
      )
      .map((s) => s.time);
    if (times.length) dates[date] = times;
  }
  return NextResponse.json(dates, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return new NextResponse(null, { status: 401 });
  return handleMove(req, { kind: "client", userId: session.user.id });
}
