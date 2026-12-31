"use client";

import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import { CANCELLATION_DEADLINE_MS } from "@/lib/booking/notice";

type Props = { id: string; startsAt: Date; endsAt: Date };
type Choices = Record<string, string[]>;

export function ClientMove({ id, startsAt, endsAt }: Props) {
  const locale = useLocale();
  const t = useTranslations("moveAppointment");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [choices, setChoices] = useState<Choices>();
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const label = (date: string) =>
    new Date(date + "T12:00:00Z").toLocaleDateString(locale, {
      timeZone: "UTC",
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  const clock = (date: Date) =>
    date.toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Jerusalem",
    });
  const dates = Object.keys(choices ?? {}).sort();
  const times = choices?.[day] ?? [];
  async function load() {
    setOpen(true);
    setChoices(undefined);
    setDay("");
    setTime("");
    setError("");
    if (+startsAt - Date.now() <= CANCELLATION_DEADLINE_MS) {
      setError(t("deadline"));
      return;
    }
    try {
      const res = await fetch(
        "/api/move-appointment?moving=" + encodeURIComponent(id),
        { cache: "no-store" },
      );
      if (!res.ok) {
        setError(t("conflict"));
        return;
      }
      setChoices(await res.json());
    } catch {
      setError(t("error"));
    }
  }
  async function confirm() {
    if (saving || !times.includes(time)) return;
    setSaving(true);
    try {
      const res = await fetch("/api/move-appointment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          originalStart: startsAt.toISOString(),
          date: day,
          time,
        }),
      });
      if (!res.ok) {
        setError(t(res.status === 409 ? "conflict" : "error"));
        return;
      }
      toast.success(t("saved"));
      setOpen(false);
    } catch {
      setError(t("error"));
    } finally {
      setSaving(false);
      router.refresh();
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={load}
        className="mx-auto mb-4 flex min-h-11 w-[90%] items-center justify-center gap-2 sm:mx-5 sm:w-auto rounded-full bg-[#6f574e] px-5 text-sm font-semibold text-white hover:bg-[#49352d]"
      >
        <CalendarClock size={16} />
        {t("open")}
      </button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!saving) setOpen(v);
        }}
      >
        <DialogContent
          dir={locale === "he" ? "rtl" : "ltr"}
          className="max-h-[90dvh] w-[90vw] max-w-none grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-3xl bg-[#faf7f5] p-5 font-sans text-[#49352d]"
        >
          <DialogHeader>
            <DialogTitle className="px-6 text-center">{t("title")}</DialogTitle>
            <DialogDescription className="text-center text-[#6f574e]">
              {startsAt.toLocaleDateString(locale, {
                dateStyle: "long",
                timeZone: "Asia/Jerusalem",
              })}{" "}
              ·{" "}
              <bdi dir="ltr">
                {clock(startsAt)} – {clock(endsAt)}
              </bdi>
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <p role="alert">{error}</p>
          ) : !choices ? (
            <p role="status">{t("loading")}</p>
          ) : !dates.length ? (
            <p>{t("empty")}</p>
          ) : (
            <>
              <p className="text-sm">{t("description")}</p>
              <label className="grid min-w-0 gap-2 font-semibold">
                {t("date")}
                <select
                  className="min-h-12 w-full min-w-0 rounded-xl border border-[#cdbbb2] bg-white px-3 text-base"
                  value={day}
                  disabled={saving}
                  onChange={(e) => {
                    setDay(e.target.value);
                    setTime("");
                  }}
                >
                  <option value="">{t("choose")}</option>
                  {dates.map((d) => (
                    <option key={d} value={d}>
                      {label(d)}
                    </option>
                  ))}
                </select>
              </label>
              {day && (
                <fieldset className="min-w-0">
                  <legend className="mb-2 font-semibold">{t("time")}</legend>
                  <div dir="ltr" className="flex flex-wrap gap-2">
                    {times.map((h) => (
                      <button
                        key={h}
                        type="button"
                        disabled={saving}
                        aria-pressed={time === h}
                        onClick={() => setTime(h)}
                        className="min-h-11 rounded-xl border border-[#cdbbb2] bg-white px-4 tabular-nums aria-pressed:bg-[#6f574e] aria-pressed:text-white"
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              <button
                type="button"
                onClick={confirm}
                disabled={saving || !times.includes(time)}
                className="min-h-12 rounded-full bg-[#49352d] px-3 text-white disabled:opacity-50"
              >
                {saving ? t("loading") : t("confirm")}
                {time && " · " + time}
              </button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
