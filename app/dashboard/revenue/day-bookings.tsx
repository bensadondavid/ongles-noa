"use client";

import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";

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
