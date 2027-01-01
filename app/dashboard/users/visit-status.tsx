import type { getAppointmentDisplayStatus } from "@/lib/booking/appointment-display-status";

// The calendar uses light labels on dark surfaces. Client records use the same hues on white.
const colors: Record<string, string> = {
  PENDING: "bg-stone-100 text-stone-700",
  CONFIRMED: "bg-green-50 text-green-800",
  COMPLETED: "bg-blue-50 text-blue-800",
  CANCELLED: "bg-red-50 text-red-800",
  NO_SHOW: "bg-amber-50 text-amber-900",
};

export function VisitStatus({
  status,
}: {
  status: ReturnType<typeof getAppointmentDisplayStatus>;
}) {
  return (
    <span
      className={`rounded-lg px-2 py-1 text-xs font-semibold ${colors[status.key] ?? colors.PENDING}`}
    >
      {status.label}
    </span>
  );
}
