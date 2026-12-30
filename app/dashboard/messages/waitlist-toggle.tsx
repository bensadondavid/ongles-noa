"use client";
import { useState, useTransition } from "react";
import { toggleWaitlist } from "./waitlist-actions";

export function WaitlistToggle({ enabled }: { enabled: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <section className="my-4 rounded-xl bg-[#f1e7e2] p-4">
      <div className="flex items-center justify-between gap-3">
        <strong>Liste d’attente {enabled ? "activée" : "en pause"}</strong>
        <button
          type="button"
          role="switch"
          aria-label="Activer la liste d’attente"
          aria-checked={enabled}
          disabled={pending}
          className="flex min-h-11 items-center px-1 disabled:opacity-50"
          onClick={() =>
            start(async () => {
              setError(false);
              try {
                await toggleWaitlist(!enabled);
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
      <p className="text-sm">
        {enabled
          ? "Les clientes peuvent s’inscrire pour les journées complètes."
          : "Inscriptions et alertes suspendues. Les demandes sont conservées et les clientes peuvent se retirer."}
      </p>
      {error && (
        <p role="alert">Modification non confirmée. Actualise la page.</p>
      )}
    </section>
  );
}
