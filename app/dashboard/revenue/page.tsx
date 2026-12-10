import Link from "next/link";
import { DateTime } from "luxon";
import { ChevronLeft, ChevronRight, TrendingUp } from "lucide-react";
import { verifAdmin } from "@/lib/auth/verif-admin";
import { priceAppointmentItems } from "@/lib/booking/appointment-pricing";
import { prisma } from "@/lib/data/prisma";

const TIME_ZONE = "Asia/Jerusalem";
const money = new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "ILS", maximumFractionDigits: 0,
});
export default async function RevenuePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; view?: string; year?: string }>;
}) {
  await verifAdmin();

  const { month, view, year } = await searchParams;
  const now = DateTime.now().setZone(TIME_ZONE);
  const annual = view === "year";
  const selectedMonth = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
    ? DateTime.fromISO(`${month}-01`, { zone: TIME_ZONE })
    : now.startOf("month");
  const selectedYear = year && /^\d{4}$/.test(year) ? Number(year) : now.year;
  const monthlyLinkMonth = annual
    ? (selectedYear === now.year ? now.toFormat("yyyy-MM") : `${selectedYear}-01`)
    : selectedMonth.toFormat("yyyy-MM");
  const start = annual
    ? DateTime.fromObject({ year: selectedYear, month: 1, day: 1 }, { zone: TIME_ZONE })
    : selectedMonth.startOf("month");
  const end = annual ? start.plus({ years: 1 }) : start.plus({ months: 1 });

  const [appointments, services, options] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        startsAt: { gte: start.toJSDate(), lt: end.toJSDate() },
        status: "CONFIRMED",
      },
      orderBy: { startsAt: "asc" },
      select: {
        id: true, startsAt: true, endsAt: true, customerName: true,
        customerEmail: true,
        appointmentItem: true, appointmentOption: true,
      },
    }),
    prisma.prestations.findMany({ select: { name: true, price: true } }),
    prisma.options.findMany({ select: { name: true, price: true } }),
  ]);

  const rows = appointments.map((appointment) => {
    const servicePrices = priceAppointmentItems(appointment.appointmentItem, services, "prestations");
    const optionPrices = priceAppointmentItems(appointment.appointmentOption, options, "options");
    const items = [...servicePrices.items, ...optionPrices.items];
    return {
      ...appointment,
      amount: items.reduce((sum, item) => sum + item.price, 0),
      completed: appointment.endsAt <= now.toJSDate(),
      names: items.map((item) => item.name),
      missingPrices: servicePrices.missing + optionPrices.missing,
      currentPriceItems: servicePrices.currentPrices + optionPrices.currentPrices,
    };
  });
  const completedRows = rows.filter((row) => row.completed);
  const plannedRows = rows.filter((row) => !row.completed);
  const completedTotal = completedRows.reduce((sum, row) => sum + row.amount, 0);
  const plannedTotal = plannedRows.reduce((sum, row) => sum + row.amount, 0);
  const missingPrices = rows.reduce((sum, row) => sum + row.missingPrices, 0);
  const currentPriceItems = rows.reduce((sum, row) => sum + row.currentPriceItems, 0);

  // L'e-mail enregistré sur le rendez-vous sert de clé commune aux clientes
  // avec compte et aux clientes ajoutées manuellement sans compte.
  const clientGroups = rows.reduce((groups, row) => {
    const email = row.customerEmail.trim().toLowerCase();
    const key = email || row.id;
    const group = groups.get(key) ?? {
      key,
      name: row.customerName,
      email,
      amount: 0,
      completedAmount: 0,
      plannedAmount: 0,
      appointmentCount: 0,
      missingPrices: 0,
      itemCounts: new Map<string, number>(),
    };
    group.name = row.customerName;
    group.amount += row.amount;
    group.appointmentCount++;
    group.missingPrices += row.missingPrices;
    if (row.completed) group.completedAmount += row.amount;
    else group.plannedAmount += row.amount;
    for (const name of row.names) {
      group.itemCounts.set(name, (group.itemCounts.get(name) ?? 0) + 1);
    }
    groups.set(key, group);
    return groups;
  }, new Map<string, {
    key: string;
    name: string;
    email: string;
    amount: number;
    completedAmount: number;
    plannedAmount: number;
    appointmentCount: number;
    missingPrices: number;
    itemCounts: Map<string, number>;
  }>());
  const clients = [...clientGroups.values()].sort((a, b) =>
    b.amount - a.amount || a.name.localeCompare(b.name, "fr"),
  );

  const periods = Array.from({ length: annual ? 12 : start.daysInMonth ?? 30 }, (_, index) => {
    const date = annual ? start.plus({ months: index }) : start.plus({ days: index });
    const periodRows = rows.filter((row) => {
      const local = DateTime.fromJSDate(row.startsAt).setZone(TIME_ZONE);
      return annual ? local.month === date.month : local.day === date.day;
    });
    return {
      label: annual ? date.setLocale("fr").toFormat("LLL") : date.toFormat("dd"),
      completed: periodRows.filter((row) => row.completed).reduce((sum, row) => sum + row.amount, 0),
      planned: periodRows.filter((row) => !row.completed).reduce((sum, row) => sum + row.amount, 0),
    };
  });
  const maxPeriod = Math.max(1, ...periods.map((period) => period.completed + period.planned));
  const previousHref = annual
    ? `/dashboard/revenue?view=year&year=${selectedYear - 1}`
    : `/dashboard/revenue?month=${start.minus({ months: 1 }).toFormat("yyyy-MM")}`;
  const nextHref = annual
    ? `/dashboard/revenue?view=year&year=${selectedYear + 1}`
    : `/dashboard/revenue?month=${end.toFormat("yyyy-MM")}`;

  return (
    <main className="min-h-full overflow-y-auto bg-background px-4 py-16 font-sans text-[#302724] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex items-center gap-4">
          <div className="rounded-2xl border border-[#BBA99D] bg-[#F7F3EF] p-3 text-[#6A4840] shadow-sm">
            <TrendingUp className="size-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Chiffre d’affaires</h1>
            <p className="mt-1 text-sm font-medium text-[#584A44]">Rendez-vous confirmés, hors annulations</p>
          </div>
        </div>

        <div className="mb-4 inline-flex rounded-xl border border-[#A9978C] bg-[#E9E0D9] p-1" aria-label="Période du graphique">
          <Link href={`/dashboard/revenue?month=${monthlyLinkMonth}`} aria-current={!annual ? "page" : undefined} className={`rounded-lg px-5 py-2.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#302724] ${!annual ? "bg-[#63473F] text-white shadow-sm" : "text-[#40332E] hover:bg-[#F7F3EF]"}`}>Mensuel</Link>
          <Link href={`/dashboard/revenue?view=year&year=${annual ? selectedYear : selectedMonth.year}`} aria-current={annual ? "page" : undefined} className={`rounded-lg px-5 py-2.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#302724] ${annual ? "bg-[#63473F] text-white shadow-sm" : "text-[#40332E] hover:bg-[#F7F3EF]"}`}>Annuel</Link>
        </div>

        <nav className="mb-6 flex items-center justify-between rounded-2xl border border-[#CBBDB3] bg-[#F7F3EF] p-2 shadow-sm" aria-label="Choisir la période">
          <Link className="rounded-xl p-2 text-[#40332E] hover:bg-[#E9E0D9] focus-visible:outline-2 focus-visible:outline-[#302724]" href={previousHref} aria-label={annual ? "Année précédente" : "Mois précédent"}><ChevronLeft className="size-5" /></Link>
          <span className="text-lg font-bold capitalize text-[#302724]">{annual ? selectedYear : start.setLocale("fr").toFormat("LLLL yyyy")}</span>
          <Link className="rounded-xl p-2 text-[#40332E] hover:bg-[#E9E0D9] focus-visible:outline-2 focus-visible:outline-[#302724]" href={nextHref} aria-label={annual ? "Année suivante" : "Mois suivant"}><ChevronRight className="size-5" /></Link>
        </nav>

        <div className="grid gap-4 sm:grid-cols-3">
          <Summary title="CA estimé des rendez-vous passés" value={completedTotal} count={completedRows.length} />
          <Summary title="Potentiel des rendez-vous à venir" value={plannedTotal} count={plannedRows.length} />
          <Summary title="Potentiel total" value={completedTotal + plannedTotal} count={rows.length} />
        </div>

        <p className="mt-4 rounded-xl border border-[#C8B7AA] bg-[#EFE6DE] px-4 py-3 text-sm leading-6 text-[#493A34]">
          Montants estimés à partir des prestations réservées. Un rendez-vous passé est compté après son heure de fin ; les paiements encaissés ne sont pas enregistrés ici.
          {currentPriceItems > 0 && ` ${currentPriceItems} prestation${currentPriceItems > 1 ? "s" : ""} ancienne${currentPriceItems > 1 ? "s" : ""} estimée${currentPriceItems > 1 ? "s" : ""} au tarif actuel.`}
          {missingPrices > 0 && ` ${missingPrices} prix introuvable${missingPrices > 1 ? "s" : ""} exclu${missingPrices > 1 ? "s" : ""} des montants.`}
        </p>

        <section className="mt-6 rounded-3xl border border-[#CBBDB3] bg-[#F7F3EF] p-5 shadow-sm sm:p-7" aria-label="Graphique du chiffre d’affaires">
          <h2 className="text-lg font-bold text-[#302724]">Évolution {annual ? "mensuelle" : "quotidienne"}</h2>
          <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold text-[#493A34]">
            <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[#63473F]" /> Rendez-vous passés</span>
            <span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[#BD7765]" /> À venir</span>
          </div>
          <div className="mt-5 overflow-x-auto pb-2">
            <div className="flex min-w-max items-end gap-2 border-b border-[#B9A99D] pb-2">
              {periods.map((period, index) => {
                const total = period.completed + period.planned;
                return <div key={index} tabIndex={0} aria-label={`${period.label} : ${money.format(period.completed)} passés, ${money.format(period.planned)} à venir`} className={`flex flex-col items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#63473F] ${annual ? "w-14 sm:w-16" : "w-9"}`} title={`${period.label} : ${money.format(period.completed)} passés, ${money.format(period.planned)} à venir`}>
                  <div className="flex h-36 w-full flex-col justify-end overflow-hidden rounded-t-sm bg-[#E9E0D9]">
                    {total > 0 && <div className="flex min-h-1 w-full flex-col justify-end" style={{ height: `${Math.max(4, total / maxPeriod * 100)}%` }}>
                      {period.planned > 0 && <div className="bg-[#BD7765]" style={{ height: `${period.planned / total * 100}%` }} />}
                      {period.completed > 0 && <div className="bg-[#63473F]" style={{ height: `${period.completed / total * 100}%` }} />}
                    </div>}
                  </div>
                  <span className="text-xs font-bold text-[#493A34]">{period.label}</span>
                </div>;
              })}
            </div>
          </div>
          <p className="mt-3 text-sm text-[#584A44]">Survole une barre pour voir son montant. Les jours sans rendez-vous sont affichés à zéro.</p>
        </section>

        <section className="mt-9">
          <h2 className="mb-1 text-xl font-bold text-[#302724]">Total par cliente</h2>
          <p className="mb-4 text-sm text-[#584A44]">Prestations et options de tous ses rendez-vous sur la période sélectionnée.</p>
          {clients.length === 0 ? (
            <p className="rounded-2xl border border-[#CBBDB3] bg-[#F7F3EF] p-6 text-[#493A34]">Aucun rendez-vous confirmé sur cette période.</p>
          ) : (
            <ul className="space-y-3">
              {clients.map((client) => (
                <li key={client.key} className="grid gap-4 rounded-2xl border border-[#CBBDB3] bg-[#F7F3EF] p-5 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#302724]">{client.name}</p>
                    <p className="mt-1 break-all text-sm text-[#584A44]">{client.appointmentCount} rendez-vous · {client.email}</p>
                    <p className="mt-2 text-sm leading-6 text-[#493A34]">
                      {[...client.itemCounts].map(([name, count]) => count > 1 ? `${name} × ${count}` : name).join(", ") || "Prestation sans prix"}
                      {client.missingPrices > 0 ? " · prix incomplet" : ""}
                    </p>
                    <p className="mt-2 text-sm font-medium text-[#584A44]">Passés : {money.format(client.completedAmount)} · À venir : {money.format(client.plannedAmount)}</p>
                  </div>
                  <div className="border-t border-[#D7CCC4] pt-3 sm:border-t-0 sm:border-l sm:py-2 sm:pl-6">
                    <span className="block text-xs font-bold uppercase tracking-wide text-[#584A44]">Total cliente</span>
                    <strong className="mt-1 block text-2xl font-bold tabular-nums text-[#302724]">{money.format(client.amount)}</strong>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function Summary({ title, value, count }: { title: string; value: number; count: number }) {
  return (
    <div className="rounded-2xl border border-[#CBBDB3] bg-[#F7F3EF] p-5 shadow-sm">
      <p className="min-h-10 text-sm font-semibold leading-5 text-[#493A34]">{title}</p>
      <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-[#302724]">{money.format(value)}</p>
      <p className="mt-2 text-sm font-medium text-[#584A44]">{count} rendez-vous</p>
    </div>
  );
}
