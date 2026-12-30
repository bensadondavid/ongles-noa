"use client";

import Recorder from "opus-recorder";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import { MAX_VOICE_SECONDS, isVoiceNote } from "@/lib/whatsapp/voice";

export function VoiceRecorder({
  onReady,
  disabled,
  onBusy,
}: {
  onBusy: (busy: boolean) => void;
  onReady: (file: File) => void;
  disabled: boolean;
}) {
  const active = useRef<Recorder | null>(null);
  const captured = useRef<File | null>(null);
  const [phase, setPhase] = useState<
    "idle" | "starting" | "recording" | "stopping"
  >("idle");
  const [elapsed, setElapsed] = useState(0);
  const meter = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      const recorder = active.current;
      active.current = null;
      if (recorder) void recorder.close().catch(() => {});
    },
    [],
  );

  const stop = useCallback(async () => {
    const recorder = active.current;
    if (!recorder) return;
    setPhase("stopping");
    try {
      await recorder.stop();
      const file = captured.current;
      if (active.current !== recorder) return;
      if (!file || !(await isVoiceNote(file)))
        setError("Vocal trop court ou trop volumineux. Réessaie.");
      else onReady(file);
    } catch {
      setError("Impossible de terminer le vocal.");
    } finally {
      if (active.current === recorder) {
        active.current = null;
        void recorder.close().catch(() => {});
        onBusy(false);
        setPhase("idle");
      }
    }
  }, [onBusy, onReady]);

  useEffect(() => {
    if (phase !== "recording") return;
    const startTime = Date.now();
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - startTime) / 1000)),
      500,
    );
    const limit = setTimeout(() => void stop(), MAX_VOICE_SECONDS * 1000);
    const onHidden = () => {
      if (document.hidden) void stop();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearTimeout(limit);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [phase, stop]);

  useEffect(() => {
    const source = active.current?.sourceNode;
    const canvas = meter.current;
    const ctx = canvas?.getContext("2d");
    if (phase !== "recording" || !source || !canvas || !ctx) return;
    // Meter the existing microphone stream without starting another capture.
    const analyser = source.context.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const levels = Array<number>(28).fill(2);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce(
        (max, value) => Math.max(max, Math.abs(value - 128)),
        0,
      );
      levels.shift();
      levels.push(Math.min(32, 2 + peak * 0.7));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#963e50";
      levels.forEach((height, index) =>
        ctx.fillRect(index * 5, 16 - height / 2, 3, height),
      );
    }, 70);
    return () => {
      clearInterval(timer);
      analyser.disconnect();
    };
  }, [phase]);

  function discard() {
    const recorder = active.current;
    active.current = null;
    captured.current = null;
    if (recorder) void recorder.close().catch(() => {});
    setPhase("idle");
    onBusy(false);
  }

  async function start() {
    if (active.current) return;
    setError("");
    onBusy(true);
    setPhase("starting");
    setElapsed(0);
    try {
      // Start on the click itself so Safari can unlock the audio context.
      const recorder = new Recorder({
        encoderPath: "/api/whatsapp/encoder",
        numberOfChannels: 1,
        encoderBitRate: 24000,
        encoderApplication: 2048,
      });
      active.current = recorder;
      captured.current = null;
      recorder.ondataavailable = (bytes) => {
        captured.current = new File([bytes], "vocal.ogg", {
          type: "audio/ogg",
        });
      };
      await recorder.start();
      if (active.current !== recorder) {
        await recorder.close().catch(() => {});
        return;
      }
      setPhase("recording");
    } catch {
      const recorder = active.current;
      active.current = null;
      if (recorder) void recorder.close().catch(() => {});
      onBusy(false);
      setPhase("idle");
      setError("Micro indisponible. Vérifie l’autorisation du navigateur.");
    }
  }
  return (
    <div className={phase === "idle" ? "shrink-0" : "min-w-0 flex-1"}>
      {phase === "idle" ? (
        <button
          type="button"
          disabled={disabled}
          onClick={start}
          className="grid size-11 place-items-center rounded-full bg-[#6f574e] text-white disabled:opacity-40"
          aria-label="Enregistrer un vocal"
        >
          <Mic size={20} />
        </button>
      ) : (
        <div className="flex items-center gap-2 text-sm">
          {phase === "recording" ? (
            <>
              <button
                type="button"
                aria-label="Annuler l’enregistrement"
                onClick={discard}
                className="grid size-11 shrink-0 place-items-center text-[#873e49]"
              >
                <Trash2 size={18} />
              </button>
              <span className="size-2 shrink-0 rounded-full bg-[#963e50]" />
              <span className="whitespace-nowrap text-xs tabular-nums">
                {Math.floor(elapsed / 60)}:
                {String(elapsed % 60).padStart(2, "0")} / 3:00
              </span>
              <canvas
                ref={meter}
                width={140}
                height={32}
                className="h-8 min-w-0 flex-1"
                aria-hidden
              />
              <button
                type="button"
                aria-label="Arrêter l’enregistrement"
                onClick={stop}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f4d8d4] text-[#873e49]"
              >
                <Square size={16} fill="currentColor" />
              </button>
            </>
          ) : (
            <span className="p-3">
              {phase === "starting" ? "Accès au micro…" : "Préparation…"}
            </span>
          )}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="absolute bottom-full left-2 right-2 rounded-xl bg-white p-2 text-xs text-[#873e49]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
