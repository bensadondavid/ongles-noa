import { SLOT_MIN } from "./admin-schedule.ts";
import { clockLabel } from "./waitlist-display.ts";

type Day = {
  rules: { startMin: number; endMin: number }[];
  slots: { time: string; capacity: number }[];
};

// Only offer starts that would fit the services if the conflicting booking
// were removed. Overlapping opening rules must never produce two choices.
export function dayHours({ rules, slots }: Day, count: number) {
  const possible = new Set<number>();
  for (const rule of rules) {
    for (
      let start = rule.startMin;
      start + count * SLOT_MIN <= rule.endMin;
      start += SLOT_MIN
    )
      possible.add(start);
  }
  const free = new Set(
    slots.filter((slot) => slot.capacity >= count).map((slot) => slot.time),
  );
  const starts = [...possible].sort((a, b) => a - b);
  const availableHours = starts
    .map(clockLabel)
    .filter((time) => free.has(time));
  const waitingHours = starts.filter((min) => !free.has(clockLabel(min)));
  return { availableHours, waitingHours };
}

export function requestWindow(day: Day, count: number, minute: number | null) {
  const { availableHours, waitingHours } = dayHours(day, count);
  if (!waitingHours.length) return null;
  if (minute === null) {
    if (availableHours.length) return null;
    return {
      earliestMin: waitingHours[0],
      latestEndMin: waitingHours[waitingHours.length - 1] + count * SLOT_MIN,
    };
  }
  if (!waitingHours.includes(minute)) return null;
  // Exactly one service duration leaves no latitude for another start.
  return { earliestMin: minute, latestEndMin: minute + count * SLOT_MIN };
}
