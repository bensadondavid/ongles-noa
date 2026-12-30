import { WaitlistToggle } from "./waitlist-toggle";
import { prisma } from "@/lib/data/prisma";
import Link from "next/link";
import { DateTime } from "luxon";
import { ChevronDown } from "lucide-react";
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
  return (
    <main className="mx-auto w-full max-w-3xl px-3 pb-10 pt-16 font-sans text-[#49352d]">
      <div className="rounded-3xl border border-[#cdbbb2] bg-[#faf7f5] p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-primary text-xl font-bold">
            Liste d’attente ({rows.length})
          </h1>
          <form action="/dashboard/waitlist" method="get">
            <button className="p-2 text-sm underline">
              {selected ? "Toutes les dates" : "Actualiser"}
            </button>
          </form>
        </div>
        <form
          action="/dashboard/waitlist"
          className="my-3 flex flex-wrap items-center gap-2"
        >
          <input
            aria-label="Jour souhaité"
            type="date"
            name="date"
            defaultValue={selected ?? ""}
            required
            className="min-h-11 rounded-xl border border-[#cdbbb2] bg-white px-3"
          />
          <button className="min-h-11 rounded-xl bg-[#6f574e] px-4 text-white">
            Voir le jour
          </button>
        </form>
        <WaitlistToggle enabled={enabled} />
        {selected && selected >= today && (
          <WaitlistToggle
            enabled={!pausedDates.includes(selected)}
            globalEnabled={enabled}
            date={selected}
          />
        )}
        {selected && (
          <h2 className="mb-3 font-semibold">
            {from.setLocale("fr").toFormat("cccc d MMMM yyyy")}
          </h2>
        )}
        {!rows.length && (
          <p className="py-8 text-center text-sm">
            Aucune demande pour cette période.
          </p>
        )}
        <div className="divide-y divide-[#cdbbb2]">
          {rows.map((row) => {
            const paused = pausedDates.includes(
              row.requestedDate.toISOString().slice(0, 10),
            );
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
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate" dir="auto">
                      {row.name}
                    </strong>
                    <span className="text-sm text-[#6f574e]">
                      {DateTime.fromJSDate(row.requestedDate, { zone: "utc" })
                        .setLocale("fr")
                        .toFormat("d MMM yyyy")}{" "}
                      · {clockLabel(row.earliestMin)} –{" "}
                      {clockLabel(row.latestEndMin)}
                    </span>
                  </div>
                  <span
                    className={`max-w-[40%] rounded-xl px-2 py-1 text-center text-xs font-semibold ${tone}`}
                  >
                    {labels[state]}
                    {paused && " · Jour suspendu"}
                  </span>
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
                  <p>Durée souhaitée · {row.durationMin / 60} h</p>
                  <p>Accord WhatsApp · {timestamp.format(row.consentAt)}</p>
                  {row.warningFailedAt && (
                    <p>
                      Échec du rappel · {timestamp.format(row.warningFailedAt)}
                    </p>
                  )}
                  {row.warnedAt && (
                    <p>
                      Alerte 48 h acceptée · {timestamp.format(row.warnedAt)}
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
                  <div className="mt-2 flex flex-wrap gap-4 font-semibold underline underline-offset-4">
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
      </div>
    </main>
  );
}
