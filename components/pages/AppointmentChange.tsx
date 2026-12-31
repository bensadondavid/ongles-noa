"use client";

import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SLOT_MIN, type Schedule } from "@/lib/booking/admin-schedule";

export type BookingSource = {
  id: string;
  userId: string | null;
  date: string;
  startTime: string;
  startsAt: string;
  endsAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  appointmentItem: unknown;
  appointmentOption: unknown;
};

export function AppointmentChange({
  source,
  onClose,
  onSaved,
  onConflict,
}: {
  source: BookingSource;
  onClose: () => void;
  onSaved: (date: string) => void;
  onConflict: () => void;
}) {
  const [available, setAvailable] = useState<Schedule | null>(null);
  const [failed, setFailed] = useState(false);
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(
      "/api/dashboard/manual-appointments?moving=" +
        encodeURIComponent(source.id),
      { signal: controller.signal },
    )
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setAvailable)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [source.id]);
  const days = available;
  const count =
    (Date.parse(source.endsAt) - Date.parse(source.startsAt)) /
    60000 /
    SLOT_MIN;
  function slots(key: string) {
    return (
      days?.[key]?.slots.filter(
        (slot) =>
          slot.capacity >= count &&
          !(key === source.date && slot.time === source.startTime),
      ) ?? []
    );
  }
  const dates = Object.keys(days ?? {})
    .sort()
    .filter((key) => slots(key).length);
  const times = slots(date);
  const label = (day: string) =>
    format(parseISO(day), "EEEE d MMMM yyyy", { locale: fr });
  async function confirm() {
    if (saving || !times.some((slot) => slot.time === time)) return;
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard/manual-appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: source.id,
          originalStart: source.startsAt,
          notify,
          date,
          time,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error || "Déplacement impossible");
        if (response.status === 409) onConflict();
        return;
      }
      if (result.notification === "rejected")
        toast.warning(
          "RDV déplacé. WhatsApp a refusé le message. Préviens la cliente.",
        );
      else if (result.notification === "uncertain")
        toast.warning(
          "RDV déplacé. Envoi WhatsApp incertain. Vérifie la conversation avant de renvoyer.",
        );
      else if (result.notification === "unlogged")
        toast.warning(
          "RDV déplacé. Message accepté par WhatsApp, mais absent de l’historique.",
        );
      else
        toast.success(
          result.notification === "accepted"
            ? "RDV déplacé · Message accepté par WhatsApp"
            : "RDV déplacé sans avis de déplacement.",
        );
      if (result.reminderFailed)
        toast.warning("Le rappel habituel n’a pas pu être programmé.");
      onSaved(date);
    } catch {
      toast.error("Déplacement non confirmé. Vérifie le planning.");
      onConflict();
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="w-[90vw] max-w-none max-h-[90dvh] overflow-y-auto rounded-3xl bg-[#faf7f5] text-[#49352d]">
        <DialogHeader>
          <DialogTitle>Déplacer le rendez-vous</DialogTitle>
          <DialogDescription className="text-[#6f574e]">
            {source.customerName} · {label(source.date)} à {source.startTime} ·{" "}
            {(count * SLOT_MIN) / 60} h
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm">
          Le créneau initial reste réservé jusqu’à la confirmation. La durée et
          les prestations restent identiques.
        </p>
        {failed ? (
          <p role="alert">Disponibilités indisponibles. Rouvre la fenêtre.</p>
        ) : !days ? (
          <p>Chargement…</p>
        ) : !dates.length ? (
          <p>Aucun créneau assez long dans le planning ouvert.</p>
        ) : (
          <>
            <label className="grid gap-2 text-sm">
              Nouvelle date
              <select
                className="min-h-11 w-full min-w-0 rounded-xl border border-[#cdbbb2] bg-white px-3"
                value={date}
                disabled={saving}
                onChange={(e) => {
                  setDate(e.target.value);
                  setTime("");
                }}
              >
                <option value="">Choisir une disponibilité</option>
                {dates.map((key) => (
                  <option key={key} value={key}>
                    {label(key)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              {times.map((slot) => (
                <button
                  type="button"
                  disabled={saving}
                  key={slot.time}
                  aria-pressed={slot.time === time}
                  onClick={() => setTime(slot.time)}
                  className="min-h-11 rounded-xl border border-[#cdbbb2] px-4 aria-pressed:bg-[#6f574e] aria-pressed:text-white"
                >
                  {slot.time}
                </button>
              ))}
            </div>
            <label className="flex min-h-12 items-center gap-3 rounded-xl bg-[#f1e7e2] p-3 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-[#6f574e]"
                checked={notify}
                disabled={saving}
                onChange={(event) => setNotify(event.target.checked)}
              />
              <span>
                Prévenir la cliente sur WhatsApp{" "}
                <bdi dir="ltr">{source.customerPhone}</bdi>
              </span>
            </label>
            <button
              type="button"
              disabled={saving || !times.some((slot) => slot.time === time)}
              onClick={confirm}
              className="min-h-11 rounded-full bg-[#6f574e] px-4 text-white disabled:opacity-50"
            >
              {saving ? "Déplacement…" : "Confirmer le déplacement"}
            </button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
