import { DateTime } from "luxon";

// Match the daily cleanup in Jerusalem, after seven complete 24-hour periods.
export function photoExpiry(storedAt: Date | null) {
  if (!storedAt) return null;
  const eligible = DateTime.fromJSDate(storedAt, {
    zone: "Asia/Jerusalem",
  }).plus({ hours: 168 });
  const run = eligible.startOf("day").set({ hour: 4 });
  return (run < eligible ? run.plus({ days: 1 }) : run).toJSDate();
}
