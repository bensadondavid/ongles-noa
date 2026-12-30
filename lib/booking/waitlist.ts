import { DateTime } from "luxon";
import { TIME_ZONE } from "./admin-schedule.ts";
import { CANCELLATION_DEADLINE_MS } from "./notice.ts";
import type { Prisma, WaitlistEntry } from "../data/prisma/client";

export function warningDueAt(date: string, earliestMin: number) {
  const start = DateTime.fromISO(date, { zone: TIME_ZONE }).set({
    hour: Math.floor(earliestMin / 60),
    minute: earliestMin % 60,
  });
  if (!start.isValid || start.hour * 60 + start.minute !== earliestMin)
    throw new Error("Invalid local time");
  return new Date(start.toMillis() - CANCELLATION_DEADLINE_MS);
}

// Only a successful conditional update may authorize a future provider call.
// Keep claims after uncertain delivery. Retrying could contact the client twice.
export function waitlistClaim(
  entry: WaitlistEntry,
  now: Date,
  freeSlot: { date: string; startMin: number; capacityMin: number } | null,
): Prisma.WaitlistEntryUpdateManyArgs | null {
  const start = +entry.warningDueAt + CANCELLATION_DEADLINE_MS;
  if (
    entry.revokedAt ||
    entry.slotClaimedAt ||
    entry.notifiedAt ||
    start <= +now ||
    entry.consentAt > now ||
    (entry.warningClaimedAt && !entry.warnedAt)
  )
    return null;
  if (freeSlot) {
    if (
      freeSlot.date !== entry.requestedDate.toISOString().slice(0, 10) ||
      freeSlot.capacityMin < entry.durationMin
    )
      return null;
    const freeStartMin = freeSlot.startMin;
    if (
      freeStartMin < entry.earliestMin ||
      freeStartMin + entry.durationMin > entry.latestEndMin
    )
      return null;
  } else if (
    entry.warningDueAt > now ||
    entry.warningClaimedAt ||
    entry.warnedAt ||
    entry.consentAt > entry.warningDueAt
  )
    return null;

  return {
    where: {
      id: entry.id,
      updatedAt: entry.updatedAt,
      revokedAt: null,
      slotClaimedAt: null,
      notifiedAt: null,
      warningClaimedAt: entry.warningClaimedAt,
      warnedAt: entry.warnedAt,
      user: {
        appointments: {
          none: {
            status: { in: ["PENDING", "CONFIRMED"] },
            startsAt: { gt: now },
            createdAt: { gte: entry.consentAt },
          },
        },
      },
    },
    data: freeSlot ? { slotClaimedAt: now } : { warningClaimedAt: now },
  };
}

// A zero count means that another worker won or the request is no longer valid.
export async function claimWaitlistNotice(
  store: Pick<Prisma.TransactionClient["waitlistEntry"], "updateMany">,
  entry: WaitlistEntry,
  now: Date,
  freeSlot: Parameters<typeof waitlistClaim>[2],
) {
  const update = waitlistClaim(entry, now, freeSlot);
  if (!update) return false;
  const { count } = await store.updateMany(update);
  return count === 1;
}
