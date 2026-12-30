import { DateTime } from "luxon";
import { prisma } from "@/lib/data/prisma";
import { buildSchedule, TIME_ZONE } from "./admin-schedule";

export async function waitlistDay(date: string) {
  const start = DateTime.fromISO(date, { zone: TIME_ZONE }).startOf("day");
  const end = start.plus({ days: 1 });
  const [rules, bookings] = await Promise.all([
    prisma.availabilityRule.findMany({
      where: { date: { gte: start.toJSDate(), lt: end.toJSDate() } },
      select: { date: true, startMin: true, endMin: true },
    }),
    prisma.appointment.findMany({
      where: {
        startsAt: { lt: end.toJSDate() },
        endsAt: { gt: start.toJSDate() },
        status: { not: "CANCELLED" },
      },
      select: { startsAt: true, endsAt: true, status: true },
    }),
  ]);
  const slots =
    buildSchedule(
      rules,
      bookings.map((b) => ({ ...b, customerName: "" })),
      DateTime.now().setZone(TIME_ZONE),
    )[date]?.slots ?? [];
  return { rules, slots };
}
