import { WaitlistToggle } from "./waitlist-toggle";
import { prisma } from "@/lib/data/prisma";
import Link from "next/link";
import { DateTime } from "luxon";
import { CalendarDays, ChevronDown, ListFilter, RefreshCw } from "lucide-react";
import { TIME_ZONE } from "@/lib/booking/admin-schedule";
import { listRequests } from "@/lib/booking/waitlist-admin";
import { clockLabel, requestState } from "@/lib/booking/waitlist-display";
import { WaitlistControls } from "./waitlist-controls";

const labels = {
  waiting: "En attente",
  booked: "RDV réservé",
  offered: "Créneau proposé",
  expired: "Demande expirée",
  failed: "Échec d’envoi",
  uncertain: "Envoi incertain",
  warned: "Alerte 48 h envoyée",
};
const timestamp = new Intl.DateTimeFormat("fr-FR", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});
export async function Waitlist({ filter }: { filter: string }) {
  const now = new Date();
  const today = DateTime.fromJSDate(now, { zone: TIME_ZONE }).toISODate()!;
  const selected =
    /^\d{4}-\d{2}-\d{2}$/.test(filter) && DateTime.fromISO(filter).isValid
      ? filter
      : null;
  const from = DateTime.fromISO(selected ?? today, { zone: "utc" });
  const until = selected
    ? from.plus({ days: 1 })
    : from.plus({ months: 2 }).startOf("month");
  const [rows, { enabled, pausedDates }] = await Promise.all([
    listRequests(from.toJSDate(), until.toJSDate()),
    prisma.waitlistSettings.findUniqueOrThrow({ where: { id: 1 } }),
  ]);
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const date = row.requestedDate.toISOString().slice(0, 10);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date)!.push(row);
  }
  return (
    <main className="mx-auto w-full max-w-3xl px-3 pb-12 pt-16 font-sans text-[#49352d]">
      <div className="rounded-3xl border border-[#dbcac1] bg-[#fffdfb] p-4 sm:p-7">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-primary text-2xl font-bold">Liste d’attente</h1>
          <form action="/dashboard/waitlist">
            {selected && <input name="date" type="hidden" value={selected} />}
            <button
              aria-label="Actualiser"
              className="grid size-11 place-items-center rounded-full border border-[#e4d6cd] hover:bg-[#faf7f5]"
            >
              <RefreshCw size={16} />
            </button>
          </form>
        </header>
        <div className="grid gap-2">
          <WaitlistToggle enabled={enabled} />
          {selected && selected >= today && (
            <WaitlistToggle
              date={selected}
              globalEnabled={enabled}
              enabled={!pausedDates.includes(selected)}
            />
          )}
        </div>
        <form
          action="/dashboard/waitlist"
          className="my-5 flex flex-wrap items-center gap-2 border-b border-[#e4d6cd] pb-5"
        >
          <Link
            prefetch={false}
            href="/dashboard/waitlist"
            aria-current={!selected ? "page" : undefined}
            className="flex min-h-11 items-center rounded-full bg-[#f4ede8] px-4 text-sm font-semibold aria-[current=page]:bg-[#6f574e] aria-[current=page]:text-white"
          >
            {selected ? "Toutes les dates" : "Toutes (" + rows.length + ")"}
          </Link>
          <div className="flex min-w-0 flex-1 basis-52 items-center gap-2">
            <input
              key={filter}
              aria-label="Filtrer par date"
              type="date"
              name="date"
              defaultValue={selected ?? ""}
              required
              className="h-11 min-w-0 flex-1 appearance-none rounded-xl border border-[#d9c8bd] bg-white px-2 text-base"
            />
            <button className="flex min-h-11 items-center gap-2 rounded-xl bg-[#49352d] px-3 text-sm font-semibold text-white">
              <ListFilter size={16} />
              Filtrer
            </button>
          </div>
        </form>
        {!rows.length && (
          <div className="py-10 text-center">
            <CalendarDays
              aria-hidden
              className="mx-auto mb-4 size-8 text-[#937669]"
            />
            <h2 className="font-semibold">
              {selected
                ? "Aucune demande le " + from.toFormat("dd/MM/yyyy")
                : "Aucune demande à venir"}
            </h2>
            <p className="mt-1 text-sm text-[#72594e]">
              {selected
                ? "Choisis un autre jour ou affiche toutes les dates."
                : "Les nouvelles inscriptions seront regroupées par jour."}
            </p>
          </div>
        )}
        {[...groups].map(([date, entries]) => (
          <section key={date} className="mt-6">
            <h2 className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold text-[#6f574e]">
              <span className="first-letter:uppercase">
                {DateTime.fromISO(date)
                  .setLocale("fr")
                  .toFormat("cccc d MMMM yyyy")}
              </span>
              <span className="rounded-full bg-[#f4ede8] px-2.5 py-1 text-xs">
                {entries.length}
              </span>
            </h2>
            <div className="divide-y divide-[#e4d6cd] rounded-2xl border border-[#e4d6cd] bg-white px-3 sm:px-4">
              {entries.map((row) => {
                const paused = pausedDates.includes(date);
                const state = requestState(row, now);
                const tone =
                  state === "failed"
                    ? "bg-[#f4d8d4] text-[#873e49]"
                    : state === "uncertain"
                      ? "bg-amber-100 text-amber-900"
                      : ["booked", "offered", "warned"].includes(state)
                        ? "bg-[#dcebe1] text-[#295341]"
                        : "bg-[#f1e7e2]";
                const client = encodeURIComponent(row.userId);
                return (
                  <details key={row.id} className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-2 py-4 [&::-webkit-details-marker]:hidden">
                      <div className="w-16 shrink-0 text-center">
                        <strong className="block text-base tabular-nums">
                          {row.latestEndMin - row.earliestMin ===
                          row.durationMin
                            ? clockLabel(row.earliestMin)
                            : "Flexible"}
                        </strong>
                        <span className="text-xs text-[#72594e]">
                          {row.durationMin / 60} h
                        </span>
                      </div>
                      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-1.5 border-s border-[#e4d6cd] ps-3">
                        <strong
                          className="truncate text-sm sm:text-base"
                          dir="auto"
                        >
                          {row.name}
                        </strong>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
                        >
                          {labels[state]}
                          {paused && " · Jour suspendu"}
                        </span>
                      </div>
                      <ChevronDown
                        size={16}
                        className="shrink-0 group-open:rotate-180"
                      />
                    </summary>
                    <div className="mb-4 rounded-xl bg-[#f1e7e2]/70 p-3 text-sm leading-6">
                      <a
                        className="block w-fit break-all underline underline-offset-2"
                        href={`mailto:${row.email}`}
                      >
                        {row.email}
                      </a>
                      <p>
                        WhatsApp ·{" "}
                        <a
                          className="underline underline-offset-2"
                          href={`tel:+${row.phone}`}
                        >
                          +{row.phone}
                        </a>
                      </p>
                      <p>
                        Plage demandée · {clockLabel(row.earliestMin)} –{" "}
                        {clockLabel(row.latestEndMin)}
                      </p>
                      <p>Accord WhatsApp · {timestamp.format(row.consentAt)}</p>
                      {row.warningFailedAt && (
                        <p>
                          Échec du rappel ·{" "}
                          {timestamp.format(row.warningFailedAt)}
                        </p>
                      )}
                      {row.warnedAt && (
                        <p>
                          Alerte 48 h acceptée ·{" "}
                          {timestamp.format(row.warnedAt)}
                        </p>
                      )}
                      {row.slotFailedAt && (
                        <p>
                          Échec de la proposition ·{" "}
                          {timestamp.format(row.slotFailedAt)}
                        </p>
                      )}
                      {row.notifiedAt && (
                        <p>
                          Proposition acceptée par WhatsApp ·{" "}
                          {timestamp.format(row.notifiedAt)}{" "}
                          {row.offeredMin !== null &&
                            "pour " + clockLabel(row.offeredMin)}
                        </p>
                      )}
                      {state === "uncertain" && (
                        <p>
                          Envoi à vérifier dans la conversation. Relance bloquée
                          pour éviter un doublon.
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold [&_a]:rounded-full [&_a]:border [&_a]:border-[#dacbc2] [&_a]:bg-white [&_a]:px-3 [&_a]:py-2">
                        {row.conversation && (
                          <Link
                            prefetch={false}
                            href={`/dashboard/messages?request=${encodeURIComponent(row.id)}`}
                          >
                            Conversation
                          </Link>
                        )}
                        <Link
                          prefetch={false}
                          href={`/dashboard/users?client=${client}`}
                        >
                          Fiche cliente
                        </Link>
                        <Link
                          prefetch={false}
                          href={`/dashboard?clientId=${client}`}
                        >
                          Planning
                        </Link>
                      </div>
                      <WaitlistControls
                        key={row.updatedAt.toISOString()}
                        id={row.id}
                        version={row.updatedAt.toISOString()}
                        send={
                          enabled &&
                          !paused &&
                          ["waiting", "warned", "failed"].includes(state)
                        }
                        retry={state === "failed"}
                      />
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
