"use client";

import { useBookingStore } from "@/store/booking-store";
import { fr, he, enUS } from "date-fns/locale";
import { useLocale, useTranslations } from "next-intl";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { addMonths, endOfMonth, startOfMonth, format } from "date-fns";
import {
  calendarStatus,
  canSelectDay,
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
  const selectedDate = dateStore
    ? new Date(dateStore + "T12:00:00")
    : undefined;
  const prestaLength = prestation.length;

  const [retry, setRetry] = useState(0);
  const [day, setDay] = useState<{
    key: string;
    availableHours: string[];
    waitingHours: number[];
    failed?: boolean;
  }>();
  const [waiting, setWaiting] = useState<number | null | undefined>();
  const wait = useTranslations("waitlist");
  const dayKey = dateStore + ":" + prestaLength;
  const current = day?.key === dayKey ? day : undefined;
  const hours = current?.availableHours ?? [];
  const canWait = (date: string) =>
    enabled && prestaLength <= 6 && !pausedDates.includes(date);
  const waitingHours =
    dateStore && canWait(dateStore) ? (current?.waitingHours ?? []) : [];
  const choosingWait =
    waiting !== undefined &&
    (waiting === null
      ? !hours.length && !!waitingHours.length
      : waitingHours.includes(waiting));
  const [calendarMonth, setCalendarMonth] = useState(() =>
    startOfMonth(selectedDate ?? new Date()),
  );
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jerusalem",
  });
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
    if (!dateStore || !prestaLength) return;
    const controller = new AbortController();
    fetch("/api/search-time", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dateStore, prestaLength }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) setDay({ ...data, key: dayKey });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setDay({
            key: dayKey,
            availableHours: [],
            waitingHours: [],
            failed: true,
          });
      });
    return () => controller.abort();
  }, [dateStore, prestaLength, dayKey, retry]);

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
    if (!timeStore || !hours.includes(timeStore) || choosingWait) {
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
    <BookingStep
      title={t("title")}
      step={3}
      hideNext={choosingWait || (!!current && !hours.length)}
      onNext={verifyResa}
    >
      <div className="mx-auto flex w-full max-w-[21rem] flex-col gap-3 rounded-3xl border border-white/25 bg-[#806b61] pb-4 text-white shadow-[0_18px_45px_rgba(90,65,55,0.12)]">
        <Calendar
          locale={calendarLocale}
          dir={locale === "he" ? "rtl" : "ltr"}
          mode="single"
          showOutsideDays={false}
          startMonth={startOfMonth(new Date())}
          endMonth={endOfMonth(addMonths(new Date(), 1))}
          month={calendarMonth}
          onMonthChange={(month) => {
            setCalendarMonth(month);
            setDateStore(null);
            setTimeStore(null);
            setWaiting(undefined);
            setDay(undefined);
          }}
          selected={selectedDate}
          onSelect={(date) => {
            if (!date) return;
            const key = format(date, "yyyy-MM-dd");
            setWaiting(undefined);
            if (key !== dateStore) setDay(undefined);
            else if (current?.failed) setRetry((i) => i + 1);
            setDateStore(key);
            setTimeStore("");
          }}
          disabled={[
            (date) => {
              const key = format(date, "yyyy-MM-dd");
              const status = calendarStatus(
                monthData,
                key,
                today,
                date.getDay() === 6,
              );
              return !canSelectDay(status, canWait(key));
            },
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
        {enabled &&
          monthData &&
          [...monthData.open].some(
            (d) =>
              canWait(d) &&
              !monthData.dates.has(d) &&
              new Date(d).getUTCDay() !== 6,
          ) && (
            <p className="px-4 text-center text-xs font-normal">
              {wait("hint")}
            </p>
          )}
      </div>
      <section
        aria-live="polite"
        className="mx-auto mt-4 max-w-[21rem] rounded-3xl bg-[#faf6f2] p-4 font-sans text-sm font-normal text-[#49352d]"
      >
        {!dateStore ? (
          <p className="text-center">{booking("chooseDate")}</p>
        ) : !current ? (
          <div className="mx-auto size-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : current.failed ? (
          <button
            type="button"
            className="min-h-11 w-full underline"
            onClick={() => {
              setDay(undefined);
              setRetry((i) => i + 1);
            }}
          >
            {wait("error")}
          </button>
        ) : (
          <>
            <h2 className="text-center text-base font-semibold first-letter:uppercase">
              {selectedDate?.toLocaleDateString(locale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </h2>
            {hours.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-2" dir="ltr">
                {hours.map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={timeStore === h}
                    onClick={() => {
                      setWaiting(undefined);
                      setTimeStore(h);
                    }}
                    className="min-h-11 rounded-xl border border-[#806b61]/40 bg-white font-semibold tabular-nums hover:bg-[#eadbd0] aria-pressed:bg-[#49352d] aria-pressed:text-white"
                  >
                    {h}
                  </button>
                ))}
              </div>
            ) : (
              !waitingHours.length && (
                <p className="mt-2 text-center">{t("creneau")}</p>
              )
            )}
            {!!waitingHours.length && (
              <WaitlistSignup
                key={dayKey}
                date={dateStore}
                count={prestaLength}
                contact={contact}
                minutes={waitingHours}
                flexible={!hours.length && waitingHours.length > 1}
                value={choosingWait ? waiting : undefined}
                onSelect={(minute) => {
                  setTimeStore(null);
                  setWaiting(minute);
                }}
              />
            )}
          </>
        )}
      </section>
    </BookingStep>
  );
}
