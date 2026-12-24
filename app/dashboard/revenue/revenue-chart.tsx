"use client";

import { useState } from "react";
import { money } from "@/lib/booking/revenue";

type Period = {
  label: string;
  title: string;
  completed: number;
  planned: number;
  received: number;
};

export function RevenueChart({
  periods,
  annual,
}: {
  periods: Period[];
  annual: boolean;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [cash, setCash] = useState(false);
  const series = cash
    ? periods.map((p) => ({ ...p, completed: p.received, planned: 0 }))
    : periods;
  const active = selected === null ? null : series[selected];
  const maxPeriod = Math.max(
    1,
    ...series.map((period) => period.completed + period.planned),
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Évolution des recettes</h2>
        <select
          aria-label="Montants du graphique"
          className="min-h-11 max-w-full rounded-lg border border-[#cdbcb0] bg-[#ede4dc] px-2 text-sm"
          value={cash ? "cash" : "bookings"}
          onChange={(e) => setCash(e.target.value === "cash")}
        >
          <option value="bookings">Rendez-vous confirmés</option>
          <option value="cash">Encaissements</option>
        </select>
      </div>
      <p className="mt-2 text-sm">
        {cash ? (
          "Par date d’encaissement"
        ) : (
          <>
            <span className="mr-2 inline-block size-3 rounded-sm bg-[#63473f]" />
            Passés
            <span className="mx-2 inline-block size-3 rounded-sm bg-[#bd7765]" />
            À venir · par date de rendez-vous
          </>
        )}
      </p>
      <div className="mt-5 overflow-x-auto p-1 pb-2">
        <div className="flex min-w-max items-end gap-2 border-b border-[#B9A99D] pb-2">
          {series.map((period, index) => {
            const total = period.completed + period.planned;
            const description = cash
              ? `${period.title} · ${money.format(total)} encaissés`
              : `${period.title} : ${money.format(period.completed)} passés, ${money.format(period.planned)} à venir`;
            return (
              <button
                type="button"
                key={index}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                aria-label={description}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-sm aria-pressed:bg-[#E9E0D9] aria-pressed:ring-2 aria-pressed:ring-[#63473F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#63473F] ${annual ? "w-14 sm:w-16" : "w-9"}`}
                title={description}
              >
                <div className="flex h-36 w-full flex-col justify-end overflow-hidden rounded-t-sm bg-[#E9E0D9]">
                  {total > 0 && (
                    <div
                      className="flex min-h-1 w-full flex-col justify-end"
                      style={{
                        height: `${Math.max(4, (total / maxPeriod) * 100)}%`,
                      }}
                    >
                      {period.planned > 0 && (
                        <div
                          className="bg-[#BD7765]"
                          style={{
                            height: `${(period.planned / total) * 100}%`,
                          }}
                        />
                      )}
                      {period.completed > 0 && (
                        <div
                          className="bg-[#63473F]"
                          style={{
                            height: `${(period.completed / total) * 100}%`,
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
                <span className="text-xs font-bold text-[#493A34]">
                  {period.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p aria-live="polite" className="mt-3 text-sm text-[#584A44]">
        {active ? (
          <strong>
            {active.title} · {cash ? "Encaissé" : "CA estimé"}{" "}
            {money.format(active.completed + active.planned)}
          </strong>
        ) : (
          "Sélectionne une barre pour voir le montant."
        )}
      </p>
    </>
  );
}
