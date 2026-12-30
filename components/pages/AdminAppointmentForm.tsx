"use client";

import { useState } from "react";
import { CalendarPlus, Check, Clock3, Search, UserRound, UserRoundPlus } from "lucide-react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import type { BookingSource } from "./AppointmentChange";
import { itemNames } from "@/lib/booking/appointment-pricing";
import { duplicateIds, nextSlot, type Schedule } from "@/lib/booking/admin-schedule";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

type User = { id: string; name: string; email: string; phone: string | null };
type CatalogItem = { id: string; name: string; isActive:boolean; price: number };

export function AdminAppointmentForm({ copy, date, users, services, options, onCreated, initialUserId, initialTime, schedule, onClose, onConflict }: {
  copy: BookingSource | null;
  date: string;
  users: User[];
  services: CatalogItem[];
  options: CatalogItem[];
  onCreated: (createdDate: string) => void;
  initialUserId?: string;
  initialTime: string;
  schedule: Schedule;
  onClose: () => void;
  onConflict: () => void;
}) {
  const [customerKind, setCustomerKind] = useState<"registered" | "guest">(copy && !copy.userId ? "guest" : "registered");
  const [userId, setUserId] = useState(initialUserId ?? "");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  const [bookingDate, setBookingDate] = useState(date);
  const [userQuery, setUserQuery] = useState("");
  const [name, setName] = useState(copy?.customerName ?? "");
  const [email, setEmail] = useState(copy?.customerEmail ?? "");
  const [phone, setPhone] = useState(copy?.customerPhone ?? users.find((user) => user.id === initialUserId)?.phone ?? "");
  const [phoneCountry, setPhoneCountry] = useState<"IL" | "FR">(phone.startsWith("+33") ? "FR" : "IL");
  const [defaults] = useState(() => {
    const names = itemNames(copy?.appointmentItem,"prestations");
    const extras = itemNames(copy?.appointmentOption,"options");
    const selected = duplicateIds(names,services);
    const additional = duplicateIds(extras,options);
    return {selected, additional, missing: selected.length !== names.length || additional.length !== extras.length};
  });
  const [serviceIds, setServiceIds] = useState(defaults.selected);
  const [optionIds, setOptionIds] = useState(defaults.additional);
  const [time, setTime] = useState(initialTime);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const selectedDate = bookingDate >= today ? bookingDate : "";

  const count = Math.max(1, serviceIds.length);
  const fits = schedule[selectedDate]?.slots.some(slot => slot.time === time && slot.capacity >= count);
  const next = !fits ? nextSlot(schedule, selectedDate || today, count) : undefined;

  const selectedUser = users.find((user) => user.id === userId);
  const filteredUsers = userQuery.trim()
    ? users.filter((user) => `${user.name} ${user.email}`.toLocaleLowerCase("fr").includes(userQuery.trim().toLocaleLowerCase("fr"))).slice(0, 6)
    : [];
  const selectedServices = services.filter((service) => serviceIds.includes(service.id));
  const selectedOptions = options.filter((option) => optionIds.includes(option.id));
  const total = [...selectedServices, ...selectedOptions].reduce((sum, item) => sum + item.price, 0);
  const dateLabel = selectedDate ? new Date(`${selectedDate}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }) : "Choisissez une date";

  const toggle = (id: string, current: string[], set: (value: string[]) => void) => {
    set(current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fits || !selectedDate || !time || serviceIds.length === 0) {
      toast.error("Sélectionnez une date, une prestation et une heure disponible");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard/manual-appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate, time, serviceIds, optionIds, phone, phoneCountry, message,
          customer: customerKind === "registered"
            ? { kind: "registered", userId }
            : { kind: "guest", name, email },
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "Impossible de créer le rendez-vous");
        if (response.status === 409) onConflict();
        return;
      }
      toast.success("Rendez-vous créé");
      onCreated(selectedDate);
    } catch {
      toast.error("Impossible de créer le rendez-vous");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="flex h-dvh max-h-dvh w-full max-w-none flex-col gap-0 overflow-hidden rounded-none bg-[#f1e7e2] p-0 font-primary text-[color:var(--ink)] shadow-2xl [--ink:#4f3b34] sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-3xl [&>button]:top-2 [&>button]:right-2 [&>button]:grid [&>button]:size-11 [&>button]:place-items-center [&>button]:rounded-full [&>button]:text-white [&>button]:hover:bg-white/50">
        <DialogHeader className="shrink-0 gap-1 border-b border-white/25 bg-border text-white py-4 pr-14 pl-4 text-left sm:pl-6">
          <DialogTitle className="flex items-center gap-2 text-base font-bold sm:text-xl"><CalendarPlus className="size-5 shrink-0" /> Nouveau rendez-vous</DialogTitle>
          <DialogDescription className="text-sm font-medium capitalize text-current">{dateLabel} · {time}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="min-h-0 min-w-0 space-y-5 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] wrap-anywhere sm:p-6">
          <section className="space-y-4">
            {copy && <p className="rounded-xl bg-white p-3 text-sm">Copie du {format(parseISO(copy.date),"dd/MM/yyyy")} · Tarifs actuels. Les notes et paiements ne sont pas repris.
              {defaults.missing && <strong className="block text-[#873e49]">Des prestations ou options ne sont plus disponibles. Vérifie la sélection.</strong>}
            </p>}
            <SectionTitle number="1" title="Cliente" />
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-background/30 p-1">
              <button type="button" onClick={() => { setCustomerKind("registered"); setPhone(selectedUser?.phone ?? ""); }} aria-pressed={customerKind === "registered"} className={`flex items-center justify-center min-h-11 gap-1 rounded-lg px-1 py-2 text-sm sm:gap-2 font-semibold transition ${customerKind === "registered" ? "bg-white shadow-sm" : "hover:bg-white/60"}`}><UserRound className="hidden size-4 min-[400px]:block" /> Déjà inscrite</button>
              <button type="button" onClick={() => { setCustomerKind("guest"); setPhone(""); }} aria-pressed={customerKind === "guest"} className={`flex items-center justify-center min-h-11 gap-1 rounded-lg px-1 py-2 text-sm sm:gap-2 font-semibold transition ${customerKind === "guest" ? "bg-white shadow-sm" : "hover:bg-white/60"}`}><UserRoundPlus className="hidden size-4 min-[400px]:block" /> Nouvelle cliente</button>
            </div>
            {customerKind === "registered" ? (
              <div>
                <Label htmlFor="booking-search" className="mb-2 text-current">Rechercher par nom ou e-mail</Label>
                <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text" /><Input id="booking-search" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder="Nom ou adresse e-mail" className="h-11 rounded-2xl border-[#cdbbb2] bg-white/80 pl-9 placeholder:text-text" /></div>
                {selectedUser && <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/20 px-3 py-2 text-sm"><span className="min-w-0 wrap-anywhere"><Check className="mr-1 inline size-4 text-current" />{selectedUser.name} · {selectedUser.email}</span><button type="button" onClick={() => { setUserId(""); setPhone(""); }} className="shrink-0 text-xs font-semibold underline">Changer</button></div>}
                {userQuery.trim() && <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-border/60 bg-white p-1">
                  {filteredUsers.length === 0 ? <p className="p-3 text-sm text-current">Aucune cliente trouvée.</p> : filteredUsers.map((user) => <button key={user.id} type="button" onClick={() => { setUserId(user.id); setPhone(user.phone ?? ""); setUserQuery(""); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-background/25"><span className="block font-semibold">{user.name}</span><span className="text-current">{user.email}</span></button>)}
                </div>}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label htmlFor="booking-name" className="mb-2 text-current">Nom</Label><Input id="booking-name" required value={name} onChange={(e) => setName(e.target.value)} className="h-11 rounded-2xl border-[#cdbbb2] bg-white/80" /></div>
                <div><Label htmlFor="booking-email" className="mb-2 text-current">E-mail</Label><Input id="booking-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 rounded-2xl border-[#cdbbb2] bg-white/80" /></div>
              </div>
            )}
            <div className="grid gap-3 grid-cols-[6rem_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)]">
              <div><Label htmlFor="booking-country" className="mb-2 text-current">Indicatif</Label><select id="booking-country" value={phoneCountry} onChange={(e) => setPhoneCountry(e.target.value as "IL" | "FR")} className="h-11 w-full min-w-0 rounded-2xl border border-[#cdbbb2] bg-white/80 px-2 text-sm"><option value="IL">+972</option><option value="FR">+33</option></select></div>
              <div><Label htmlFor="booking-phone" className="mb-2 text-current">Téléphone</Label><Input id="booking-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 rounded-2xl border-[#cdbbb2] bg-white/80" /></div>
            </div>
          </section>

          <section className="space-y-3 border-t border-border/40 pt-5">
            <SectionTitle number="2" title="Prestations" />
            <p className="text-xs text-current">Chaque prestation occupe 2 heures.</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {services.map((service) => <ChoiceCard key={service.id} item={service} checked={serviceIds.includes(service.id)} onChange={() => toggle(service.id, serviceIds, setServiceIds)} />)}
            </div>
            {options.length > 0 && <details className="rounded-xl border border-border/60 bg-background/10 p-3"><summary className="cursor-pointer text-sm font-semibold">Ajouter des options {optionIds.length > 0 && `(${optionIds.length})`}</summary><div className="mt-3 grid gap-2 sm:grid-cols-2">{options.map((option) => <ChoiceCard key={option.id} item={option} checked={optionIds.includes(option.id)} onChange={() => toggle(option.id, optionIds, setOptionIds)} />)}</div></details>}
          </section>

          <section className="space-y-3 border-t border-border/40 pt-5">
            <SectionTitle number="3" title="Confirmation" />
            {!fits && (
              <div role="status" className="space-y-2 rounded-xl bg-background/20 p-3 text-sm">
                <p>Ce créneau ne permet pas de réserver {count * 2} h consécutives.</p>
                {next && (
                  <button type="button" className="min-h-11 w-full rounded-xl border border-text px-3 py-2 font-bold hover:bg-background/40"
                    onClick={() => {
                      setBookingDate(next.date);
                      setTime(next.time);
                    }}>
                    Prochaine disponibilité · {format(parseISO(next.date), "EEE d MMM", { locale: fr })} à {next.time}
                  </button>
                )}
              </div>
            )}
            <div><Label htmlFor="booking-message" className="mb-2 text-current">Note (facultative)</Label><Input id="booking-message" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Information utile pour ce rendez-vous" className="h-11 rounded-2xl border-[#cdbbb2] bg-white/80 placeholder:text-text" /></div>
          </section>

          <div className="rounded-xl border border-border/50 bg-background/25 p-4">
            <p className="text-xs font-bold uppercase tracking-wide">Récapitulatif</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-sm font-semibold capitalize">{dateLabel}{time ? ` · ${time}` : ""}</p><p className="mt-1 flex items-center gap-1 text-xs text-current"><Clock3 className="size-3.5" />{serviceIds.length * 2} h · {serviceIds.length} prestation{serviceIds.length > 1 ? "s" : ""}</p></div>
              <p className="text-xl font-bold tabular-nums">{total} ₪</p>
            </div>
          </div>
          <Button type="submit" disabled={saving || !fits || serviceIds.length === 0 || (customerKind === "registered" && !userId)} className="min-h-11 w-full rounded-full bg-[#7d6258] py-2 font-bold whitespace-normal text-white hover:bg-[#6b5148]">{saving ? "Création…" : "Confirmer le rendez-vous"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SectionTitle({ number, title }: { number: string; title: string }) {
  return <h3 className="flex items-center gap-2 text-base font-bold"><span className="flex size-6 items-center justify-center rounded-full bg-background/50 text-xs">{number}</span>{title}</h3>;
}

function ChoiceCard({ item, checked, onChange }: { item: CatalogItem; checked: boolean; onChange: () => void }) {
  return <label className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-sm transition ${checked ? "border-[#7d6258] bg-[#dfcec6]" : "border-border/50 bg-white hover:bg-background/15"}`}><span className="flex min-w-0 items-center gap-2"><input type="checkbox" checked={checked} onChange={onChange} className="size-4 shrink-0 accent-[var(--ink)]" /><span className="font-medium">{item.name}</span></span><span className="shrink-0 font-bold tabular-nums">{item.price} ₪</span></label>;
}
