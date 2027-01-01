"use client";

import { CheckCircle2, Clock3 } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  amount,
  bookingMethods,
  categories,
  methods,
  todayLocal,
  type Accounting,
  type ExpenseRow,
} from "@/lib/accounting/ledger";

import { frenchNames } from "@/lib/booking/appointment-pricing";
import { money } from "@/lib/booking/revenue";

export type BookingEntry = {
  id: string;
  customerName: string;
  date: string;
  startTime: string;
  services: string[];
  options: string[];
  amountMinor: number;
  accounting: Accounting | null;
  missing?: boolean;
};
export type Catalog = { services: string[]; options: string[] };
type Props = { journalTrigger?: React.ReactElement } & (
  | {
      booking: BookingEntry;
      catalog: Catalog;
      inline?: boolean;
      onSaved?: () => void;
    }
  | { expense?: ExpenseRow }
);

const field =
  "mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-xl border border-[#d4c5bc] bg-white px-3 py-2 text-base font-medium";
const action =
  "min-h-10 rounded-full bg-[#674c41] px-4 py-2 text-sm font-bold text-white hover:bg-[#50392f] disabled:opacity-60";

function Choices({
  label,
  name,
  values,
  selected,
}: {
  label: string;
  name: string;
  values: string[];
  selected: string[];
}) {
  return (
    <fieldset>
      <legend className="mb-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {[...new Set([...selected, ...values])].map((value) => (
          <label
            key={value}
            className="flex min-h-10 max-w-full cursor-pointer items-center gap-2 rounded-xl border border-[#d7c9bf] px-3 py-2 font-medium wrap-anywhere has-checked:bg-[#e9dacf]"
          >
            <input
              className="size-4 shrink-0 accent-[#674c41]"
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={selected.includes(value)}
            />
            {value}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function JournalPayment({
  record,
  paid,
  setPaid,
  today,
}: {
  record: Accounting | null;
  paid: boolean;
  setPaid: (paid: boolean) => void;
  today: string;
}) {
  const [method, setMethod] = useState(record?.method ?? "");
  // Keep historical payment methods available when editing a receipt.
  const choices = new Set<string>(bookingMethods);
  if (record?.method) choices.add(record.method);
  return (
    <div className="grid min-w-0 gap-4 rounded-2xl bg-white p-3 sm:p-4">
      <fieldset>
        <legend className="mb-2">Paiement</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f5f0ec] p-1">
          {[false, true].map((value) => {
            const Icon = value ? CheckCircle2 : Clock3;
            return (
              <label
                key={String(value)}
                className={
                  "flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm has-focus-visible:ring-2 " +
                  (value
                    ? "has-checked:bg-[#235b49] has-checked:text-white"
                    : "has-checked:bg-white has-checked:shadow-sm")
                }
              >
                <input
                  type="radio"
                  name="paymentState"
                  className="sr-only"
                  checked={paid === value}
                  onChange={() => setPaid(value)}
                />
                <Icon size={16} aria-hidden />
                {value ? "Encaissé" : "Non payé"}
              </label>
            );
          })}
        </div>
        {!paid && (
          <p
            className="mt-2 text-xs font-normal leading-5 text-[#74594d]"
            role="status"
          >
            {record?.paidOn
              ? "En enregistrant, tu retireras ce paiement des encaissements."
              : "Sélectionne « Encaissé » une fois le paiement reçu."}
          </p>
        )}
      </fieldset>
      <fieldset>
        <legend className="mb-2">
          Mode de paiement
          {!paid && <span className="font-normal"> (facultatif)</span>}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {[...choices].map((value) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-[#ded2c9] px-1 has-checked:border-[#604439] has-checked:bg-[#604439] has-checked:text-white has-focus-visible:ring-2"
            >
              <input
                type="radio"
                className="sr-only"
                name="method"
                value={value}
                required={paid}
                checked={method === value}
                onChange={() => setMethod(value)}
              />
              {value}
            </label>
          ))}
        </div>
        {!paid && method && (
          <button
            type="button"
            className="mt-2 min-h-9 text-xs underline"
            onClick={() => setMethod("")}
          >
            Effacer le mode de paiement
          </button>
        )}
      </fieldset>
      <label hidden={!paid}>
        Date d’encaissement
        <input
          className={field}
          type="date"
          name="paidOn"
          disabled={!paid}
          required={paid}
          max={today}
          defaultValue={record?.paidOn?.slice(0, 10) ?? today}
        />
      </label>
    </div>
  );
}

function BookingFields({
  journal,
  booking,
  catalog,
}: {
  journal: boolean;
  booking: BookingEntry;
  catalog: Catalog;
}) {
  const record = booking.accounting;
  const discount = record?.discountMinor ?? 0;
  const [gross, setGross] = useState(
    booking.missing && !record
      ? ""
      : String(((record?.amountMinor ?? booking.amountMinor) + discount) / 100),
  );
  const [promo, setPromo] = useState(discount ? String(discount / 100) : "");
  const total = amount.safeParse(gross);
  const reduction = amount.safeParse(promo || "0");
  const net =
    total.success && reduction.success ? total.data - reduction.data : null;
  const choices = (
    <>
      <Choices
        name="services"
        label="Prestations"
        selected={frenchNames(
          record?.services ?? booking.services,
          "prestations",
        )}
        values={frenchNames(catalog.services, "prestations")}
      />
      <Choices
        name="options"
        label="Options"
        selected={frenchNames(record?.options ?? booking.options, "options")}
        values={frenchNames(catalog.options, "options")}
      />
    </>
  );
  return (
    <>
      {journal ? (
        <details className="rounded-xl border border-[#ded2c9] px-3">
          <summary className="cursor-pointer py-3">
            Prestations et options
          </summary>
          <div className="grid gap-3 pb-3">{choices}</div>
        </details>
      ) : (
        choices
      )}
      <div className="grid grid-cols-2 gap-3">
        <label>
          Total (₪)
          <input
            className={field}
            name="amount"
            inputMode="decimal"
            required
            value={gross}
            onChange={(e) => setGross(e.target.value)}
          />
        </label>
        <label>
          Promo (₪)
          <input
            className={field}
            name="discount"
            inputMode="decimal"
            placeholder="0"
            value={promo}
            onChange={(e) => setPromo(e.target.value)}
          />
        </label>
      </div>
      {net !== null && net < 0 ? (
        <p role="alert" className="text-red-800">
          La promo dépasse le total.
        </p>
      ) : (
        <output
          className={
            journal
              ? "flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#604439] px-4 py-3 text-white [&_strong]:text-xl"
              : "flex flex-wrap justify-between gap-2"
          }
        >
          {journal ? "Montant net" : "Après promo"}
          <strong>{net === null ? "—" : money.format(net / 100)}</strong>
        </output>
      )}
    </>
  );
}

export function AccountingEditor(props: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const booking = "booking" in props ? props.booking : undefined;
  const inline = "inline" in props && props.inline;
  const expense = "expense" in props ? props.expense : undefined;
  const record = booking?.accounting;
  const [paid, setPaid] = useState(!!record?.paidOn);
  const today = todayLocal();
  const title = booking
    ? "Modifier la compta"
    : expense
      ? "Modifier la dépense"
      : "Ajouter une dépense";

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const total = amount.safeParse(form.get("amount"));
    const promo = amount.safeParse(form.get("discount") || "0");
    if (!total.success || !promo.success || promo.data > total.data) {
      setError("Vérifie les montants en ₪, avec deux décimales maximum.");
      return;
    }
    setSaving(true);
    setError("");
    const common = {
      amountMinor: form.get("amount"),
      method: form.get("method") || null,
    };
    const data = booking
      ? {
          ...common,
          kind: "appointment",
          id: booking.id,
          version: record?.version ?? 0,
          discountMinor: form.get("discount") || "0",
          paidOn: paid ? form.get("paidOn") : null,
          services: form.getAll("services"),
          options: form.getAll("options"),
          note: inline ? (record?.note ?? "") : form.get("note"),
        }
      : {
          ...common,
          kind: "expense",
          id: expense?.id ?? null,
          version: expense?.version ?? 0,
          category: form.get("category"),
          description: form.get("description"),
          spentOn: form.get("spentOn"),
          voided: form.has("voided"),
        };
    try {
      const response = await fetch("/api/dashboard/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        setError((await response.json()).error || "Enregistrement impossible.");
        return;
      }
      if (inline) element.closest("details")?.removeAttribute("open");
      setOpen(false);
      toast.success("Compta enregistrée");
      if ("onSaved" in props && props.onSaved) props.onSaved();
      else router.refresh();
    } catch {
      setError(
        "Vérifie ta connexion puis recharge la page avant de réessayer.",
      );
    } finally {
      setSaving(false);
    }
  }

  const journalBooking = booking && props.journalTrigger;
  const saveLabel = !journalBooking
    ? "Enregistrer"
    : paid
      ? record?.paidOn
        ? "Enregistrer le paiement"
        : "Confirmer l’encaissement"
      : record?.paidOn
        ? "Retirer l’encaissement"
        : "Enregistrer sans encaisser";
  const editor = (
    <form
      onSubmit={save}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 text-sm font-semibold"
    >
      {"booking" in props ? (
        <BookingFields
          journal={!!props.journalTrigger}
          booking={props.booking}
          catalog={props.catalog}
        />
      ) : (
        <label>
          Montant (₪)
          <input
            className={field}
            name="amount"
            inputMode="decimal"
            required
            defaultValue={expense ? expense.amountMinor / 100 : ""}
          />
        </label>
      )}
      {booking ? (
        <>
          {props.journalTrigger ? (
            <JournalPayment
              record={booking.accounting}
              paid={paid}
              setPaid={setPaid}
              today={today}
            />
          ) : (
            <>
              <label>
                Mode de paiement
                <select
                  className={field}
                  name="method"
                  required={paid}
                  defaultValue={record?.method ?? ""}
                >
                  <option value="">À préciser</option>
                  {record?.method &&
                    !bookingMethods.some((m) => m === record.method) && (
                      <option value={record.method}>
                        {record.method} (ancien)
                      </option>
                    )}
                  {bookingMethods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-5 accent-[#674c41]"
                  checked={paid}
                  onChange={(event) => setPaid(event.target.checked)}
                />
                Encaissé
              </label>
              {paid && (
                <label>
                  Date d’encaissement
                  <input
                    className={field}
                    type="date"
                    name="paidOn"
                    required
                    max={today}
                    defaultValue={record?.paidOn?.slice(0, 10) ?? today}
                  />
                </label>
              )}
            </>
          )}
          {!inline && (
            <details className="rounded-xl border border-[#d4c5bc] p-3">
              <summary className="cursor-pointer">Note privée</summary>
              <textarea
                aria-label="Note privée"
                className={field}
                name="note"
                maxLength={1000}
                defaultValue={record?.note}
              />
            </details>
          )}
        </>
      ) : (
        <>
          <label>
            Date de paiement
            <input
              className={field}
              type="date"
              name="spentOn"
              required
              max={today}
              defaultValue={expense?.spentOn ?? today}
            />
          </label>
          <label>
            Catégorie
            <select
              className={field}
              name="category"
              defaultValue={expense?.category}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Libellé
            <input
              className={field}
              name="description"
              maxLength={300}
              required
              defaultValue={expense?.description}
            />
          </label>
          {expense && (
            <label>
              <input
                type="checkbox"
                name="voided"
                defaultChecked={expense.voided}
              />{" "}
              Annuler cette dépense et l’exclure des totaux
            </label>
          )}
          <label>
            Moyen de paiement
            <select
              className={field}
              name="method"
              required
              defaultValue={expense?.method ?? ""}
            >
              <option value="">À préciser</option>
              {methods.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <button
        className={journalBooking ? action + " min-h-12" : action}
        disabled={saving}
      >
        {saving ? "Enregistrement…" : saveLabel}
      </button>
    </form>
  );
  if (inline) return editor;
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (saving) return;
        setOpen(value);
        setPaid(!!record?.paidOn);
        setError("");
      }}
    >
      {props.journalTrigger ? (
        <DialogTrigger asChild>{props.journalTrigger}</DialogTrigger>
      ) : (
        <DialogTrigger
          className={
            booking
              ? `${action} max-sm:mx-auto max-sm:block max-sm:min-h-11 max-sm:w-[90%]`
              : action
          }
        >
          {title}
        </DialogTrigger>
      )}
      <DialogContent
        className={
          props.journalTrigger
            ? "w-full max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain rounded-3xl bg-[#f8f3ef] p-5 font-sans text-[#49352d] max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] max-sm:data-open:slide-in-from-bottom max-sm:data-closed:slide-out-to-bottom"
            : "w-[90vw] max-w-none max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-3xl bg-[#f8f3ef] p-5 font-sans text-[#49352d]"
        }
      >
        <div className="pr-6">
          <DialogTitle className="wrap-anywhere">
            {journalBooking ? booking.customerName : title}
          </DialogTitle>
          <DialogDescription className="mt-2 text-[#674c41] wrap-anywhere">
            {booking
              ? `${journalBooking ? "" : booking.customerName + " · "}${booking.date.split("-").reverse().join("/")} à ${booking.startTime}. Privé, sans modification de la réservation cliente.`
              : "Dépense réglée, déduite à la date indiquée."}
          </DialogDescription>
        </div>
        {editor}
      </DialogContent>
    </Dialog>
  );
}
