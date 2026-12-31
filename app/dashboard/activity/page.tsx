import Link from "next/link";
import { DateTime } from "luxon";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { attendance, percentage } from "@/lib/booking/activity";
import { prisma } from "@/lib/data/prisma";
import { CLEANUP_BYTES, WARNING_BYTES } from "@/lib/whatsapp/retention";
import { loadReminders, ReminderList } from "./reminders";

const panel = "rounded-2xl border border-[#cdbcb0] bg-[#f8f3ef] p-4 sm:p-6";
const zone = "Asia/Jerusalem";
const mb = (bytes: number) =>
  (bytes / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) +
  " Mo";

// Only aggregate provider-independent counters on demand, never on a timer.
async function resources() {
  const [row] = await prisma.$queryRaw<
    { database: number; media: number; images: number; pending: number }[]
  >`
    SELECT pg_database_size(current_database())::float8 AS database,
      (COALESCE(SUM("mediaSize") FILTER (WHERE "mediaPath" IS NOT NULL), 0)
        + COALESCE((SELECT SUM("voiceSize") FROM "WhatsAppOutboundMessage"
                    WHERE "voicePath" IS NOT NULL), 0))::float8 AS media,
      (SELECT COUNT(*)::int FROM "Image") AS images,
      (COUNT(*) FILTER (WHERE "mediaStatus" = 'pending'))::int AS pending
    FROM "WhatsAppInboundMessage"
  `;
  return row;
}

export default async function Activity({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; week?: string }>;
}) {
  await verifAdmin();
  const params = await searchParams;
  const days = params.days === "30" ? 30 : params.days === "365" ? 365 : 90;
  const now = DateTime.now().setZone(zone).setLocale("fr");
  const today = now.startOf("day");
  const start = today.minus({ days: days - 1 });
  const requested =
    typeof params.week === "string" && /^\d{4}-\d\d-\d\d$/.test(params.week)
      ? DateTime.fromISO(params.week, { zone }).setLocale("fr")
      : null;
  const week =
    requested?.isValid && requested.year >= 2000 && requested.year <= 2100
      ? requested
      : today;
  const [visits, usage, reminders] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        status: { in: ["CONFIRMED", "NO_SHOW"] },
        startsAt: { gte: start.toJSDate(), lt: now.toJSDate() },
        endsAt: { lte: now.toJSDate() },
      },
      select: { userId: true, endsAt: true, status: true },
    }),
    resources(),
    loadReminders(week),
  ]);
  const { completed, absent, repeat, clients } = attendance(
    visits,
    now.toJSDate(),
  );
  return (
    <div className="min-h-full overflow-y-auto px-3 py-16 font-sans text-[#392c27] sm:px-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <h1 className="text-3xl font-bold">Suivi & statistiques</h1>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Fréquentation</h2>
            <nav
              aria-label="Période des statistiques"
              className="flex rounded-2xl bg-[#ede4dc] p-1 text-sm font-semibold"
            >
              {[30, 90, 365].map((period) => (
                <Link
                  key={period}
                  prefetch={false}
                  href={`?days=${period}&week=${week.toISODate()}`}
                  aria-current={days === period ? "page" : undefined}
                  className="rounded-xl px-3 py-3 aria-[current=page]:bg-[#563a31] aria-[current=page]:text-white"
                >
                  {period} j
                </Link>
              ))}
            </nav>
          </div>
          <p className="mt-2 text-sm">
            Du {start.toFormat("d MMM yyyy")} au {today.toFormat("d MMM yyyy")}
          </p>
          <dl className="my-4 grid gap-4 border-y border-[#decec4] py-4 sm:grid-cols-2">
            <div>
              <dt className="font-semibold">Clientes revenues</dt>
              <dd className="text-3xl font-bold">
                {percentage(repeat, clients)}
              </dd>
              <dd className="text-sm">
                {repeat} sur {clients} ont effectué au moins deux visites.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Absences</dt>
              <dd className="text-3xl font-bold">
                {percentage(absent, completed + absent)}
              </dd>
              <dd className="text-sm">
                {absent} sur {completed + absent} rendez-vous terminés.
              </dd>
            </div>
          </dl>
          <p className="text-sm text-[#664f46]">
            Les retours concernent les comptes inscrits sur la période. Les
            absences incluent les invitées. Les rendez-vous annulés sont exclus.
          </p>
        </section>
        <section className={panel} id="rappels">
          <ReminderList
            appointments={reminders}
            week={week}
            now={now}
            days={days}
          />
        </section>
        <section className={panel}>
          <h2 className="text-xl font-bold">Ressources</h2>
          <dl className="mt-4 space-y-3 text-sm">
            {[
              ["Base PostgreSQL", mb(usage.database)],
              ["Photos de la galerie", usage.images],
              ["Médias à télécharger", usage.pending],
              ["Médias WhatsApp conservés", mb(usage.media)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt>{label}</dt>
                <dd className="shrink-0 font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <progress
            aria-label="Médias WhatsApp avant le seuil de nettoyage"
            className="mt-3 h-2 w-full accent-[#735346]"
            value={Math.min(usage.media, CLEANUP_BYTES)}
            max={CLEANUP_BYTES}
          />
          <p className="mt-2 text-sm text-[#664f46]">
            {usage.media >= WARNING_BYTES && (
              <strong>Seuil d’alerte atteint. </strong>
            )}
            Alerte à {mb(WARNING_BYTES)}, nettoyage renforcé à{" "}
            {mb(CLEANUP_BYTES)}. Ces seuils internes concernent uniquement
            WhatsApp. Les quotas et factures des fournisseurs ne sont pas
            inclus.
          </p>
        </section>
      </div>
    </div>
  );
}
