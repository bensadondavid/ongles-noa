"use client";
import { BellRing, CalendarDays } from "lucide-react";
import { normalizeWaitlistPhone } from "@/lib/phone";
import { Link } from "@/i18n/navigation";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  joinWaitlist,
  myRequests,
  withdrawRequest,
} from "@/app/[locale]/(site)/reservation/waitlist";

import { clockLabel } from "@/lib/booking/waitlist-display";

export function WaitlistSignup({
  date,
  count,
  contact,
  minutes,
  flexible,
  value,
  onSelect,
}: {
  date: string;
  count: number;
  contact: { name: string; email: string; phone: string };
  minutes: number[];
  flexible: boolean;
  value: number | null | undefined;
  onSelect: (minute: number | null | undefined) => void;
}) {
  const t = useTranslations("waitlist");
  const [phone, setPhone] = useState(contact.phone);
  const [busy, start] = useTransition();
  const [result, setResult] = useState("");
  const [consent, setConsent] = useState(false);
  let destination = "";
  try {
    destination = "+" + normalizeWaitlistPhone(phone);
  } catch {
    /* Incomplete input. */
  }
  const saved = result === "joined" || result === "duplicate";
  function choice(minute: number | null) {
    return (
      <button
        key={minute ?? "any"}
        type="button"
        aria-pressed={minute === value}
        disabled={busy}
        onClick={() => {
          setConsent(false);
          setResult("");
          onSelect(value === minute ? undefined : minute);
        }}
        className={`min-h-11 rounded-xl border border-[#cdbbb2] bg-white font-semibold tabular-nums text-[#6f574e] aria-pressed:border-[#6f574e] aria-pressed:bg-[#6f574e] aria-pressed:text-white ${minute === null ? "col-span-full" : ""}`}
      >
        {minute === null ? t("any") : clockLabel(minute)}
      </button>
    );
  }
  return (
    <div className="mt-4 border-t border-[#d9c8bd] pt-4">
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <BellRing size={18} aria-hidden />
        {t("title")}
      </h3>
      {saved ? (
        <div
          className="mt-3 rounded-xl bg-[#e6ece3] p-3 text-[#295341]"
          role="status"
        >
          {t(result)}{" "}
          <Link href="/waitlist" className="block py-2 font-semibold underline">
            {t("manage")}
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-1 mb-3 text-sm text-[#6f574e]">{t("pick")}</p>
          <div className="grid grid-cols-3 gap-2" dir="ltr">
            {minutes.map(choice)}
            {flexible && choice(null)}
          </div>
          {value !== undefined && (
            <div className="mt-4 grid min-w-0 grid-cols-1 gap-3">
              <div className="flex min-w-0 flex-col border-t border-[#d9c8bd] pt-3">
                <strong dir="auto" className="truncate">
                  {contact.name}
                </strong>
                <span dir="ltr" className="truncate text-xs text-[#6f574e]">
                  {contact.email}
                </span>
              </div>
              <label className="grid min-w-0 gap-1 font-semibold">
                {t("number")}
                <input
                  type="tel"
                  autoComplete="tel"
                  maxLength={40}
                  dir="ltr"
                  placeholder="050-123-4567 / +33…"
                  value={phone}
                  disabled={busy}
                  className="min-h-12 min-w-0 w-full rounded-xl border border-[#cdbbb2] bg-white px-3 text-base font-normal"
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setConsent(false);
                    setResult("");
                  }}
                />
              </label>
              {phone && !destination && (
                <p className="text-[#873e49]">{t("phone")}</p>
              )}
              <label className="flex items-start gap-2 text-[13px] leading-5">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-[#6f574e]"
                  disabled={busy || !destination}
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                {t("agree", {
                  phone: destination ? "\u2066" + destination + "\u2069" : "…",
                })}
              </label>
              {result && <p role="status">{t(result)}</p>}
              <button
                type="button"
                disabled={busy || !destination || !consent}
                className="min-h-12 rounded-full bg-[#49352d] px-2 font-semibold text-white disabled:opacity-60"
                onClick={() =>
                  start(async () => {
                    try {
                      setResult(
                        await joinWaitlist(date, count, consent, phone, value),
                      );
                      setConsent(false);
                    } catch {
                      setResult("error");
                    }
                  })
                }
              >
                {busy
                  ? "…"
                  : t("join") +
                    (value === null ? "" : " · " + clockLabel(value))}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function MyWaitlist({
  initialRequests,
  enabled,
}: {
  initialRequests: Awaited<ReturnType<typeof myRequests>>;
  enabled: boolean;
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [busy, start] = useTransition();
  const [error, setError] = useState(false);
  const locale = useLocale();
  const t = useTranslations("waitlist");
  return (
    <main className="mx-auto w-full max-w-lg px-4 pt-16 pb-10 font-sans text-[#49352d]">
      <section className="rounded-3xl bg-[#faf7f5] p-5 sm:p-7">
        <h1 className="font-primary text-2xl font-bold">{t("title")}</h1>
        {!enabled && <p className="mt-3">{t("paused")}</p>}
        {!requests.length && <p className="py-6 text-[#6f574e]">{t("none")}</p>}
        {requests.map((r) => (
          <article
            key={r.id}
            className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-[#e3d7cf] bg-white p-3"
          >
            <CalendarDays size={20} aria-hidden />
            <div className="flex-1">
              <strong className="block capitalize">
                {new Date(r.date).toLocaleDateString(locale, {
                  weekday: "short",
                  day: "numeric",
                  month: "long",
                  timeZone: "UTC",
                })}
              </strong>
              <p className="font-semibold">
                {r.minute === null ? t("any") : clockLabel(r.minute)}
              </p>
              <bdi className="text-sm text-[#6f574e]" dir="ltr">
                +{r.phone}
              </bdi>
            </div>
            <button
              className="min-h-11 rounded-full bg-[#f8ebe7] px-3 text-sm text-[#873e49]"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("confirm")))
                  start(async () => {
                    setError(false);
                    try {
                      await withdrawRequest(r.id);
                      setRequests(await myRequests());
                    } catch {
                      setError(true);
                    }
                  });
              }}
            >
              {t("leave")}
            </button>
          </article>
        ))}
        {error && <p role="alert">{t("error")}</p>}
        {enabled && (
          <>
            <p className="my-4 border-t border-[#dfd3cc] pt-4 text-sm leading-6">
              {t("instructions")}
            </p>
            <Link
              href="/prestations"
              className="block rounded-full bg-[#6f574e] p-3 text-center font-semibold text-white"
            >
              {t("services")}
            </Link>
          </>
        )}
      </section>
    </main>
  );
}
