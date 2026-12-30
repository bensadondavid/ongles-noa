import { DateTime } from "luxon";

export const TIME_ZONE = "Asia/Jerusalem";
export const SLOT_MIN = 120;

type Rule = { date: Date; startMin: number; endMin: number };
type Booking = { startsAt: Date; endsAt: Date; customerName: string; status: string };
type Day = {
  slots: { time: string; capacity: number }[];
  bookings: { start: string; end: string; name: string; status: string }[];
  open: boolean;
};
export type Schedule = Record<string, Day>;

export function buildSchedule(rules: Rule[], bookings: Booking[], now: DateTime): Schedule {
  const days: Schedule = {};
  const getDay = (date: string) =>
    days[date] ??= { slots: [], bookings: [], open: false };
  const busy = bookings.filter((booking) => booking.status !== "CANCELLED")
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  for (const booking of busy) {
    const start = DateTime.fromJSDate(booking.startsAt, { zone: TIME_ZONE });
    const end = DateTime.fromJSDate(booking.endsAt, { zone: TIME_ZONE });
    getDay(start.toISODate()!).bookings.push({
      start: start.toFormat("HH:mm"), end: end.toFormat("HH:mm"),
      name: booking.customerName, status: booking.status,
    });
  }

  for (const rule of rules) {
    const date = DateTime.fromJSDate(rule.date, { zone: TIME_ZONE }).toISODate()!;
    const day = getDay(date);
    day.open = true;
    // A booking must fit in one rule, even when two opening windows touch.
    for (let minute = rule.startMin; minute + SLOT_MIN <= rule.endMin; minute += SLOT_MIN) {
      const time = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, "0")).join(":");
      const start = DateTime.fromISO(date + "T" + time, { zone: TIME_ZONE });
      if (start <= now || start.toFormat("HH:mm") !== time) continue;
      const next = busy.find(b => b.endsAt.getTime() > start.toMillis());
      const freeMinutes = next ? (next.startsAt.getTime() - start.toMillis()) / 60000 : Infinity;
      const capacity = Math.floor(Math.min(freeMinutes, rule.endMin - minute) / SLOT_MIN);
      if (capacity < 1) continue;
      const existing = day.slots.find(slot => slot.time === time);
      if (existing) existing.capacity = Math.max(existing.capacity, capacity);
      else day.slots.push({ time, capacity });
    }
  }
  for (const day of Object.values(days)) day.slots.sort((a, b) => a.time.localeCompare(b.time));
  return days;
}

export function nextSlot(days: Schedule, from: string, count: number) {
  for (const date of Object.keys(days).sort()) {
    if (date < from) continue;
    const slot = days[date].slots.find(s => s.capacity >= count);
    if (slot) return { date, time: slot.time };
  }
}

export function moveTarget(source: {startsAt: Date; endsAt: Date; status: string}, date: string, time: string, now: DateTime) {
  const start = DateTime.fromISO(date + "T" + time, { zone: TIME_ZONE });
  const duration = (+source.endsAt - +source.startsAt) / 60000;
  if (source.status !== "CONFIRMED" || +source.startsAt <= +now ||
      !start.isValid || start.toFormat("yyyy-MM-dd'T'HH:mm") !== date + "T" + time ||
      start <= now || +start === +source.startsAt || duration <= 0 || duration % SLOT_MIN !== 0) return null;
  return { start, end: start.plus({minutes: duration}), count: duration / SLOT_MIN };
}

export function duplicateIds(names: string[], catalog: {id: string; name: string; isActive: boolean}[]) {
  return names.flatMap(name => {
    const matches = catalog.filter(item => item.isActive && item.name === name);
    return matches.length === 1 ? [matches[0].id] : [];
  });
}
