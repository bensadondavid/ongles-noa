export type MonthAvailability = {
  dates: Set<string>;
  open: Set<string>;
};

// A day can be open but have no slot long enough for the selected services.
export function calendarStatus(
  month: MonthAvailability | null,
  key: string,
  today: string,
  saturday: boolean,
) {
  if (!month || key <= today) return null;
  if (saturday) return "closed";
  if (month.dates.has(key)) return "available";
  return month.open.has(key) ? "full" : "closed";
}

// A pending waitlist form must never lock navigation to another bookable day.
export function canSelectDay(
  status: ReturnType<typeof calendarStatus>,
  waitlistOpen: boolean,
) {
  return status === "available" || (status === "full" && waitlistOpen);
}
