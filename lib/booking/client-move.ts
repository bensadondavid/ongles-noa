import type { DateTime } from "luxon";
import { CANCELLATION_DEADLINE_MS } from "./notice.ts";

export function canMoveOwnAppointment(
  source: { status: string; startsAt: Date; userId: string | null },
  userId: string,
  now: number,
) {
  return (
    !!userId &&
    source.userId === userId &&
    source.status === "CONFIRMED" &&
    source.startsAt.getTime() - now > CANCELLATION_DEADLINE_MS
  );
}

// Use the same booking horizon and closed weekday as the client calendar.
export function clientMoveDay(day: DateTime, now: DateTime) {
  return (
    day.isValid &&
    day.weekday !== 6 &&
    day.startOf("day") > now &&
    day <= now.plus({ months: 1 }).endOf("month")
  );
}
