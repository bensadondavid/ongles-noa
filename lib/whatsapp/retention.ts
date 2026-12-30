export const WARNING_BYTES = 600_000_000;
export const CLEANUP_BYTES = 750_000_000;
const DAY_MS = 86_400_000;

export type StoredMedia = {
  path: string;
  kind: string;
  storedAt: Date | null;
  bytes: number | null;
};

// Only managed private paths can reach the deletion API. Never accept arbitrary URLs.
export function planRetention(rows: StoredMedia[], now: Date) {
  const files = rows.filter((row) =>
    /^whatsapp\/(?:sent\/)?[a-zA-Z0-9_-]+(?:\.ogg)?$/.test(row.path),
  );
  const total = files.reduce((sum, file) => sum + (file.bytes ?? 0), 0);
  let remaining = total;
  const paths: string[] = [];
  const due = files.filter(
    (file) =>
      file.storedAt && file.storedAt.getTime() <= now.getTime() - 7 * DAY_MS,
  );
  for (const file of due) {
    if (file.kind !== "image") continue;
    paths.push(file.path);
    remaining -= file.bytes ?? 0;
  }

  // Expired photos count toward the target before considering older voice notes and documents.
  if (total >= CLEANUP_BYTES && remaining > WARNING_BYTES) {
    const older = due.filter(
      (file) =>
        file.kind !== "image" &&
        file.storedAt &&
        file.storedAt.getTime() < now.getTime() - 90 * DAY_MS &&
        file.bytes &&
        file.bytes > 0,
    );
    older.sort((a, b) => a.storedAt!.getTime() - b.storedAt!.getTime());
    for (const file of older) {
      if (remaining <= WARNING_BYTES) break;
      paths.push(file.path);
      remaining -= file.bytes!;
    }
  }
  return { paths, total, remaining };
}
