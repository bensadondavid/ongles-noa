import { redirect } from "next/navigation";
import { whatsappStoreId } from "@/lib/whatsapp/private-blob";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { Inbox, type Contact } from "./inbox";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{
    client?: string | string[];
    waitlist?: string;
    request?: string;
    unread?: string;
  }>;
}) {
  await verifAdmin();
  const { client, waitlist, unread, request } = await searchParams;
  if (typeof waitlist === "string")
    redirect("/dashboard/waitlist?date=" + encodeURIComponent(waitlist));
  // A waitlist recipient may differ from the profile. Keep numbers out of URLs.
  const recipient =
    typeof request === "string" && request.length <= 128
      ? await prisma.waitlistEntry.findUnique({
          where: { id: request },
          select: { phone: true },
        })
      : null;
  const clientId =
    typeof client === "string" && client.length <= 128 ? client : "";
  // One preview per number, even for contacts outside the last 100 messages.
  const contacts = await prisma.$queryRaw<
    (Contact & { storedBytes: number })[]
  >`
    WITH phones AS (
      SELECT id, regexp_replace(phone, '[^0-9]', '', 'g') AS digits
      FROM "user" WHERE role='CLIENT' AND phone IS NOT NULL
    ), clients AS (
      SELECT CASE WHEN digits LIKE '00%' THEN substr(digits,3)
                  WHEN digits LIKE '0%' THEN '972' || substr(digits,2)
                  ELSE digits END AS normalized, min(id) AS "clientId"
      FROM phones GROUP BY normalized HAVING count(*)=1
    ), latest AS (
      SELECT DISTINCT ON ("fromPhone") "fromPhone" AS phone, "profileName" AS name,
        id, "receivedAt", type, text,
        sum("mediaSize") FILTER (WHERE "mediaPath" IS NOT NULL) OVER () AS incoming_bytes,
        (count(*) FILTER (WHERE "readAt" IS NULL) OVER (PARTITION BY "fromPhone"))::int AS unread
      FROM "WhatsAppInboundMessage"
      ORDER BY "fromPhone", "receivedAt" DESC, id DESC
    )
    SELECT phone, name, id, "clientId", unread, "receivedAt",
      (coalesce(incoming_bytes,0) + coalesce((SELECT sum("voiceSize") FROM "WhatsAppOutboundMessage" WHERE "voicePath" IS NOT NULL),0))::float8 AS "storedBytes",
      (SELECT a."startsAt" FROM "Appointment" a
        WHERE a."userId" = clients."clientId" AND a.status = 'CONFIRMED'
          AND a."startsAt" >= (now() AT TIME ZONE 'UTC')
        ORDER BY a."startsAt" LIMIT 1) AS "nextVisit",
      greatest("receivedAt", reply."sentAt") AS activity,
      CASE WHEN reply."sentAt" > "receivedAt" THEN CASE WHEN reply."voiceSize" IS NULL THEN 'text' ELSE 'audio' END ELSE latest.type END AS type,
      left(CASE WHEN reply."sentAt" > "receivedAt" THEN 'Vous · ' || reply.text ELSE latest.text END, 110) AS preview
    FROM latest LEFT JOIN clients ON clients.normalized=latest.phone LEFT JOIN LATERAL (
      SELECT text, "sentAt", "voiceSize" FROM "WhatsAppOutboundMessage"
      WHERE "toPhone" = latest.phone ORDER BY "sentAt" DESC LIMIT 1
    ) reply ON true
    ORDER BY activity DESC`;
  return (
    <Inbox
      key={recipient?.phone ?? clientId}
      initialPhone={recipient?.phone}
      initialUnread={unread === "1"}
      initialClientId={clientId}
      initialTime={new Date()}
      storedBytes={contacts[0]?.storedBytes ?? 0}
      contacts={contacts}
      storageReady={Boolean(whatsappStoreId())}
    />
  );
}
