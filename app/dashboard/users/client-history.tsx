import { itemNames } from "@/lib/booking/appointment-pricing";
import { prisma } from "@/lib/data/prisma";
import { summarizeVisits } from "@/lib/booking/client-history";
import { getAppointmentDisplayStatus } from "@/lib/booking/appointment-display-status";

const date = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jerusalem",
});
const money = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "ILS",
});

// Only fetch full records for the selected account, never for every search result.
export async function ClientHistory({
  userId,
  now,
}: {
  userId: string;
  now: Date;
}) {
  const visits = await prisma.appointment.findMany({
    where: { userId },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      appointmentItem: true,
      appointmentOption: true,
      accounting: { select: { paidOn: true, amountMinor: true } },
    },
  });
  const summary = summarizeVisits(visits, now);
  return (
    <div className="mt-4 space-y-4 border-t border-white/20 pt-4">
      <div className="rounded-xl bg-[#faf7f5] p-4 text-[#49352d]">
        <p className="text-sm">Prochain rendez-vous confirmé</p>
        <p className="font-semibold">
          {summary.next ? date.format(summary.next) : "Aucun rendez-vous prévu"}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ["RDV effectués", summary.completed],
            ["Annulations", summary.cancelled],
            ["Absences", summary.missed],
            ["Encaissé", money.format(summary.paidMinor / 100)],
          ].map(([title, value]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {summary.averageDays !== null && (
          <p className="mt-3 text-sm">
            Intervalle moyen entre visites · {summary.averageDays} j
          </p>
        )}
        <p className="mt-3 text-xs text-[#6f574e]">
          RDV confirmés passés comptés comme effectués. Seuls les paiements
          enregistrés sur les RDV de ce compte sont inclus.
        </p>
      </div>
      <h3 className="font-semibold">Tous les rendez-vous ({visits.length})</h3>
      <ul className="divide-y divide-white/20">
        {visits.map((visit) => {
          const status = getAppointmentDisplayStatus(
            visit.status,
            visit.endsAt,
            now,
          );
          const names = [
            ...itemNames(visit.appointmentItem, "prestations"),
            ...itemNames(visit.appointmentOption, "options"),
          ];
          return (
            <li key={visit.id} className="space-y-1 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{date.format(visit.startsAt)}</strong>
                <span
                  className={`rounded-full border px-2 py-1 text-xs ${status.color}`}
                >
                  {status.label}
                </span>
              </div>
              <p dir="auto">
                {names.join(" · ") || "Prestation non renseignée"}
              </p>
              {visit.accounting?.paidOn && (
                <p>
                  Encaissé · {money.format(visit.accounting.amountMinor / 100)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
