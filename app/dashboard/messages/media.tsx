"use client";

import { useState } from "react";
import { Download, FileText, X } from "lucide-react";
import { retryMedia, type ChatMessage } from "./actions";

export function Attachment({
  message,
  refresh,
}: {
  message: ChatMessage;
  refresh: () => void;
}) {
  const [error, setError] = useState(false);
  const { id, type, mediaStatus, mediaFilename, mediaMimeType } = message;
  const src = "/api/dashboard/whatsapp/" + encodeURIComponent(id);
  if (!["image", "audio", "video", "document"].includes(type)) return null;
  if (mediaStatus === "pending")
    return <p role="status">Récupération en cours…</p>;
  if (mediaStatus === "failed")
    return (
      <form
        action={async () => {
          await retryMedia(id);
          refresh();
        }}
      >
        Échec du transfert. <button className="underline">Réessayer</button>
      </form>
    );
  if (mediaStatus !== "ready")
    return (
      <p className="text-xs text-white/65">
        {mediaStatus === "unsupported"
          ? "Format ou taille non pris en charge"
          : "Fichier indisponible · aucun média enregistré"}
      </p>
    );
  const ext = mediaMimeType?.split("/")[1] ?? "bin";
  return (
    <div className="space-y-2">
      {type === "image" && (
        <>
          <button
            type="button"
            className="block"
            onClick={(e) =>
              e.currentTarget.parentElement
                ?.querySelector("dialog")
                ?.showModal()
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- Private media requires the admin session cookie. */}
            <img
              src={src}
              loading="lazy"
              alt="Agrandir la photo reçue"
              className="max-h-64 rounded-xl object-contain"
              onError={() => setError(true)}
            />
          </button>
          <dialog
            className="m-auto bg-transparent backdrop:bg-black/90"
            onClick={(e) => e.currentTarget.close()}
          >
            <button
              aria-label="Fermer"
              className="fixed right-4 top-4 rounded-full bg-black/60 p-3 text-white"
            >
              <X />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element -- Authenticated image request. */}
            <img
              src={src}
              loading="lazy"
              alt="Photo reçue"
              className="max-h-[88dvh] max-w-[92vw] object-contain"
            />
          </dialog>
        </>
      )}
      {type === "audio" && (
        <audio
          aria-label="Message audio"
          controls
          preload="none"
          className="w-72 max-w-full"
          src={src}
          onError={() => setError(true)}
        />
      )}
      {type === "video" && (
        <video
          playsInline
          controls
          preload="none"
          className="max-h-80 max-w-full rounded-xl"
          src={src}
          onError={() => setError(true)}
        />
      )}
      {type === "document" && (
        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          className="flex gap-2 break-all underline"
        >
          <FileText className="shrink-0" />
          {mediaFilename || "Ouvrir le PDF"}
        </a>
      )}
      {error && (
        <p className="text-xs text-amber-200">
          Lecture impossible dans ce navigateur.
        </p>
      )}
      <a
        href={src + "?download"}
        download={mediaFilename || "whatsapp." + ext}
        className="flex items-center gap-1 text-xs text-emerald-200"
      >
        <Download size={14} />
        Télécharger
      </a>
    </div>
  );
}
