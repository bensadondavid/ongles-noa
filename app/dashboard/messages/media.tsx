"use client";

import { remainingLabel } from "@/lib/whatsapp/inbox-display";
import { useRef, useState } from "react";
import { Download, FileText, X, Pause, Play } from "lucide-react";
import { retryMedia, type ChatMessage } from "./actions";

export function Attachment({
  message,
  now,
  refresh,
}: {
  message: ChatMessage;
  now: Date;
  refresh: () => void;
}) {
  const [error, setError] = useState(false);
  const { id, type, mediaStatus, mediaFilename, mediaMimeType } = message;
  const src =
    "/api/dashboard/whatsapp/" +
    encodeURIComponent(id) +
    (message.incoming ? "" : "?sent");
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
  if (mediaStatus === "expired")
    return (
      <p className="text-xs text-[#6f574e]">Fichier supprimé automatiquement</p>
    );
  if (mediaStatus !== "ready")
    return (
      <p className="text-xs text-[#6f574e]">
        {mediaStatus === "unsupported"
          ? "Format ou taille non pris en charge"
          : "Fichier indisponible · aucun média enregistré"}
      </p>
    );
  const ext = mediaMimeType?.split("/")[1] ?? "bin";
  const expires = message.expiresAt
    ? message.expiresAt.getTime() - now.getTime()
    : null;
  const download = (
    <a
      href={src + (message.incoming ? "?download" : "&download")}
      download={mediaFilename || "whatsapp." + ext}
      aria-label="Télécharger"
      title="Télécharger"
      className="grid size-9 shrink-0 place-items-center rounded-full text-[#6f574e] hover:bg-[#4f3b34]/10"
    >
      <Download size={16} />
    </a>
  );
  return (
    <div className="min-w-0">
      {type === "image" && (
        <>
          <button
            type="button"
            data-photo="true"
            className="block max-w-full"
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
          <div className="flex items-center justify-between gap-1">
            <span
              className={
                expires !== null && expires < 86400000
                  ? "text-xs text-[#873e49]"
                  : "text-xs text-[#6f574e]"
              }
            >
              {expires === null
                ? "Disponible 7 jours"
                : expires <= 0
                  ? "Suppression prévue"
                  : "Expire dans " + remainingLabel(expires)}
            </span>
            {download}
          </div>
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
        <VoicePlayer
          src={src}
          download={download}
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
        <p className="text-xs text-[#873e49]">
          Lecture impossible dans ce navigateur.
        </p>
      )}
      {(type === "video" || type === "document") && download}
    </div>
  );
}

function durationText(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

function VoicePlayer({
  src,
  download,
  onError,
}: {
  src: string;
  download: React.ReactNode;
  onError: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(1);
  function toggle() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) return player.pause();
    player.playbackRate = speed;
    void player.play().catch((error) => {
      if (error.name !== "AbortError") onError();
    });
  }
  return (
    <div className="flex w-72 max-w-full items-center gap-1">
      <audio
        ref={audio}
        src={src}
        preload="none"
        aria-label="Message audio"
        onError={onError}
        onPlay={(e) => {
          document.querySelectorAll("audio").forEach((other) => {
            if (other !== e.currentTarget) other.pause();
          });
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPosition(0)}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
        onDurationChange={(e) => {
          const seconds = e.currentTarget.duration;
          if (Number.isFinite(seconds)) setDuration(seconds);
        }}
      />
      <button
        type="button"
        aria-label={playing ? "Pause" : "Lire le vocal"}
        onClick={toggle}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-[#6f574e] text-white"
      >
        {playing ? (
          <Pause size={17} fill="currentColor" />
        ) : (
          <Play size={17} fill="currentColor" />
        )}
      </button>
      <div className="min-w-0 flex-1 px-1">
        <input
          aria-label="Position de lecture"
          className="block h-6 w-full min-w-0 accent-[#6f574e]"
          type="range"
          step="0.1"
          min={0}
          max={duration || 1}
          value={position}
          disabled={!duration}
          onChange={(e) => {
            if (audio.current)
              audio.current.currentTime = Number(e.target.value);
            setPosition(Number(e.target.value));
          }}
        />
        <span className="block text-[11px] leading-3 tabular-nums text-[#6f574e]">
          {durationText(position)}
          {duration > 0 ? " / " + durationText(duration) : ""}
        </span>
      </div>
      <button
        type="button"
        aria-label={"Vitesse de lecture ×" + speed}
        className="h-10 min-w-10 text-xs font-medium"
        onClick={() => {
          const next = speed === 2 ? 1 : speed + 0.5;
          setSpeed(next);
          if (audio.current) {
            audio.current.defaultPlaybackRate = next;
            audio.current.playbackRate = next;
          }
        }}
      >
        ×{String(speed).replace(".", ",")}
      </button>
      {download}
    </div>
  );
}
