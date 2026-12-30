import type { WaitlistEntry } from "../data/prisma/client";
import { CANCELLATION_DEADLINE_MS } from "./notice.ts";

export function clockLabel(min: number) {
  return (
    String(Math.floor(min / 60)).padStart(2, "0") +
    ":" +
    String(min % 60).padStart(2, "0")
  );
}

export function requestState(
  row: WaitlistEntry & { booked: boolean },
  now: Date,
) {
  if (row.booked) return "booked";
  if (row.notifiedAt) return "offered";
  if (row.slotClaimedAt || (row.warningClaimedAt && !row.warnedAt))
    return "uncertain";
  if (+row.warningDueAt + CANCELLATION_DEADLINE_MS <= +now) return "expired";
  if (row.slotFailedAt || (!row.warnedAt && row.warningFailedAt))
    return "failed";
  if (row.warnedAt) return "warned";
  return "waiting";
}
