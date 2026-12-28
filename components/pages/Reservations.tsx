"use client";

import { useBookingStore } from "@/store/booking-store";
import { fr, he, enUS } from "date-fns/locale";
import { useLocale, useTranslations } from "next-intl";
import { Calendar } from "@/components/ui/calendar";
import { addMonths, endOfMonth, startOfMonth, format } from "date-fns";
import BookingStep from "./BookingStep";
import { toast } from "sonner";
import { useEffect, useState } from "react";

export default function Reservations() {
  const locale = useLocale();
  const booking = useTranslations("booking");
  const t = useTranslations("reservation");
  const dateStore = useBookingStore((state) => state.date);
  const timeStore = useBookingStore((state) => state.time);
  const setDateStore = useBookingStore((state) => state.setDate);
  const setTimeStore = useBookingStore((state) => state.setTime);
  const prestation = useBookingStore((state) => state.prestations);
  const selectedDate = dateStore ? new Date(dateStore) : undefined;
  const prestaLength = prestation.length;

  const [hours, setHours] = useState<string[]>([]);
  const [isLoadingHours, setIsLoadingHours] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() =>
    startOfMonth(new Date()),
  );
  const [availability, setAvailability] = useState<{
    key: string;
    dates: Set<string>;
  } | null>(null);
  const availabilityKey = `${format(calendarMonth, "yyyy-MM")}:${prestaLength}`;
  const availableDates =
    availability?.key === availabilityKey ? availability.dates : null;

  useEffect(() => {
    const controller = new AbortController();

    const getAvailableDates = async () => {
      try {
        const month = availabilityKey.split(":")[0];
        const response = await fetch(
          `/api/available-dates?month=${month}&prestaLength=${prestaLength}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok)
          throw new Error("Impossible de charger les disponibilités");
        const data: { availableDates: string[] } = await response.json();
        setAvailability({
          key: availabilityKey,
          dates: new Set(data.availableDates),
        });
      } catch {
        if (!controller.signal.aborted) {
          toast.error("Impossible de charger les disponibilités");
        }
      }
    };

    if (prestaLength > 0) getAvailableDates();
    return () => controller.abort();
  }, [availabilityKey, prestaLength]);

  useEffect(() => {
    if (!dateStore) return;

    const getAvailableHours = async () => {
      setIsLoadingHours(true);
      try {
        const response = await fetch("/api/search-time", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ dateStore, prestaLength }),
        });
        if (!response.ok) {
          toast.error("error");
          return;
        }
        const data = await response.json();
        setHours(data.availableHours);
      } finally {
        setIsLoadingHours(false);
      }
    };
    getAvailableHours();
  }, [dateStore, prestaLength]);

  const verifyResa = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!dateStore) {
      e.preventDefault();
      return toast.error(t("date"), {
        style: {
          background: "#fff",
          color: "#000",
          border: "2px solid #C9A96E",
        },
      });
    }
    if (!timeStore) {
      e.preventDefault();
      return toast.error(t("time"), {
        style: {
          background: "#fff",
          color: "#000",
          border: "2px solid #C9A96E",
        },
      });
    }
  };

  return (
    <BookingStep title={t("title")} step={3} onNext={verifyResa}>
      <Calendar
        locale={locale === "fr" ? fr : locale === "he" ? he : enUS}
        dir={locale === "he" ? "rtl" : "ltr"}
        mode="single"
        showOutsideDays={false}
        startMonth={startOfMonth(new Date())}
        endMonth={endOfMonth(addMonths(new Date(), 1))}
        month={calendarMonth}
        onMonthChange={setCalendarMonth}
        selected={selectedDate}
        onSelect={(date) => {
          if (!date) return;
          setDateStore(format(date, "yyyy-MM-dd"));
          setTimeStore("");
        }}
        disabled={[
          { before: new Date(), after: endOfMonth(addMonths(new Date(), 1)) },
          { dayOfWeek: [6] },
          (date) =>
            availableDates !== null &&
            !availableDates.has(format(date, "yyyy-MM-dd")),
        ]}
        classNames={{ today: "font-bold", disabled: "opacity-40" }}
        className="mx-auto rounded-3xl bg-[#806b61] p-3 shadow-lg [--cell-size:min(2.75rem,calc((100vw-3.25rem)/7))] [&_table]:bg-transparent [&_button[data-day]:enabled]:bg-[#faf6f2] [&_button[data-day]:enabled]:text-[#49352d] [&_button[data-day]]:border-2 [&_button[data-day]]:border-[#806b61] [&_button[data-selected-single=true]]:bg-[#49352d]! [&_button[data-selected-single=true]]:text-white!"
      />
      <div
        aria-live="polite"
        className="mx-auto mt-4 max-w-[21rem] rounded-2xl bg-[#faf6f2] p-3 text-center text-sm"
      >
        {!dateStore ? (
          <p>{booking("chooseDate")}</p>
        ) : isLoadingHours ? (
          <div className="mx-auto size-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : hours.length === 0 ? (
          <p>{t("creneau")}</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {hours.map((h) => (
              <button
                type="button"
                key={h}
                aria-pressed={timeStore === h}
                onClick={() => setTimeStore(h)}
                className="min-h-11 cursor-pointer rounded-xl border border-[#806b61]/40 tabular-nums hover:bg-[#eadbd0] aria-pressed:bg-[#49352d] aria-pressed:text-white"
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </div>
    </BookingStep>
  );
}
