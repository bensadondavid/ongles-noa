type AppointmentStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "NO_SHOW";

const displayStatuses = {
  PENDING: { label: "En attente", color: "border-white/20 bg-white/10 text-white/80" },
  CONFIRMED: { label: "Confirmé", color: "border-green-400/40 bg-green-500/20 text-green-200" },
  COMPLETED: { label: "Effectué", color: "border-blue-400/40 bg-blue-500/20 text-blue-200" },
  CANCELLED: { label: "Annulé", color: "border-red-400/40 bg-red-500/20 text-red-200" },
  NO_SHOW: { label: "Absent", color: "border-amber-400/40 bg-amber-500/20 text-amber-200" },
} as const;

export function getAppointmentDisplayStatus(
  status: AppointmentStatus,
  endsAt: Date | string,
  now: Date,
) {
  // Completion is inferred for display only. The stored status remains CONFIRMED.
  const key = status === "CONFIRMED" && new Date(endsAt).getTime() <= now.getTime()
    ? "COMPLETED"
    : status;
  return { key, ...displayStatuses[key] };
}

// The database must check both the original status and the end time atomically.
export function attendanceUpdate(id: string, absent: boolean, now: Date) {
  const before = absent ? "CONFIRMED" : "NO_SHOW";
  const after = absent ? "NO_SHOW" : "CONFIRMED";
  return {
    where: { id, status: before, endsAt: { lte: now } },
    data: { status: after },
  } as const;
}
