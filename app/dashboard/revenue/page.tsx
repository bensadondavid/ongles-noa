import Link from "next/link";
import { DateTime } from "luxon";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { verifAdmin } from "@/lib/auth/verif-admin";
import {
  frenchNames,
  itemNames,
  priceAppointment,
} from "@/lib/booking/appointment-pricing";
import { prisma } from "@/lib/data/prisma";
import { money } from "@/lib/booking/revenue";
import { summarize } from "@/lib/accounting/ledger";
import { Journal, type JournalEntry } from "./journal";
import { DayBookings, DayPicker } from "./day-bookings";
import { RevenueChart } from "./revenue-chart";

const zone = "Asia/Jerusalem";
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const panel = "rounded-2xl border border-[#cdbcb0] bg-[#f8f3ef] p-4";
const base = "/dashboard/revenue";

export default async function RevenuePage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    day?: string;
    view?: string;
    year?: string;
  }>;
}) {
  await verifAdmin();
  const params = await searchParams;
  const now = DateTime.now().setZone(zone);
  const unit = params.view === "year" ? "year" : params.month ? "month" : "day";
  const value =
    unit === "year" ? params.year : unit === "day" ? params.day : params.month;
  const pattern =
    unit === "year"
      ? /^\d{4}$/
      : unit === "day"
        ? /^\d{4}-\d{2}-\d{2}$/
        : /^\d{4}-\d{2}$/;
  const parsed =
    typeof value === "string" && pattern.test(value)
      ? DateTime.fromISO(value, { zone })
      : now;
  const start = (
    parsed.isValid && parsed.year >= 1900 && parsed.year < 9999 ? parsed : now
  ).startOf(unit);
  const end = start.plus({ [unit]: 1 });
  const annual = unit === "year";
  const daily = unit === "day";
  const anchor = start.hasSame(now, unit) ? now : start;
  const href = (date: DateTime, mode = unit) =>
    mode === "year"
      ? `${base}?view=year&year=${date.year}`
      : mode === "day"
        ? `${base}?day=${date.toISODate()}`
        : `${base}?month=${date.toFormat("yyyy-MM")}`;
  const period = start.toFormat(
    annual ? "yyyy" : daily ? "yyyy-MM-dd" : "yyyy-MM",
  );
  // PostgreSQL DATE values represent local calendar days, not midnight instants in Jerusalem.
  const dates = {
    gte: new Date(start.toISODate()!),
    lt: new Date(end.toISODate()!),
  };
  const [appointments, payments, costs, services, options] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        OR: [
          {
            startsAt: { gte: start.toJSDate(), lt: end.toJSDate() },
            status: "CONFIRMED",
          },
          ...(!daily ? [{ accounting: { paidOn: dates } }] : []),
        ],
      },
      orderBy: { startsAt: daily ? "asc" : "desc" },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        customerName: true,
        customerEmail: true,
        status: true,
        appointmentItem: true,
        appointmentOption: true,
        accounting: true,
      },
    }),
    daily
      ? []
      : prisma.appointmentAccounting.findMany({
          where: { paidOn: dates },
          orderBy: { paidOn: "desc" },
          select: {
            id: true,
            appointmentId: true,
            paidOn: true,
            method: true,
            amountMinor: true,
            services: true,
            options: true,
            appointment: { select: { customerName: true, startsAt: true } },
          },
        }),
    daily
      ? []
      : prisma.expense.findMany({
          select: {
            id: true,
            spentOn: true,
            version: true,
            category: true,
            description: true,
            amountMinor: true,
            method: true,
            voided: true,
          },
          where: { spentOn: dates },
          orderBy: { spentOn: "desc" },
        }),
    prisma.prestations.findMany({
      select: { name: true, price: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.options.findMany({
      select: { name: true, price: true, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const receipts = payments.map((p) => ({
    id: p.id,
    appointmentId: p.appointmentId,
    date: isoDay(p.paidOn!),
    customer: p.appointment?.customerName ?? "Rendez-vous supprimé",
    appointmentDate: p.appointment
      ? DateTime.fromJSDate(p.appointment.startsAt, { zone }).toISODate()!
      : "",
    method: p.method ?? "Autre",
    amountMinor: p.amountMinor,
    items: [
      ...frenchNames(p.services, "prestations"),
      ...frenchNames(p.options, "options"),
    ].join(", "),
  }));
  const expenses = costs.map(({ spentOn, ...cost }) => ({
    ...cost,
    spentOn: isoDay(spentOn),
  }));
  const { received, spent, balance, byMethod } = summarize(receipts, expenses);
  const entries: JournalEntry[] = [];
  const clients = new Map<
    string,
    {
      name: string;
      email: string;
      amount: number;
      past: number;
      count: number;
      items: Map<string, number>;
    }
  >();
  const periods = Array.from(
    { length: annual ? 12 : daily ? 1 : start.daysInMonth! },
    (_, i) => {
      const date = start
        .plus(annual ? { months: i } : { days: i })
        .setLocale("fr");
      return {
        label: date.toFormat(annual ? "LLL" : "dd"),
        title: date.toFormat(annual ? "LLLL yyyy" : "d LLLL yyyy"),
        received: 0,
        completed: 0,
        planned: 0,
      };
    },
  );
  for (const payment of payments) {
    const date = payment.paidOn!;
    const index = annual
      ? date.getUTCMonth()
      : daily
        ? 0
        : date.getUTCDate() - 1;
    periods[index].received += payment.amountMinor;
  }
  let unpaid = 0,
    forecast = 0,
    estimated = 0,
    missing = 0;
  for (const a of appointments) {
    const local = DateTime.fromJSDate(a.startsAt, { zone });
    const record = a.accounting;
    const price = priceAppointment(a, services, options);
    const amountMinor = record?.amountMinor ?? Math.round(price.amount * 100);
    const past = a.endsAt <= now.toJSDate();
    const paidOn = record?.paidOn ? isoDay(record.paidOn) : null;
    const status = paidOn
      ? "Encaissé"
      : !record
        ? "À vérifier"
        : past
          ? "En attente"
          : "À venir";
    entries.push({
      id: a.id,
      date: local.toISODate()!,
      startTime: local.toFormat("HH:mm"),
      customerName: a.customerName,
      amountMinor,
      estimated: !record,
      missing: !!price.missingPrices,
      services: record
        ? frenchNames(record.services, "prestations")
        : itemNames(a.appointmentItem, "prestations"),
      options: record
        ? frenchNames(record.options, "options")
        : itemNames(a.appointmentOption, "options"),
      status: a.status === "NO_SHOW" ? "Absence · " + status : a.status === "CANCELLED" ? "RDV annulé · " + status : status,
      accounting: record
        ? {
            amountMinor,
            discountMinor: record.discountMinor,
            paidOn,
            services: record.services,
            options: record.options,
            method: record.method,
            note: record.note,
            version: record.version,
          }
        : null,
    });
    // A payment in this period may belong to a different booking period.
    if (
      a.status !== "CONFIRMED" ||
      a.startsAt < start.toJSDate() ||
      a.startsAt >= end.toJSDate()
    )
      continue;
    if (!paidOn) {
      if (!past) forecast += amountMinor;
      else if (!record) estimated += amountMinor;
      else unpaid += amountMinor;
    }
    missing += price.missingPrices;
    const point = periods[annual ? local.month - 1 : daily ? 0 : local.day - 1];
    point[past ? "completed" : "planned"] += amountMinor;
    const key = a.customerEmail.trim().toLowerCase() || a.id;
    const client = clients.get(key) ?? {
      name: a.customerName,
      email: a.customerEmail,
      amount: 0,
      past: 0,
      count: 0,
      items: new Map<string, number>(),
    };
    client.amount += amountMinor;
    if (past) client.past += amountMinor;
    client.count++;
    for (const name of price.names)
      client.items.set(name, (client.items.get(name) ?? 0) + 1);
    clients.set(key, client);
  }
  const catalog = {
    services: services.filter((s) => s.isActive).map((s) => s.name),
    options: options.filter((o) => o.isActive).map((o) => o.name),
  };
  const total = periods.reduce((sum, p) => sum + p.completed + p.planned, 0);
  return (
    <main className="min-h-full overflow-y-auto bg-background px-3 py-16 font-sans text-[#392c27] sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-3xl font-bold">Compta</h1>
          <nav
            aria-label="Période"
            className="grid grid-cols-3 rounded-2xl bg-[#ede4dc] p-1 text-sm font-bold"
          >
            {(["day", "month", "year"] as const).map((mode, i) => (
              <Link
                key={mode}
                href={href(anchor, mode)}
                aria-current={unit === mode ? "page" : undefined}
                className={`rounded-xl px-3 py-3 text-center sm:px-6 ${unit === mode ? "bg-[#563a31] text-white shadow-sm" : "text-[#624a40] hover:bg-[#e1d3c8]"}`}
              >
                {["Jour", "Mois", "Année"][i]}
              </Link>
            ))}
          </nav>
        </div>
        <nav className="my-4 flex items-center justify-between rounded-2xl bg-[#f8f3ef] p-2">
          <Link
            href={href(start.minus({ [unit]: 1 }))}
            aria-label="Période précédente"
            className="p-2"
          >
            <ChevronLeft />
          </Link>
          {daily ? (
            <DayPicker
              key={period}
              date={period}
              label={start.setLocale("fr").toFormat("cccc d LLLL yyyy")}
            />
          ) : (
            <b className="capitalize">
              {start.setLocale("fr").toFormat(annual ? "yyyy" : "LLLL yyyy")}
            </b>
          )}
          <Link href={href(end)} aria-label="Période suivante" className="p-2">
            <ChevronRight />
          </Link>
        </nav>
        <section className="overflow-hidden rounded-2xl bg-[#f9f4f0] shadow-sm">
          {daily && (
            <DayBookings key={period} entries={entries} catalog={catalog} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#674b40] px-4 py-5 text-white sm:px-6">
            <span className="font-medium">
              Estimation{" "}
              {daily ? "de la journée" : annual ? "de l’année" : "du mois"}
            </span>
            <strong aria-live="polite" className="text-xl tabular-nums">
              {money.format(total / 100)}
            </strong>
            {missing > 0 && (
              <p className="w-full text-sm">
                Estimation partielle · tarif à préciser
              </p>
            )}
          </div>
        </section>
        {!daily && (
          <section className={panel + " mt-4"}>
            <RevenueChart
              key={period}
              periods={periods.map((p) => ({
                ...p,
                received: p.received / 100,
                completed: p.completed / 100,
                planned: p.planned / 100,
              }))}
              annual={annual}
            />
          </section>
        )}
        {!daily && (
          <details key={period} className="mt-5">
            <summary className="cursor-pointer rounded-xl bg-[#ede4dc] p-4 text-sm font-semibold">
              Encaissements, dépenses et export
            </summary>
            <div className="mt-3">
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
                {Object.entries({
                  Encaissé: received,
                  Dépenses: spent,
                  "Solde de la période": balance,
                  "En attente": unpaid,
                  "Passé à vérifier": estimated,
                  "À venir estimé": forecast,
                }).map(([label, n]) => (
                  <div
                    key={label}
                    className={
                      label === "Encaissé"
                        ? "rounded-2xl bg-[#63473f] p-4 text-white"
                        : panel
                    }
                  >
                    <p className="text-sm">{label}</p>
                    <strong className="mt-1 block text-xl tabular-nums wrap-anywhere sm:text-2xl">
                      {money.format(n / 100)}
                    </strong>
                  </div>
                ))}
              </div>
              <div className={panel + " mt-3 text-sm"}>
                <p>
                  Le solde correspond aux encaissements moins les dépenses
                  réglées sur la période. Les rendez-vous passés sans fiche
                  restent à vérifier. Les anciens prix manquants sont estimés au
                  tarif actuel si disponible.
                </p>
                {missing > 0 && (
                  <p className="mt-2 font-bold">
                    {missing} tarif(s) introuvable(s) exclus des estimations.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-3">
                  {[...byMethod].map(([name, n]) => (
                    <b key={name}>
                      {name} · {money.format(n / 100)}
                    </b>
                  ))}
                </div>
              </div>
              <Journal
                key={"journal-" + period}
                entries={entries}
                receipts={receipts}
                expenses={expenses}
                catalog={catalog}
                period={period}
              />
              <details className={panel}>
                <summary className="cursor-pointer font-bold">
                  Total par cliente · rendez-vous confirmés ({clients.size})
                </summary>
                {[...clients]
                  .sort((a, b) => b[1].amount - a[1].amount)
                  .map(([key, c]) => (
                    <div
                      className="mt-3 border-t pt-3 text-sm wrap-anywhere"
                      key={key}
                    >
                      <b>
                        {c.name} · {c.count} RDV ·{" "}
                        {money.format(c.amount / 100)}
                      </b>
                      <p>{c.email}</p>
                      <p>
                        Passés · {money.format(c.past / 100)} — À venir ·{" "}
                        {money.format((c.amount - c.past) / 100)}
                      </p>
                      <p>
                        {[...c.items]
                          .map(([name, count]) =>
                            count > 1 ? `${name} × ${count}` : name,
                          )
                          .join(", ")}
                      </p>
                    </div>
                  ))}
              </details>
            </div>
          </details>
        )}
      </div>
    </main>
  );
}
