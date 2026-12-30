"use client";
import { BellRing, ChevronDown } from "lucide-react";
import { normalizeWaitlistPhone } from "@/lib/phone";
import { Link } from "@/i18n/navigation";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  joinWaitlist,
  myRequests,
  withdrawRequest,
} from "@/app/[locale]/(site)/reservation/waitlist";

export function WaitlistSignup({
  enabled,
  dates = [],
  count = 0,
  contact,
  initialRequests,
}: {
  enabled: boolean;
} & (
  | {
      dates: string[];
      count: number;
      contact: { name: string; email: string; phone: string };
      initialRequests?: never;
    }
  | {
      initialRequests: Awaited<ReturnType<typeof myRequests>>;
      dates?: never;
      count?: never;
      contact?: never;
    }
)) {
  const t = useTranslations("waitlist");
  const locale = useLocale();
  const [requests, setRequests] =
    useState<typeof initialRequests>(initialRequests);
  const [phone, setPhone] = useState(contact?.phone ?? "");
  let destination = "";
  try {
    destination = "+" + normalizeWaitlistPhone(phone);
  } catch {
    /* Incomplete input. */
  }
  const [date, setDate] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, start] = useTransition();
  const [result, setResult] = useState("");
  const label = (key: string) =>
    new Date(key).toLocaleDateString(locale, {
      dateStyle: "long",
      timeZone: "UTC",
    });
  function update(action?: () => Promise<void>) {
    start(async () => {
      try {
        setResult("");
        if (action) await action();
        setRequests(await myRequests());
      } catch {
        setResult(t("error"));
      }
    });
  }
  const choices = dates.filter((key) => !requests?.some((r) => r.date === key));
  const content = (
    <>
      {requests?.map((r) => (
        <div
          key={r.id}
          className="mt-2 flex items-center justify-between gap-2"
        >
          <div>
            <strong>{label(r.date)}</strong>
            <p dir="ltr" className="text-start text-sm">
              +{r.phone}
            </p>
          </div>
          <button
            type="button"
            className="min-h-11 underline"
            disabled={busy}
            onClick={() => {
              if (window.confirm(t("confirm")))
                update(() => withdrawRequest(r.id));
            }}
          >
            {t("leave")}
          </button>
        </div>
      ))}
      {initialRequests && !enabled && <p className="mt-2">{t("paused")}</p>}
      {!initialRequests &&
        enabled &&
        requests &&
        (choices.length ? (
          <div className="mt-3 grid grid-cols-1 gap-3">
            <div className="border-t border-[#cdbbb2] pt-3">
              <strong className="block break-words" dir="auto">
                {contact?.name}
              </strong>
              <span className="block break-all text-[#6f574e]" dir="ltr">
                {contact?.email}
              </span>
            </div>
            <select
              className="h-11 w-full rounded-xl bg-white px-2 text-[#49352d]"
              aria-label={t("choose")}
              value={choices.includes(date) ? date : ""}
              disabled={busy}
              onChange={(e) => {
                setDate(e.target.value);
                setConsent(false);
                setResult("");
              }}
            >
              <option value="">{t("choose")}</option>
              {choices.map((key) => (
                <option key={key} value={key}>
                  {label(key)}
                </option>
              ))}
            </select>
            <label className="grid gap-1 font-semibold">
              {t("number")}
              <input
                type="tel"
                autoComplete="tel"
                maxLength={40}
                dir="ltr"
                placeholder="050-123-4567 / +33…"
                value={phone}
                disabled={busy}
                className="min-h-12 w-full rounded-xl border border-[#cdbbb2] bg-white px-3 text-base font-normal"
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
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0"
                disabled={busy || !destination}
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {t("agree", {
                phone: destination ? "\u2066" + destination + "\u2069" : "…",
              })}
            </label>
            <button
              type="button"
              className="min-h-12 rounded-xl bg-[#6f574e] font-semibold text-white disabled:opacity-60"
              disabled={
                !destination || !consent || !choices.includes(date) || busy
              }
              onClick={() =>
                update(async () => {
                  const status = await joinWaitlist(
                    date,
                    count,
                    consent,
                    phone,
                  );
                  setResult(t(status));
                  setConsent(false);
                })
              }
            >
              {t("join")}
            </button>
          </div>
        ) : (
          <p className="mt-2">{t("empty")}</p>
        ))}
      <p role="status" className="mt-2 font-semibold">
        {busy ? "…" : result}
      </p>
    </>
  );
  if (initialRequests)
    return (
      <main className="mx-auto w-full max-w-lg px-4 pt-20">
        <section className="rounded-3xl border border-[#cdbbb2] bg-[#faf7f5] p-5 font-sans text-[#49352d]">
          <h1 className="font-primary text-2xl font-bold">{t("title")}</h1>
          {!requests?.length && <p className="mt-4">{t("none")}</p>}
          {content}
          {enabled && (
            <>
              <p className="my-4 text-sm">{t("instructions")}</p>
              <Link
                href="/prestations"
                className="block rounded-xl bg-[#6f574e] p-3 text-center font-semibold text-white"
              >
                {t("services")}
              </Link>
            </>
          )}
        </section>
      </main>
    );
  return (
    <details
      className="group mx-2 my-3 rounded-2xl border border-[#e4cfc2] bg-[#faf6f2] px-4 text-start font-sans text-sm text-[#49352d] open:pb-3"
      onToggle={(e) => {
        if (e.currentTarget.open && !requests && !busy) update();
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 py-4 [&::-webkit-details-marker]:hidden">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#6f574e] text-white">
          <BellRing size={19} />
        </span>
        <span className="flex-1">
          <strong className="block text-base">{t("title")}</strong>
          <span className="text-xs">{t(enabled ? "hint" : "paused")}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      {content}
    </details>
  );
}
