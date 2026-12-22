"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Check, Clock3, Search, UserRound, UserRoundPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

type User = { id: string; name: string; email: string; phone: string | null };
type CatalogItem = { id: string; name: string; price: number };

export function AdminAppointmentForm({ date, users, services, options, onCreated, initialUserId, initialOpen = false, allowDateSelection = false }: {
  date: string;
  users: User[];
  services: CatalogItem[];
  options: CatalogItem[];
  onCreated: (createdDate: string) => void;
  initialUserId?: string;
  initialOpen?: boolean;
  allowDateSelection?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [customerKind, setCustomerKind] = useState<"registered" | "guest">("registered");
  const [userId, setUserId] = useState(initialUserId ?? "");
  const [bookingDate, setBookingDate] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState(users.find((user) => user.id === initialUserId)?.phone ?? "");
  const [phoneCountry, setPhoneCountry] = useState<"IL" | "FR">("IL");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [optionIds, setOptionIds] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [hours, setHours] = useState<string[]>([]);
  const [loadingHours, setLoadingHours] = useState(false);
  const [availabilityRevision, setAvailabilityRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const selectedDate = allowDateSelection ? bookingDate : date;

  useEffect(() => {
    if (!open || !selectedDate || serviceIds.length === 0) return;
    const controller = new AbortController();
    const load = async () => {
      setLoadingHours(true);
      setTime("");
      setHours([]);
      try {
        const response = await fetch("/api/search-time", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dateStore: selectedDate, prestaLength: serviceIds.length }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const result: { availableHours: string[] } = await response.json();
        setHours(result.availableHours);
      } catch {
        if (!controller.signal.aborted) toast.error("Impossible de charger les heures disponibles");
      } finally {
        if (!controller.signal.aborted) setLoadingHours(false);
      }
    };
    load();
    return () => controller.abort();
  }, [open, selectedDate, serviceIds, availabilityRevision]);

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
    if (!selectedDate || !time || serviceIds.length === 0) {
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
        if (response.status === 409) setAvailabilityRevision((revision) => revision + 1);
        return;
      }
      toast.success("Rendez-vous créé");
      setOpen(false);
      setTime("");
      setServiceIds([]);
      setOptionIds([]);
      setMessage("");
      setUserId(initialUserId ?? "");
      setUserQuery("");
      setName("");
      setEmail("");
      setPhone(users.find((user) => user.id === initialUserId)?.phone ?? "");
      setBookingDate("");
      setCustomerKind("registered");
      onCreated(selectedDate);
    } catch {
      toast.error("Impossible de créer le rendez-vous");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-white/70 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          <CalendarPlus className="size-3.5" aria-hidden="true" /> Nouveau RDV
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] gap-0 overflow-y-auto border border-white/20 bg-[#211b1b] p-0 text-white shadow-2xl sm:max-w-2xl">
        <DialogHeader className="border-b border-white/15 bg-[#302727] px-6 py-5 pr-12">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold"><CalendarPlus className="size-5 text-amber-200" /> Nouveau rendez-vous</DialogTitle>
          <DialogDescription className="mt-1 text-sm font-medium capitalize text-white/75">{dateLabel}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-6 p-5 sm:p-6">
          {allowDateSelection && (
            <div>
              <Label htmlFor="booking-date" className="mb-2 text-white/85">Date du rendez-vous</Label>
              <Input
                id="booking-date"
                type="date"
                required
                min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" })}
                value={bookingDate}
                onChange={(event) => setBookingDate(event.target.value)}
                className="h-11 border-white/25 bg-white/10 text-white"
              />
            </div>
          )}
          <section className="space-y-4">
            <SectionTitle number="1" title="Cliente" />
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
              <button type="button" onClick={() => { setCustomerKind("registered"); setPhone(selectedUser?.phone ?? ""); }} aria-pressed={customerKind === "registered"} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${customerKind === "registered" ? "bg-white text-[#211b1b] shadow" : "text-white/80 hover:bg-white/10"}`}><UserRound className="size-4" /> Déjà inscrite</button>
              <button type="button" onClick={() => { setCustomerKind("guest"); setPhone(""); }} aria-pressed={customerKind === "guest"} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${customerKind === "guest" ? "bg-white text-[#211b1b] shadow" : "text-white/80 hover:bg-white/10"}`}><UserRoundPlus className="size-4" /> Nouvelle cliente</button>
            </div>
            {customerKind === "registered" ? (
              <div>
                <Label htmlFor="booking-search" className="mb-2 text-white/85">Rechercher par nom ou e-mail</Label>
                <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/55" /><Input id="booking-search" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder="Nom ou adresse e-mail" className="h-11 border-white/25 bg-white/10 pl-9 text-white placeholder:text-white/50" /></div>
                {selectedUser && <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-300/50 bg-emerald-300/10 px-3 py-2 text-sm"><span className="min-w-0 truncate"><Check className="mr-1 inline size-4 text-emerald-200" />{selectedUser.name} · {selectedUser.email}</span><button type="button" onClick={() => { setUserId(""); setPhone(""); }} className="shrink-0 text-xs font-semibold underline">Changer</button></div>}
                {userQuery.trim() && <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-white/20 bg-[#302727] p-1">
                  {filteredUsers.length === 0 ? <p className="p-3 text-sm text-white/70">Aucune cliente trouvée.</p> : filteredUsers.map((user) => <button key={user.id} type="button" onClick={() => { setUserId(user.id); setPhone(user.phone ?? ""); setUserQuery(""); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/15"><span className="block font-semibold">{user.name}</span><span className="text-white/70">{user.email}</span></button>)}
                </div>}
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label htmlFor="booking-name" className="mb-2 text-white/85">Nom</Label><Input id="booking-name" required value={name} onChange={(e) => setName(e.target.value)} className="h-11 border-white/25 bg-white/10 text-white" /></div>
                <div><Label htmlFor="booking-email" className="mb-2 text-white/85">E-mail</Label><Input id="booking-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 border-white/25 bg-white/10 text-white" /></div>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
              <div><Label htmlFor="booking-country" className="mb-2 text-white/85">Indicatif</Label><select id="booking-country" value={phoneCountry} onChange={(e) => setPhoneCountry(e.target.value as "IL" | "FR")} className="h-11 w-full rounded-md border border-white/25 bg-[#302727] px-3 text-white"><option value="IL">+972</option><option value="FR">+33</option></select></div>
              <div><Label htmlFor="booking-phone" className="mb-2 text-white/85">Téléphone</Label><Input id="booking-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 border-white/25 bg-white/10 text-white" /></div>
            </div>
          </section>

          <section className="space-y-3 border-t border-white/15 pt-5">
            <SectionTitle number="2" title="Prestations" />
            <p className="text-xs text-white/65">Chaque prestation occupe 2 heures.</p>
            <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
              {services.map((service) => <ChoiceCard key={service.id} item={service} checked={serviceIds.includes(service.id)} onChange={() => toggle(service.id, serviceIds, setServiceIds)} />)}
            </div>
            {options.length > 0 && <details className="rounded-xl border border-white/20 bg-white/5 p-3"><summary className="cursor-pointer text-sm font-semibold">Ajouter des options {optionIds.length > 0 && `(${optionIds.length})`}</summary><div className="mt-3 grid gap-2 sm:grid-cols-2">{options.map((option) => <ChoiceCard key={option.id} item={option} checked={optionIds.includes(option.id)} onChange={() => toggle(option.id, optionIds, setOptionIds)} />)}</div></details>}
          </section>

          <section className="space-y-3 border-t border-white/15 pt-5">
            <SectionTitle number="3" title="Heure et confirmation" />
            <Label htmlFor="booking-time" className="text-white/85">Heure de début disponible</Label>
            <select id="booking-time" required value={time} onChange={(e) => setTime(e.target.value)} disabled={serviceIds.length === 0 || loadingHours} className="h-11 w-full rounded-md border border-white/25 bg-[#302727] px-3 text-white disabled:opacity-60">
              <option value="">{loadingHours ? "Chargement…" : serviceIds.length === 0 ? "Choisir d’abord une prestation" : hours.length === 0 ? "Aucune heure disponible" : "Choisir une heure"}</option>
              {hours.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
            </select>
            <div><Label htmlFor="booking-message" className="mb-2 text-white/85">Note (facultative)</Label><Input id="booking-message" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Information utile pour ce rendez-vous" className="h-11 border-white/25 bg-white/10 text-white placeholder:text-white/50" /></div>
          </section>

          <div className="rounded-xl border border-amber-200/40 bg-amber-100/10 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-100">Récapitulatif</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-sm font-semibold capitalize">{dateLabel}{time ? ` · ${time}` : ""}</p><p className="mt-1 flex items-center gap-1 text-xs text-white/75"><Clock3 className="size-3.5" />{serviceIds.length * 2} h · {serviceIds.length} prestation{serviceIds.length > 1 ? "s" : ""}</p></div>
              <p className="text-xl font-bold tabular-nums">{total} ₪</p>
            </div>
          </div>
          <Button type="submit" disabled={saving || loadingHours || !selectedDate || serviceIds.length === 0 || !time || (customerKind === "registered" && !userId)} className="h-11 w-full bg-amber-200 font-bold text-[#211b1b] hover:bg-amber-100">{saving ? "Création…" : "Confirmer le rendez-vous"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SectionTitle({ number, title }: { number: string; title: string }) {
  return <h3 className="flex items-center gap-2 text-base font-bold"><span className="flex size-6 items-center justify-center rounded-full bg-amber-200 text-xs text-[#211b1b]">{number}</span>{title}</h3>;
}

function ChoiceCard({ item, checked, onChange }: { item: CatalogItem; checked: boolean; onChange: () => void }) {
  return <label className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-sm transition ${checked ? "border-amber-200 bg-amber-200/15" : "border-white/20 bg-white/5 hover:bg-white/10"}`}><span className="flex min-w-0 items-center gap-2"><input type="checkbox" checked={checked} onChange={onChange} className="accent-amber-200" /><span className="font-medium">{item.name}</span></span><span className="shrink-0 font-bold tabular-nums">{item.price} ₪</span></label>;
}
