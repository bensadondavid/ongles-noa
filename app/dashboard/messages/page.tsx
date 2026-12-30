import { whatsappStoreId } from "@/lib/whatsapp/private-blob";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { prisma } from "@/lib/data/prisma";
import { Inbox, type Contact } from "./inbox";

export default async function MessagesPage() {
  await verifAdmin();
  // One preview per number, even for contacts outside the last 100 messages.
  const contacts = await prisma.$queryRaw<Contact[]>`
    WITH latest AS (
      SELECT DISTINCT ON ("fromPhone") "fromPhone" AS phone, "profileName" AS name,
        id, "receivedAt", type, text,
        (count(*) FILTER (WHERE "readAt" IS NULL) OVER (PARTITION BY "fromPhone"))::int AS unread
      FROM "WhatsAppInboundMessage"
      ORDER BY "fromPhone", "receivedAt" DESC, id DESC
    )
    SELECT phone, name, id, unread, "receivedAt",
      greatest("receivedAt", reply."sentAt") AS activity,
      CASE WHEN reply."sentAt" > "receivedAt" THEN 'text' ELSE latest.type END AS type,
      left(CASE WHEN reply."sentAt" > "receivedAt" THEN 'Vous · ' || reply.text ELSE latest.text END, 110) AS preview
    FROM latest LEFT JOIN LATERAL (
      SELECT text, "sentAt" FROM "WhatsAppOutboundMessage"
      WHERE "toPhone" = latest.phone ORDER BY "sentAt" DESC LIMIT 1
    ) reply ON true
    ORDER BY activity DESC`;
  return (
    <Inbox contacts={contacts} storageReady={Boolean(whatsappStoreId())} />
  );
}
