"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { prepareNotice, removeRequest } from "./waitlist-actions";

export function WaitlistControls({
  id,
  version,
  send,
  retry,
}: {
  id: string;
  version: string;
  send: boolean;
  retry: boolean;
}) {
  const [busy, start] = useTransition();
  const [preview, setPreview] = useState<string>();
  const [message, setMessage] = useState("");
  const [remove, setRemove] = useState(false);
  const router = useRouter();
  function run() {
    start(async () => {
      try {
        if (remove) {
          setMessage(await removeRequest(id, version));
          setRemove(false);
          return;
        }
        const result = await prepareNotice(id, version, preview);
        setPreview(result.preview);
        setMessage(result.message);
      } catch {
        setPreview(undefined);
        setMessage("Action non confirmée. Vérifie la liste.");
        router.refresh();
      }
    });
  }
  return (
    <div className="mt-3">
      {message && (
        <p role="status" className="mb-2 text-sm">
          {message}
        </p>
      )}
      {preview && (
        <p dir="auto" className="mb-3 rounded-xl bg-white p-3">
          {preview}
        </p>
      )}
      {remove && (
        <p className="mb-2">Retirer cette demande et arrêter ses alertes ?</p>
      )}
      <div className="flex flex-wrap gap-2">
        {(send || remove) && (
          <button
            disabled={busy}
            className="min-h-11 rounded-xl bg-[#6f574e] px-4 text-sm font-semibold text-white disabled:opacity-60"
            onClick={run}
          >
            {busy
              ? "Vérification…"
              : remove
                ? "Confirmer le retrait"
                : preview
                  ? "Envoyer sur WhatsApp"
                  : retry
                    ? "Préparer la relance"
                    : "Vérifier les disponibilités"}
          </button>
        )}
        <button
          disabled={busy}
          className="min-h-11 px-3 text-sm text-[#873e49] underline"
          onClick={() => {
            setMessage("");
            if (preview || remove) {
              setPreview(undefined);
              setRemove(false);
            } else setRemove(true);
          }}
        >
          {preview || remove ? "Annuler" : "Retirer de la liste"}
        </button>
      </div>
    </div>
  );
}
