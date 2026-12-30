import "server-only";
import { prisma } from "@/lib/data/prisma";
import type { WaitlistEntry } from "@/lib/data/prisma/client";
import { CANCELLATION_DEADLINE_MS } from "./notice";

// Correlate booking creation with each consent, not the account's entire history.
export async function listRequests(from: Date, until: Date) {
  return prisma.$queryRaw<
    (WaitlistEntry & {
      name: string;
      email: string;
      booked: boolean;
      conversation: boolean;
    })[]
  >`
    SELECT w.*, u.name, u.email, EXISTS (
      SELECT 1 FROM "Appointment" a WHERE a."userId"=w."userId"
      AND a.status IN ('PENDING','CONFIRMED') AND a."startsAt" > (now() AT TIME ZONE 'UTC')
      AND a."createdAt" >= w."consentAt"
    ) AS booked, EXISTS (
      SELECT 1 FROM "WhatsAppInboundMessage" m WHERE m."fromPhone"=w.phone
    ) AS conversation
    FROM "WaitlistEntry" w JOIN "user" u ON u.id=w."userId"
    WHERE w."requestedDate" >= ${from}::date AND w."requestedDate" < ${until}::date
      AND w."revokedAt" IS NULL
    ORDER BY w."requestedDate", w."earliestMin", w."consentAt"
  `;
}

export async function waitingCounts(from: Date, until: Date) {
  const rows = await prisma.$queryRaw<{ day: string; total: number }[]>`
    SELECT to_char(w."requestedDate",'YYYY-MM-DD') AS day, count(*)::int AS total
    FROM "WaitlistEntry" w WHERE w."requestedDate" >= ${from}::date AND w."requestedDate" < ${until}::date
      AND w."revokedAt" IS NULL AND w."notifiedAt" IS NULL
      AND w."warningDueAt" > ${new Date(Date.now() - CANCELLATION_DEADLINE_MS)}
      AND NOT EXISTS (
        SELECT 1 FROM "Appointment" a WHERE a."userId"=w."userId"
        AND a.status IN ('PENDING','CONFIRMED') AND a."startsAt" > (now() AT TIME ZONE 'UTC')
        AND a."createdAt" >= w."consentAt"
      ) GROUP BY w."requestedDate"
  `;
  return Object.fromEntries(rows.map((row) => [row.day, row.total]));
}
