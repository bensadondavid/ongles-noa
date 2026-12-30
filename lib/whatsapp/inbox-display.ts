import { REPLY_WINDOW_MS } from "./reply-window.ts";

const zone = { timeZone: "Asia/Jerusalem" };
const dayKey = new Intl.DateTimeFormat("sv-SE", {
  ...zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const calendar = new Intl.DateTimeFormat("fr-FR", {
  ...zone,
  day: "numeric",
  month: "short",
  year: "numeric",
});
const clock = new Intl.DateTimeFormat("fr-FR", {
  ...zone,
  hour: "2-digit",
  minute: "2-digit",
});
export const timeLabel = (date: Date) => clock.format(date);
export const localDay = (date: Date) => dayKey.format(date);

export function dayLabel(date: Date, now: Date, preview = false) {
  // Compare local calendar dates so a DST transition does not shift "yesterday".
  const difference = Date.parse(localDay(now)) - Date.parse(localDay(date));
  if (!difference) return preview ? timeLabel(date) : "Aujourd’hui";
  if (difference === 86400000) return "Hier";
  return calendar.format(date);
}

export function remainingLabel(ms: number) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 0) return "0 min";
  if (minutes > 1440) return Math.ceil(minutes / 1440) + " j";
  if (minutes < 60) return minutes + " min";
  return (
    Math.floor(minutes / 60) +
    " h" +
    (minutes % 60 ? " " + String(minutes % 60).padStart(2, "0") : "")
  );
}

export function replyTime(receivedAt: Date, now: Date) {
  const elapsed = now.getTime() - receivedAt.getTime();
  return elapsed < 0 ? 0 : Math.max(0, REPLY_WINDOW_MS - elapsed);
}

export function shouldQuote(dx: number, dy: number) {
  return dx >= 56 && dx > Math.abs(dy) * 2;
}
