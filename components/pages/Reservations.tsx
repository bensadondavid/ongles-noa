"use client";

import { useBookingStore } from "@/store/booking-store";
import { fr, he, enUS } from "date-fns/locale";
import { useLocale, useTranslations } from "next-intl";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { addMonths, endOfMonth, startOfMonth, format } from "date-fns";
import {
  calendarStatus,
  type MonthAvailability,
} from "@/lib/booking/calendar-status";
import { WaitlistSignup } from "./WaitlistSignup";
import BookingStep from "./BookingStep";
import { toast } from "sonner";
import { useEffect, useState } from "react";

export default function Reservations({
  contact,
  pausedDates,
  enabled,
}: {
  pausedDates: string[];
  contact: { name: string; email: string; phone: string };
  enabled: boolean;
}) {
  const locale = useLocale();
  const calendarLocale = locale === "fr" ? fr : locale === "he" ? he : enUS;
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
  const today = format(new Date(), "yyyy-MM-dd");
  const [availability, setAvailability] = useState<
    (MonthAvailability & { key: string }) | null
  >(null);
  const availabilityKey = `${format(calendarMonth, "yyyy-MM")}:${prestaLength}`;
  const monthData = availability?.key === availabilityKey ? availability : null;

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
        const data: { availableDates: string[]; openDates: string[] } =
          await response.json();
        setAvailability({
          key: availabilityKey,
          dates: new Set(data.availableDates),
          open: new Set(data.openDates),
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
      <div className="mx-auto flex w-full max-w-[21rem] flex-col gap-3 rounded-3xl border border-white/25 bg-[#806b61] pb-4 text-white shadow-[0_18px_45px_rgba(90,65,55,0.12)]">
        <Calendar
          locale={calendarLocale}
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
              monthData !== null &&
              !monthData.dates.has(format(date, "yyyy-MM-dd")),
          ]}
          classNames={{
            month_grid: "w-full table-fixed",
            month: "flex w-full flex-col gap-3",
            weekday: "flex-1 text-sm font-bold capitalize text-white",
            week: "mt-1 flex w-full",
            today: "rounded-xl underline underline-offset-4",
            caption_label: "font-primary text-xl font-bold capitalize",
            disabled: "text-white",
          }}
          components={{
            DayButton: (props) => {
              const date = props.day.date;
              const key = format(date, "yyyy-MM-dd");
              const status = props.modifiers.outside
                ? null
                : calendarStatus(monthData, key, today, date.getDay() === 6);
              const tone =
                status === "available"
                  ? "bg-[#dcebe1] text-[#295341]"
                  : status === "full"
                    ? "bg-[#f4d8d4] text-[#873e49] disabled:opacity-100"
                    : status === "closed"
                      ? "disabled:opacity-90"
                      : "";
              return (
                <CalendarDayButton
                  {...props}
                  locale={calendarLocale}
                  aria-label={
                    status
                      ? `${props["aria-label"]}, ${booking(status)}`
                      : props["aria-label"]
                  }
                  className={`min-w-0 rounded-xl border-2 border-[#806b61] text-sm font-bold hover:bg-[#e4cfc2] hover:text-[#493932] data-[selected-single=true]:bg-[#49352d] data-[selected-single=true]:text-white ${tone}`}
                />
              );
            },
          }}
          className="w-full rounded-3xl bg-transparent p-3 pb-0 text-white [&_table]:bg-transparent [--cell-size:min(2.5rem,calc((100vw-3.25rem)/7))]"
        />
        <div className="mx-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-white/25 pt-3 text-xs sm:gap-x-3">
          <span className="rounded-md bg-[#dcebe1] px-2 py-1 text-[#295341]">
            {booking("available")}
          </span>
          <span className="rounded-md bg-[#f4d8d4] px-2 py-1 text-[#873e49]">
            {booking("full")}
          </span>
          <span>{booking("closed")}</span>
        </div>
        <WaitlistSignup
          enabled={enabled}
          key={availabilityKey}
          contact={contact}
          count={prestaLength}
          dates={
            monthData
              ? [...monthData.open]
                  .filter(
                    (day) =>
                      !pausedDates.includes(day) &&
                      calendarStatus(
                        monthData,
                        day,
                        today,
                        new Date(day).getUTCDay() === 6,
                      ) === "full",
                  )
                  .sort()
              : []
          }
        />
      </div>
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
