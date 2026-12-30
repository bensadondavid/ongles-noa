"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  joinWaitlist,
  myRequests,
  withdrawRequest,
} from "@/app/[locale]/(site)/reservation/waitlist";

export function WaitlistSignup({
  enabled,
  dates,
  count,
  phone,
}: {
  enabled: boolean;
  dates: string[];
  count: number;
  phone: string;
}) {
  const t = useTranslations("waitlist");
  const locale = useLocale();
  const [requests, setRequests] =
    useState<Awaited<ReturnType<typeof myRequests>>>();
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
  return (
    <details
      className="mx-3 rounded-xl bg-white/10 p-3 text-sm"
      onToggle={(e) => {
        if (e.currentTarget.open && !requests && !busy) update();
      }}
    >
      <summary className="cursor-pointer font-semibold">{t("title")}</summary>
      {requests?.map((r) => (
        <div
          key={r.id}
          className="mt-2 flex items-center justify-between gap-2"
        >
          {label(r.date)}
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
      {!enabled && <p className="mt-2">{t("paused")}</p>}
      {enabled &&
        requests &&
        (choices.length ? (
          phone ? (
            <div className="mt-3 grid gap-3">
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
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0"
                  disabled={busy}
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                {t("agree", { phone })}
              </label>
              <button
                type="button"
                className="min-h-11 rounded-xl bg-white font-semibold text-[#49352d] disabled:opacity-60"
                disabled={!consent || !choices.includes(date) || busy}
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
            <p>{t("phone")}</p>
          )
        ) : (
          <p className="mt-2">{t("empty")}</p>
        ))}
      <p role="status">{busy ? "…" : result}</p>
    </details>
  );
}
