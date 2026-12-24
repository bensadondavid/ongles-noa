"use client";

import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown } from "lucide-react";
import {
  AccountingEditor,
  type BookingEntry,
  type Catalog,
} from "@/components/pages/AccountingEditor";
import { money } from "@/lib/booking/revenue";

export function DayBookings({
  entries,
  catalog,
}: {
  entries: BookingEntry[];
  catalog: Catalog;
}) {
  return (
    <div className="divide-y divide-[#ddd0c7]">
      {entries.length === 0 && (
        <p className="px-4 py-8 text-center text-sm">
          Aucun rendez-vous confirmé ce jour.
        </p>
      )}
      {entries.map((entry) => (
        <details key={entry.id} className="group/day">
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm hover:bg-[#efe5dd] sm:px-6 sm:text-base [&::-webkit-details-marker]:hidden">
            <time className="font-medium tabular-nums text-[#765849]">
              {entry.startTime}
            </time>
            <span className="min-w-0 flex-1 font-semibold wrap-anywhere">
              {entry.customerName}
            </span>
            <strong className="tabular-nums">
              {entry.missing
                ? "À préciser"
                : money.format(entry.amountMinor / 100)}
            </strong>
            <ChevronDown className="size-4 shrink-0 transition-transform group-open/day:rotate-180" />
          </summary>
          <div className="bg-[#f1e8e1] px-4 py-5 sm:px-6">
            <AccountingEditor
              key={entry.accounting?.version ?? 0}
              inline
              booking={entry}
              catalog={catalog}
            />
          </div>
        </details>
      ))}
    </div>
  );
}

export function DayPicker({ date, label }: { date: string; label: string }) {
  const router = useRouter();
  return (
    <label className="relative flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-1 text-center text-sm font-semibold focus-within:ring-2 sm:text-base">
      <CalendarDays className="size-4 shrink-0" />
      <span className="first-letter:uppercase">{label}</span>
      <input
        type="date"
        aria-label="Choisir le jour"
        defaultValue={date}
        className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
        onChange={(event) => {
          if (event.target.value)
            router.push("/dashboard/revenue?day=" + event.target.value);
        }}
      />
    </label>
  );
}
