"use client";

import { DropdownMenu, Tabs } from "radix-ui";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Search,
  Download,
  Plus,
} from "lucide-react";
import { bookingDays, receiptDays } from "./presentation";
import { useState } from "react";
import {
  AccountingEditor,
  type BookingEntry,
  type Catalog,
} from "@/components/pages/AccountingEditor";
import { csv, type ExpenseRow } from "@/lib/accounting/ledger";
import { money } from "@/lib/booking/revenue";

export type JournalEntry = BookingEntry & {
  status: string;
  estimated: boolean;
};
export type Receipt = {
  id: string;
  date: string;
  customer: string;
  method: string;
  amountMinor: number;
  items: string;
  appointmentId: string | null;
  appointmentDate: string;
};

const dateLabel = (date: string) => date.split("-").reverse().join("/");
const decimal = (amount: number) => (amount / 100).toFixed(2).replace(".", ",");

const row =
  "flex w-full min-w-0 items-center gap-2 py-4 text-left text-sm wrap-anywhere hover:bg-[#f8f3ef]";
const muted = "mt-1 block text-xs leading-5 text-[#74594d]";
const amount = "max-w-[45%] shrink-0 text-right font-semibold tabular-nums";
type Client = {
  name: string;
  email: string;
  count: number;
  amount: number;
  past: number;
  items: string;
};
export function Journal({
  entries,
  receipts,
  expenses,
  catalog,
  period,
  clients,
  children,
}: {
  entries: JournalEntry[];
  receipts: Receipt[];
  expenses: ExpenseRow[];
  catalog: Catalog;
  period: string;
  clients: Client[];
  children: React.ReactNode;
}) {
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(20);
  const { groups, count } = bookingDays(entries, filter, limit);
  function download() {
    // Cash movements only. An unpaid estimate must never become a receipt in the export.
    const movements = [
      ...receipts.map((r) => [
        r.date,
        "Recette",
        r.customer,
        r.items,
        r.method,
        decimal(r.amountMinor),
        "",
        r.appointmentDate,
        r.id,
      ]),
      ...expenses
        .filter((e) => !e.voided)
        .map((e) => [
          e.spentOn,
          "Dépense",
          e.category,
          e.description,
          e.method,
          "",
          decimal(e.amountMinor),
          "",
          e.id,
        ]),
    ].sort((a, b) => a[0].localeCompare(b[0]));
    const data = csv([
      [
        "Date",
        "Type",
        "Cliente ou catégorie",
        "Libellé",
        "Paiement",
        "Recette ILS",
        "Dépense ILS",
        "Date RDV",
        "Référence",
      ],
      ...movements,
    ]);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([data], { type: "text/csv;charset=utf-8" }),
    );
    link.download = `compta-${period}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Comptabilité
        </h1>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            aria-label="Actions comptables"
            className="grid size-11 place-items-center rounded-full bg-white"
          >
            <Ellipsis />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={5}
              className="z-50 rounded-xl bg-white p-1 font-sans text-sm text-[#49352d] shadow-lg"
            >
              <DropdownMenu.Item
                onSelect={download}
                className="flex cursor-pointer items-center gap-2 rounded-lg p-3 outline-none data-highlighted:bg-[#f8f3ef]"
              >
                <Download size={16} />
                Exporter recettes et dépenses (CSV)
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </header>
      {children}
      <Tabs.Root defaultValue="Recettes" className="mt-5">
        <Tabs.List
          aria-label="Journal comptable"
          className="grid grid-cols-3 border-b border-[#dfd3cb]"
        >
          {["Recettes", "Dépenses", "Clientes"].map((label) => (
            <Tabs.Trigger
              key={label}
              value={label}
              className="min-h-12 border-b-2 border-transparent text-sm font-semibold text-[#82695c] data-[state=active]:border-[#604439] data-[state=active]:text-[#392c27]"
            >
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="Recettes">
          <details className="group mt-4 rounded-2xl bg-white px-3 text-sm sm:px-5">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
              <CheckCircle2
                size={18}
                className="shrink-0 text-emerald-800"
                aria-hidden
              />
              Encaissements{" "}
              <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs text-emerald-900">
                {receipts.length}
              </span>
              <ChevronDown
                size={16}
                className="ml-auto group-open:rotate-180"
                aria-hidden
              />
            </summary>
            {!receipts.length && (
              <p className="pb-4">Aucun paiement reçu sur cette période.</p>
            )}
            {receiptDays(receipts).map((day) => (
              <section key={day.date}>
                <h3 className="flex flex-wrap justify-between gap-2 rounded-lg bg-[#f8f3ef] px-2 py-2 font-semibold">
                  <time dateTime={day.date}>{dateLabel(day.date)}</time>
                  <span>{money.format(day.total / 100)}</span>
                </h3>
                <div className="divide-y divide-[#eee6e0]">
                  {day.receipts.map((r) => (
                    <div
                      key={r.id}
                      className="flex justify-between gap-2 py-3 wrap-anywhere"
                    >
                      <span className="min-w-0 font-semibold">
                        {r.customer}
                        <span className={muted + " font-normal"}>
                          {r.method}
                          {r.appointmentDate &&
                            r.date !== r.appointmentDate &&
                            " · RDV du " + dateLabel(r.appointmentDate)}
                        </span>
                      </span>
                      <strong className={amount + " text-emerald-800"}>
                        {money.format(r.amountMinor / 100)}
                      </strong>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </details>
          <h2 className="mt-5 font-semibold">Rendez-vous</h2>

          <label className="my-4 flex items-center gap-2 rounded-xl border border-[#e3d9d1] bg-white px-3">
            <Search size={17} aria-hidden />
            <input
              type="search"
              className="min-h-11 w-full min-w-0"
              placeholder="Rechercher une cliente"
              aria-label="Rechercher une cliente"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setLimit(20);
              }}
            />
          </label>
          {!count && <p className="py-4 text-sm">Aucun rendez-vous trouvé.</p>}
          {groups.map(([date, bookings]) => (
            <section key={date}>
              <h3 className="mt-4 rounded-lg bg-[#f1e8e1] px-3 py-2 text-sm font-semibold">
                {dateLabel(date)}
              </h3>
              <div className="divide-y divide-[#e8ded6] px-1">
                {bookings.map((e) => (
                  <AccountingEditor
                    key={e.id}
                    booking={e}
                    catalog={catalog}
                    journalTrigger={
                      <button type="button" className={row}>
                        <span className="min-w-0 flex-1">
                          <strong>{e.customerName}</strong>
                          <span className={muted}>
                            {e.startTime} ·{" "}
                            {[...e.services, ...e.options].join(", ") ||
                              "Sans prestation"}
                          </span>
                          {e.accounting?.paidOn && (
                            <span className={muted}>
                              {e.accounting.method} ·{" "}
                              {dateLabel(e.accounting.paidOn)}
                            </span>
                          )}
                        </span>
                        <span className={amount}>
                          {e.missing && !e.accounting
                            ? "À préciser"
                            : money.format(e.amountMinor / 100)}
                          {e.estimated && !e.missing && (
                            <span className="text-xs font-normal">
                              {" "}
                              estimés
                            </span>
                          )}
                          <span
                            className={
                              "mt-1 block w-fit max-w-full ml-auto rounded-lg px-2 py-1 text-xs font-medium " +
                              (e.accounting?.paidOn
                                ? "bg-emerald-50 text-emerald-800"
                                : e.status === "À venir"
                                  ? "bg-stone-100 text-stone-600"
                                  : "bg-amber-50 text-amber-900")
                            }
                          >
                            {e.status}
                          </span>
                        </span>
                        <ChevronRight
                          aria-hidden
                          size={16}
                          className="shrink-0"
                        />
                      </button>
                    }
                  />
                ))}
              </div>
            </section>
          ))}
          {count > limit && (
            <button
              className="min-h-11 w-full text-sm font-semibold underline"
              onClick={() => setLimit(limit + 20)}
            >
              Voir plus
            </button>
          )}
        </Tabs.Content>
        <Tabs.Content value="Dépenses">
          <AccountingEditor
            journalTrigger={
              <button className="my-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#604439] text-sm font-semibold text-white">
                <Plus size={16} />
                Ajouter une dépense
              </button>
            }
          />
          {!expenses.length && (
            <p className="text-sm">
              Aucune dépense enregistrée pour cette période.
            </p>
          )}
          <div className="divide-y divide-[#e8ded6]">
            {expenses.map((e) => (
              <AccountingEditor
                key={e.id}
                expense={e}
                journalTrigger={
                  <button className={row}>
                    <span className="min-w-0 flex-1">
                      <strong>{e.category}</strong> · {e.description}
                      <span className={muted}>
                        {dateLabel(e.spentOn)} · {e.method}
                      </span>
                    </span>
                    <span className={amount}>
                      {e.voided && "Annulée · "}
                      {money.format(e.amountMinor / 100)}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                }
              />
            ))}
          </div>
        </Tabs.Content>
        <Tabs.Content
          value="Clientes"
          className="divide-y divide-[#e8ded6] text-sm"
        >
          <p className="py-4 text-[#74594d]">
            Rendez-vous confirmés · {clients.length} cliente(s)
          </p>
          {clients.map((c, i) => (
            <details key={c.email || i} className="group">
              <summary
                className={
                  row +
                  " cursor-pointer list-none [&::-webkit-details-marker]:hidden"
                }
              >
                <span className="min-w-0 flex-1">
                  <strong>{c.name}</strong>
                  <span className={muted}>{c.count} RDV</span>
                </span>
                <span className={amount}>{money.format(c.amount / 100)}</span>
                <ChevronRight size={16} className="group-open:rotate-90" />
              </summary>
              <div className="space-y-2 pb-4 wrap-anywhere">
                <p>{c.email}</p>
                <p>{c.items}</p>
                <p>
                  Passés · {money.format(c.past / 100)} — À venir ·{" "}
                  {money.format((c.amount - c.past) / 100)}
                </p>
              </div>
            </details>
          ))}
        </Tabs.Content>
      </Tabs.Root>
    </>
  );
}
