type Visit = {
  startsAt: Date;
  endsAt: Date;
  status: string;
  accounting: { paidOn: Date | null; amountMinor: number } | null;
};

export function summarizeVisits(visits: Visit[], now: Date) {
  let next: Date | null = null;
  let cancelled = 0,
    missed = 0,
    completed = 0,
    paidMinor = 0;
  let first = Infinity,
    last = -Infinity;
  for (const visit of visits) {
    // Payment is independent of attendance, including cancellation fees.
    if (visit.accounting?.paidOn) paidMinor += visit.accounting.amountMinor;
    if (visit.status === "CANCELLED") cancelled++;
    if (visit.status === "NO_SHOW") missed++;
    if (visit.status !== "CONFIRMED") continue;
    if (visit.startsAt >= now && (!next || visit.startsAt < next))
      next = visit.startsAt;
    if (visit.endsAt <= now) {
      completed++;
      first = Math.min(first, +visit.startsAt);
      last = Math.max(last, +visit.startsAt);
    }
  }
  const averageDays =
    completed > 1
      ? Math.round((last - first) / (completed - 1) / 86400000)
      : null;
  return { next, completed, cancelled, missed, paidMinor, averageDays };
}
