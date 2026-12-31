"use client";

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
const panel = "rounded-2xl border border-[#cdbcb0] bg-[#f8f3ef] p-4";
const row =
  "flex flex-wrap items-center justify-between gap-3 border-t border-[#d7ccc4] py-4 text-sm wrap-anywhere";

export function Journal({
  entries,
  receipts,
  expenses,
  catalog,
  period,
}: {
  entries: JournalEntry[];
  receipts: Receipt[];
  expenses: ExpenseRow[];
  catalog: Catalog;
  period: string;
}) {
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(20);
  const filtered = entries.filter((entry) =>
    entry.customerName
      .toLocaleLowerCase("fr")
      .includes(filter.trim().toLocaleLowerCase("fr")),
  );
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
    <div className="my-6 grid min-w-0 gap-4">
      <section className={panel}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Journal des recettes</h2>
          <button
            type="button"
            className="min-h-10 rounded-full border border-[#80665a] px-4 text-sm font-bold"
            onClick={download}
          >
            Exporter recettes et dépenses (CSV)
          </button>
        </div>
        <details>
          <summary className="cursor-pointer py-2 font-semibold">
            Encaissements de la période ({receipts.length})
          </summary>
          {receipts.length === 0 && <p>Aucun encaissement enregistré.</p>}
          {receipts.map((r) => (
            <div className={row} key={r.id}>
              <span>
                {dateLabel(r.date)} · {r.customer} · {r.method}
              </span>
              <b>{money.format(r.amountMinor / 100)}</b>
            </div>
          ))}
        </details>
        <h3 className="mt-4 font-bold">
          Rendez-vous et paiements ({entries.length})
        </h3>
        <input
          className="my-3 min-h-11 w-full rounded-xl border border-[#ccbbae] bg-white px-3"
          type="search"
          placeholder="Rechercher une cliente"
          aria-label="Rechercher une cliente"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setLimit(20);
          }}
        />
        {!filtered.length && (
          <p className="text-sm">Aucun rendez-vous trouvé.</p>
        )}
        {filtered.slice(0, limit).map((e) => (
          <div key={e.id} className={row}>
            <div className="min-w-0 flex-auto basis-48">
              <p className="font-bold">
                {e.customerName} · {dateLabel(e.date)} à {e.startTime}
              </p>
              <p className="mt-1 text-[#695348]">
                {[...e.services, ...e.options].join(", ") || "Sans prestation"}
              </p>
              <p className="mt-1">
                {e.status}
                {e.accounting?.paidOn &&
                  ` le ${dateLabel(e.accounting.paidOn)} · ${e.accounting.method}`}
                {e.missing && " · Tarif manquant"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 max-sm:w-full max-sm:flex-col max-sm:items-stretch">
              <strong>
                {money.format(e.amountMinor / 100)}
                {e.estimated && " estimés"}
              </strong>
              <AccountingEditor booking={e} catalog={catalog} />
            </div>
          </div>
        ))}
        {filtered.length > limit && (
          <button
            className="py-3 font-bold underline"
            onClick={() => setLimit(limit + 20)}
          >
            Voir plus
          </button>
        )}
      </section>
      <section className={panel}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Dépenses</h2>
          <AccountingEditor />
        </div>
        {!expenses.length && (
          <p className="text-sm">
            Aucune dépense enregistrée pour cette période.
          </p>
        )}
        {expenses.map((e) => (
          <div key={e.id} className={row}>
            <div>
              <b>
                {dateLabel(e.spentOn)} · {e.category}
              </b>
              <p>
                {e.description} · {e.method}
              </p>
            </div>
            <strong>
              {e.voided && "Annulée · "}
              {money.format(e.amountMinor / 100)}
            </strong>
            <AccountingEditor expense={e} />
          </div>
        ))}
      </section>
    </div>
  );
}
