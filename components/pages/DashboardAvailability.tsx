"use client";

import Link from "next/link";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { blackgold } from "@/lib/fonts/fonts";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAppointmentDisplayStatus } from "@/lib/booking/appointment-display-status";
import { SLOT_MIN, TIME_ZONE, type Schedule } from "@/lib/booking/admin-schedule";
import { dailyRevenue, money } from "@/lib/booking/revenue";
import { AccountingEditor, type Catalog } from "@/components/pages/AccountingEditor";
import type { Accounting } from "@/lib/accounting/ledger";
import { priceAppointment, itemNames } from "@/lib/booking/appointment-pricing";
import { AppointmentChange, type BookingSource } from "@/components/pages/AppointmentChange";
import { AdminAppointmentForm } from "@/components/pages/AdminAppointmentForm";

import { WaitlistToggle } from "@/app/dashboard/messages/waitlist-toggle";

type AdminUser = { id: string; name: string; email: string; phone: string | null };
type CatalogItem = { id: string; name: string; isActive: boolean; price: number };

type Rule = { id: string; date: string; startMin: number; endMin: number };
type Appointment = BookingSource & {
  endTime: string;
  status: "CONFIRMED" | "CANCELLED" | "NO_SHOW";
  message: string | null;
  accounting: Accounting | null;
};

function minToTime(min: number) {
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function TimeRange({ start, end }: { start: string; end: string }) {
  return (
    <span className="flex w-14 shrink-0 flex-col gap-1 border-r border-border/40 text-left tabular-nums">
      <strong className="text-sm">{start}</strong>
      <span className="text-xs text-[#6f574e]">{end}</span>
    </span>
  );
}

function AppointmentCard({
  appointment,
  onChange, onCancel, catalog, onSaved, amount, missing,
}: {
  appointment: Appointment;
  catalog: Catalog; onSaved: () => void; amount: number; missing: boolean;
  onChange: (moving:boolean) => void;
  onCancel?: (id: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const missed = appointment.status === "NO_SHOW";
  async function changeAttendance() {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: appointment.id, absent: !missed }),
      });
      if (response.status === 409) {
        onSaved();
        return toast.error("Rendez-vous modifié ou pas encore terminé.");
      }
      if (!response.ok) throw new Error();
      onSaved();
      toast.success(missed ? "Absence corrigée" : "Absence enregistrée");
    } catch {
      toast.error("Impossible de modifier la présence.");
    } finally {
      setSaving(false);
    }
  }
  const prestations = itemNames(appointment.appointmentItem, "prestations");
  const options = itemNames(appointment.appointmentOption, "options");
  const currentTime = new Date();
  const displayStatus = getAppointmentDisplayStatus(
    appointment.status,
    appointment.endsAt,
    currentTime,
  );

  return (
    <li className="wrap-anywhere">
      <details className="group">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <TimeRange start={appointment.startTime} end={appointment.endTime} />
          <span className="min-w-0 flex-1 text-sm font-semibold">
            {appointment.customerName}
            <span className={`mt-1 block text-xs font-bold ${missed ? "text-amber-900" : displayStatus.key === "COMPLETED" ? "text-[#365e9a]" : displayStatus.key === "CANCELLED" ? "text-[#963e50]" : "text-[#356754]"}`}>
              {displayStatus.label}
            </span>
          </span>
          <span className="sr-only">Voir le RDV</span>
          <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mb-3 rounded-xl bg-background/20 p-3 text-sm">
          {prestations.length > 0 && (
            <p>{prestations.join(", ")}{options.length > 0 ? ` · ${options.join(", ")}` : ""}</p>
          )}
          <p className="mt-1">{appointment.customerPhone || appointment.customerEmail}</p>
          <div className="mt-3">
            <AccountingEditor catalog={catalog} onSaved={onSaved} booking={{
              id: appointment.id, date: appointment.date, startTime: appointment.startTime,
              customerName: appointment.customerName, services: prestations, options,
              amountMinor: Math.round(amount * 100), accounting: appointment.accounting, missing,
            }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {appointment.status === "CONFIRMED" && Date.parse(appointment.startsAt) > currentTime.getTime() && (
              <button type="button" onClick={() => onChange(true)} className="min-h-11 rounded-xl bg-[#6f574e] px-3 text-white">Déplacer</button>
            )}
            <button type="button" onClick={() => onChange(false)} className="min-h-11 rounded-xl border border-[#cdbbb2] bg-white px-3">Dupliquer</button>
          </div>
          {(displayStatus.key === "COMPLETED" || missed) && (
            <button type="button" disabled={saving} onClick={changeAttendance}
              className="mt-2 min-h-10 text-sm font-semibold text-[#6f574e] underline underline-offset-4 disabled:opacity-50">
              {missed ? "Corriger · Cliente présente" : "Marquer comme absente"}
            </button>
          )}
          {onCancel && !missed && (
            <button type="button" onClick={() => onCancel(appointment.id)}
              className="mt-2 flex min-h-10 items-center gap-2 text-xs font-semibold text-[#963e50]">
              <Trash2 size={15} /> Annuler le rendez-vous
            </button>
          )}
          {appointment.message && <p className="mt-2">{appointment.message}</p>}
        </div>
      </details>
    </li>
  );
}

export default function DashboardAvailability({
  users, services, options, bookingUserId,
}: {
  users: AdminUser[];
  services: CatalogItem[];
  options: CatalogItem[];
  bookingUserId?: string;
}) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
  const [month, setMonth] = useState(() => new Date(today + "T12:00:00"));
  const [rules, setRules] = useState<Rule[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [settings,setSettings]=useState<{enabled:boolean;pausedDates:string[]}>();
  const [waiting, setWaiting] = useState<Record<string,number>>({});
  const [schedule, setSchedule] = useState<Schedule>({});
  const [change, setChange] = useState<{source:Appointment; moving:boolean} | null>(null);
  const [copy, setCopy] = useState<(Appointment & {targetDate:string}) | null>(null);
  const [bookingTime, setBookingTime] = useState("");
  const [selectedDate, setSelectedDate] = useState(month);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("18:00");
  const [saving, setSaving] = useState(false);
  const [reloadIndex, setReloadIndex] = useState(0);

  function showDay(date:string) {
    const day = new Date(date + "T12:00:00");
    setSelectedDate(day);
    setMonth(day);
  }
  function finishBooking(date:string) {
    setChange(null);
    setCopy(null);
    setBookingTime("");
    showDay(date);
    setReloadIndex(i=>i+1);
  }
  const selectedKey = format(selectedDate, "yyyy-MM-dd");

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    const fetchMonth = async () => {
      setLoading(true);
      setFailed(false);
      try {
        const monthKey = format(month, "yyyy-MM");
        const [availabilityRes, appointmentsRes, scheduleRes] = await Promise.all([
          fetch(`/api/dashboard/availability?month=${monthKey}`, { signal }),
          fetch(`/api/dashboard/appointments?month=${monthKey}`, { signal }),
          fetch("/api/dashboard/manual-appointments", { signal, cache: "no-store" }),
        ]);
        if (!availabilityRes.ok || !appointmentsRes.ok || !scheduleRes.ok) throw new Error();
        const [availabilityData, appointmentsData, days] = await Promise.all([
          availabilityRes.json(),
          appointmentsRes.json(),
          scheduleRes.json(),
        ]);
        if (signal.aborted) return;
        setSettings(availabilityData.settings);
        setWaiting(availabilityData.waiting ?? {});
        setSchedule(days);
        setRules(availabilityData.rules);
        setAppointments(appointmentsData.appointments);
      } catch {
        if (signal.aborted) return;
        setFailed(true);
        toast.error("Impossible de charger le calendrier");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    fetchMonth();
    return () => controller.abort();
  }, [month, reloadIndex]);

  const dayRules = useMemo(
    () =>
      rules
        .filter((r) => r.date === selectedKey)
        .sort((a, b) => a.startMin - b.startMin),
    [rules, selectedKey]
  );

  // Retired services still supply fallback prices for older bookings.
  const pricedAppointments = useMemo(() => appointments.map(appointment => ({
    date: appointment.date,
    status: appointment.status,
    ...priceAppointment(appointment, services, options),
  })), [appointments, services, options]);
  const catalog = {
    services: services.filter(item => item.isActive).map(item => item.name),
    options: options.filter(item => item.isActive).map(item => item.name),
  };
  function editorProps(appointment: Appointment) {
    const price = priceAppointment(appointment, services, options);
    return { onChange: (moving:boolean) => setChange({source:appointment,moving}), catalog, amount: price.amount, missing: !!price.missingPrices, onSaved: () => setReloadIndex(i => i + 1) };
  }
  const revenue = dailyRevenue(pricedAppointments, selectedKey);

  const dayAppointments = useMemo(
    () => appointments.filter((appointment) => appointment.date === selectedKey && appointment.status !== "CANCELLED"),
    [appointments, selectedKey]
  );

  const cancelledDayAppointments = useMemo(
    () => appointments.filter((appointment) => appointment.date === selectedKey && appointment.status === "CANCELLED"),
    [appointments, selectedKey]
  );

  const completed = new Map<string, number>();
  const now = new Date();
  for (const appointment of appointments) {
    if (getAppointmentDisplayStatus(appointment.status, appointment.endsAt, now).key === "COMPLETED") {
      completed.set(appointment.date, (completed.get(appointment.date) ?? 0) + 1);
    }
  }
  const isOpen = dayRules.length > 0;
  const day = schedule[selectedKey];
  const slots = day?.slots ?? [];
  const client = users.find(user => user.id === bookingUserId);
  const timeline = [
    ...dayAppointments.map(appointment => ({ time: appointment.startTime, appointment })),
    ...slots.map(slot => ({ time: slot.time, slot })),
    // Only pending appointments lack a detailed card.
    ...(day?.bookings ?? []).filter(b => b.status === "PENDING").map(booking => ({ time: booking.start, booking })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const addPlage = async () => {
    if (startTime >= endTime) {
      toast.error("L'heure de fin doit être après l'heure de début");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/dashboard/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedKey, startTime, endTime }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Erreur lors de l'ajout");
        return;
      }
      setReloadIndex(index => index + 1);
      toast.success("Plage horaire ajoutée");
    } catch {
      toast.error("Erreur lors de l'ajout");
    } finally {
      setSaving(false);
    }
  };

  const deletePlage = async (id: string) => {
    try {
      const res = await fetch(`/api/dashboard/availability/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      setReloadIndex(index => index + 1);
      toast.success("Plage horaire supprimée");
    } catch {
      toast.error("Erreur lors de la suppression");
    }
  };

  const closeDay = async () => {
    try {
      const res = await fetch(
        `/api/dashboard/availability?date=${selectedKey}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error();
      setReloadIndex(index => index + 1);
      toast.success("Journée fermée");
    } catch {
      toast.error("Erreur lors de la fermeture");
    }
  };

  const deleteAppointment = async(id: string)=>{
    try{
      const response = await fetch('/api/dashboard/appointments', {
        method: "PUT",
        headers: {"Content-Type" : "application/json"},
        body: JSON.stringify({id})
      })
      if(!response.ok){
        return toast.error("Erreur dans la suppression du rdv")
      }
      setReloadIndex(index => index + 1);
      toast.success('Rendez-vous annulé')
    }
    catch{
      toast.error("Erreur dans la suppression du rdv");
    }
  }

  return (
    <div className="@container mx-auto w-full max-w-5xl px-3 pt-12 pb-8 font-primary font-bold text-white sm:px-6">
      <h1 className={`${blackgold.className} mb-5 text-center text-[46px] leading-none font-normal text-shadow-[4px_6px_8px_rgba(0,0,0,0.35)] sm:mb-8 sm:text-[58px]`}>
        Planning
      </h1>
      <div className="flex flex-col gap-4 sm:gap-6 @[46rem]:flex-row @[46rem]:items-start">
        <div className="mx-auto flex w-full max-w-[21rem] shrink-0 flex-col gap-3 rounded-3xl border border-white/25 bg-[#806b61] pb-4 shadow-[0_18px_45px_rgba(90,65,55,0.12)]">
          <Calendar
            dir="ltr"
            mode="single"
            locale={fr}
            month={month}
            onMonthChange={nextMonth => {
              setMonth(nextMonth);
              setSelectedDate(nextMonth);
            }}
            selected={selectedDate}
            onSelect={(date) => date && setSelectedDate(date)}
            today={new Date(today + "T12:00:00")}
            classNames={{
              month_grid: "w-full table-fixed",
              month: "flex w-full flex-col gap-3",
              weekday: "flex-1 text-sm font-bold capitalize text-white",
              week: "mt-1 flex w-full",
              today: "rounded-xl underline underline-offset-4",
              caption_label: "font-primary text-xl font-bold capitalize",
              outside: "opacity-25",
            }}
            components={{
              DayButton: props => {
                const key = format(props.day.date, "yyyy-MM-dd");
                const entry = schedule[key];
                const free = entry?.slots.length ?? 0;
                const done = completed.get(key) ?? 0;
                const show = !loading && !failed && !props.modifiers.outside;
                const past = key < today;
                const availabilityLabel = past ? `${done} effectué(s)` : free ? `${free} créneau(x) libre(s)` : entry?.open ? "complet" : "fermé";
                const label = waiting[key] ? `${availabilityLabel}, ${waiting[key]} en attente` : availabilityLabel;
                const tone = !show ? "" : free ? "bg-[#dcebe1] text-[#295341]"
                  : done ? "bg-[#dee6f3] text-[#34547f]"
                  : !past && entry?.open ? "bg-[#f4d8d4] text-[#873e49]" : "";
                return (
                  <CalendarDayButton {...props} locale={fr}
                    aria-label={show ? `${props["aria-label"]}, ${label}` : props["aria-label"]}
                    className={`relative min-w-0 rounded-xl border-2 border-[#806b61] text-sm font-bold hover:bg-[#e4cfc2] hover:text-[#493932] data-[selected-single=true]:bg-[#49352d] data-[selected-single=true]:text-white ${tone}`}>
                    {props.children}
                    {show && !!waiting[key] && <span aria-hidden className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-[#873e49] ring-1 ring-white"/>}
                  </CalendarDayButton>
                );
              },
            }}
            className="w-full rounded-3xl bg-transparent p-3 pb-0 text-white [&_table]:bg-transparent [--cell-size:min(2.5rem,calc((100vw-3.25rem)/7))]"
          />
          <div className="mx-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-white/25 pt-3 text-xs sm:gap-x-3">
            <span className="rounded-md bg-[#dcebe1] px-2 py-1 text-[#295341]">Libre</span>
            <span className="rounded-md bg-[#dee6f3] px-2 py-1 text-[#34547f]">Effectué</span>
            <span className="rounded-md bg-[#f4d8d4] px-2 py-1 text-[#873e49]">Complet</span>
            <span>Fermé</span>
            <Link prefetch={false} href="/dashboard/waitlist" className="underline underline-offset-2">● Liste d’attente</Link>
          </div>
          {client && <p className="mx-3 rounded-2xl bg-white/90 px-3 py-2 text-center text-sm text-[#4f3b34] wrap-anywhere">Réservation pour {client.name}</p>}
          {change && <AppointmentChange
            source={change.source} moving={change.moving} schedule={schedule}
            onClose={() => setChange(null)}
            onSaved={finishBooking}
            onConflict={() => {setChange(null); setReloadIndex(i=>i+1);}}
            onCopy={(date,time) => {
              setCopy({...change.source,targetDate:date});
              setChange(null);
              setBookingTime(time);
            }}
          />}
          {bookingTime && (
            <AdminAppointmentForm
              date={copy?.targetDate ?? selectedKey}
              initialTime={bookingTime}
              users={users}
              services={services.filter(item => item.isActive)}
              options={options.filter(item => item.isActive)}
              initialUserId={copy ? copy.userId ?? undefined : bookingUserId}
              copy={copy}
              schedule={loading || failed ? {} : schedule}
              onClose={() => {setCopy(null); setBookingTime("");}}
              onConflict={() => setReloadIndex(index => index + 1)}
              onCreated={finishBooking}
            />
          )}
        </div>
        <div className="min-w-0 flex-1 rounded-3xl border border-white/25 bg-border p-3 shadow-[0_18px_45px_rgba(90,65,55,0.12)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 pb-4">
            <h2 className="font-primary text-base font-bold first-letter:uppercase min-[375px]:text-xl">
              {format(selectedDate, "EEEE d MMMM", { locale: fr })}
            </h2>
            {!loading && !failed && (
              <span className="shrink-0 rounded-full border border-white/40 bg-white/10 px-2 py-1 text-xs">
                {selectedKey < today ? "Passé" : !isOpen ? "Fermé" : slots.length ? `${slots.length} libre${slots.length > 1 ? "s" : ""}` : "Complet"}
              </span>
            )}
          </div>

          {!loading && !failed && settings && selectedKey >= today && (
            <WaitlistToggle key={selectedKey} date={selectedKey} enabled={!settings.pausedDates.includes(selectedKey)} globalEnabled={settings.enabled} onChange={setSettings} />
          )}
          {!loading && !failed && !!waiting[selectedKey] && <Link prefetch={false} className="mb-3 inline-block rounded-full bg-[#f1e7e2] px-4 py-2 text-sm text-[#6f574e]" href={`/dashboard/waitlist?date=${selectedKey}`}>{waiting[selectedKey]} en attente →</Link>}
          {loading ? <p>Chargement…</p> : failed ? (
            <button type="button" className="underline" onClick={() => setReloadIndex(i => i + 1)}>Recharger le planning</button>
          ) : (
            <>
              <p aria-live="polite" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#70594f] px-4 py-3 text-sm">
                {revenue.missing ? "CA estimé (tarifs manquants)" : "CA estimé du jour"}
                <strong className="text-lg tabular-nums">{money.format(revenue.total)}</strong>
              </p>
              {timeline.length === 0 && <p className="rounded-2xl bg-white/10 p-3 text-sm">Aucun créneau ni rendez-vous pour ce jour.</p>}
              <ul className="divide-y divide-[#cdbbb2]/60 rounded-2xl bg-[#f1e7e2] px-3 text-[#4f3b34] empty:hidden sm:px-4">
                {timeline.map(item => {
                  if ("appointment" in item) return (
                    <AppointmentCard {...editorProps(item.appointment)} key={item.appointment.id} appointment={item.appointment} onCancel={deleteAppointment} />
                  );
                  if ("booking" in item) return (
                    <li key={item.time} className="rounded-xl bg-white/10 p-3 text-sm wrap-anywhere">
                      {item.time} – {item.booking.end} · {item.booking.name} · {item.booking.status === "PENDING" ? "En attente" : "Absente"}
                    </li>
                  );
                  const [hour, minute] = item.time.split(":").map(Number);
                  return (
                    <li key={item.time}>
                      <button type="button" onClick={() => setBookingTime(item.time)}
                        className="flex min-h-16 w-full items-center gap-3 py-3 text-sm hover:bg-background/10">
                        <TimeRange start={item.time} end={minToTime(hour * 60 + minute + SLOT_MIN)} />
                        <span className="flex-1 text-left text-xs font-bold text-[#356754] sm:text-sm">Libre</span>
                        <span className="flex min-h-10 items-center gap-1 rounded-full bg-[#7d6258] px-3 text-sm font-bold hover:bg-[#6b5148] text-white"><Plus className="size-4" /> Réserver</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <section className="@container mt-5 border-t border-white/30 px-1 pt-4">
                <h3 className="mb-3 font-primary text-lg font-bold">Horaires d’ouverture</h3>
                <ul className="mb-3 flex flex-wrap gap-2">
                  {dayRules.length === 0 && (
                    <li className="text-sm text-white/90">
                      Aucune plage horaire pour ce jour.
                    </li>
                  )}
                  {dayRules.map((rule) => (
                    <li
                      key={rule.id}
                      className="flex items-center gap-2 rounded-full border border-white/35 bg-white/10 pl-3 text-sm font-bold tabular-nums"
                    >
                      <span>
                        {minToTime(rule.startMin)} – {minToTime(rule.endMin)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => deletePlage(rule.id)}
                        aria-label="Supprimer la plage"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>

                <div className="grid grid-cols-1 items-end gap-3 @[19rem]:grid-cols-2 @[32rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] [&>div]:min-w-0">
                  <div>
                    <Label htmlFor="startTime" className="mb-1 block text-sm text-white">
                      Début
                    </Label>
                    <Input
                      id="startTime"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="h-11 w-full max-w-full appearance-none rounded-2xl border-white/25 bg-white/95 font-bold text-[#4f3b34]"
                    />
                  </div>
                  <div>
                    <Label htmlFor="endTime" className="mb-1 block text-sm text-white">
                      Fin
                    </Label>
                    <Input
                      id="endTime"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="h-11 w-full max-w-full appearance-none rounded-2xl border-white/25 bg-white/95 font-bold text-[#4f3b34]"
                    />
                  </div>
                  <Button className="col-span-full h-11 rounded-full bg-white/90 px-5 font-bold text-[#6f574e] hover:bg-white @[32rem]:col-span-1" onClick={addPlage} disabled={saving}>
                    Ajouter la plage
                  </Button>
                </div>

                {isOpen && (
                  <Button variant="ghost" className="mt-2 w-full rounded-full text-sm text-white underline underline-offset-4 hover:bg-white/10 hover:text-white" onClick={closeDay}>
                    Fermer toute la journée
                  </Button>
                )}

              </section>

              {cancelledDayAppointments.length > 0 && <div className="mt-4 border-t border-white/30 pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-primary text-base">Rendez-vous annulés</h3>
                  <span className="rounded-full bg-background/30 px-2.5 py-1 text-xs font-bold">
                    {cancelledDayAppointments.length}
                  </span>
                </div>

                  <ul className="divide-y divide-[#cdbbb2]/60 rounded-2xl bg-[#f1e7e2] px-3 text-[#4f3b34]">
                    {cancelledDayAppointments.map((appointment) => (
                      <AppointmentCard {...editorProps(appointment)} key={appointment.id} appointment={appointment} />
                    ))}
                  </ul>
              </div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
