"use client";
import { useState, useTransition } from "react";
import { toggleWaitlist, toggleWaitlistDate } from "./waitlist-actions";

export function WaitlistToggle({
  enabled,
  date,
  globalEnabled = true,
  onChange,
}: {
  enabled: boolean;
  date?: string;
  globalEnabled?: boolean;
  onChange?: (settings: { enabled: boolean; pausedDates: string[] }) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <section className="rounded-2xl border border-[#e4d6cd] bg-[#faf7f5] px-4 py-2 text-[#49352d]">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm">
          <strong>
            {date
              ? "Liste d’attente du " + date.split("-").reverse().join("/")
              : "Inscriptions et alertes"}
          </strong>
          <p className="text-xs text-[#72594e]">
            {!globalEnabled
              ? "Pause générale · choix appliqué à la reprise"
              : enabled
                ? date
                  ? "Autorisées ce jour"
                  : "Autorisées sauf les jours suspendus"
                : "En pause · demandes conservées"}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-label={
            date ? "Liste d’attente du " + date : "Activer la liste d’attente"
          }
          aria-checked={enabled}
          disabled={pending}
          className="flex min-h-11 items-center px-1 disabled:opacity-50"
          onClick={() =>
            start(async () => {
              setError(false);
              try {
                if (date) {
                  const settings = await toggleWaitlistDate(date, !enabled);
                  onChange?.(settings);
                } else await toggleWaitlist(!enabled);
              } catch {
                setError(true);
              }
            })
          }
        >
          <span
            className="flex h-7 w-12 items-center rounded-full bg-[#b7a9a2] p-1 data-[on=true]:justify-end data-[on=true]:bg-[#6f574e]"
            data-on={enabled}
          >
            <span className="size-5 rounded-full bg-white" />
          </span>
        </button>
      </div>
      {error && (
        <p role="alert">Modification non confirmée. Actualise la page.</p>
      )}
    </section>
  );
}
