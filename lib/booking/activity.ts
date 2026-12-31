// Attendance includes guests. Repeat visits require a stable account ID.
type Visit = {
  userId: string | null;
  endsAt: Date;
  status: string;
};

export function attendance(visits: Visit[], now: Date) {
  const clients = new Map<string, number>();
  let completed = 0;
  let absent = 0;
  for (const visit of visits) {
    if (visit.endsAt > now) continue;
    if (visit.status === "NO_SHOW") absent++;
    if (visit.status !== "CONFIRMED") continue;
    completed++;
    if (visit.userId) {
      clients.set(visit.userId, (clients.get(visit.userId) ?? 0) + 1);
    }
  }
  const repeat = [...clients.values()].filter((count) => count >= 2).length;
  return { completed, absent, repeat, clients: clients.size };
}

export function percentage(count: number, total: number) {
  if (!total) return "—";
  return (count / total).toLocaleString("fr-FR", {
    style: "percent",
    maximumFractionDigits: 1,
  });
}

// Delivery failures can arrive after acceptance. Never infer a failure from a missing timestamp.
export function reminderState(
  row: {
    reminderTracking: unknown;
    reminderSentAt: Date | null;
    startsAt: Date;
  },
  due: Date,
  now: Date,
  enabled: boolean,
) {
  const tracking = row.reminderTracking;
  if (tracking && typeof tracking === "object") {
    if ("failedAt" in tracking && typeof tracking.failedAt === "string")
      return { state: "failed", at: new Date(tracking.failedAt) } as const;
    if ("uncertainAt" in tracking && typeof tracking.uncertainAt === "string")
      return {
        state: "uncertain",
        at: new Date(tracking.uncertainAt),
      } as const;
  }
  if (row.reminderSentAt)
    return { state: "sent", at: row.reminderSentAt } as const;
  if (row.startsAt <= now) return { state: "unknown", at: null } as const;
  if (!enabled) return { state: "disabled", at: null } as const;
  if (due < now) return { state: "late", at: due } as const;
  return { state: "pending", at: due } as const;
}
