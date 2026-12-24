import { z } from "zod";

export const bookingMethods = [
  "Espèces",
  "Bit",
  "Revolut",
  "Virement",
] as const;
// Expenses and previously saved payments may use a wider set of methods.
export const methods = [
  ...bookingMethods,
  "Carte",
  "PayBox",
  "Chèque",
  "Autre",
] as const;
export const categories = [
  "Produits",
  "Matériel",
  "Loyer",
  "Charges",
  "Transport",
  "Autre",
] as const;

export function todayLocal() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
  }).format(new Date());
}

// Parse decimal text directly into agorot to avoid floating-point rounding.
export const amount = z
  .string()
  .trim()
  .regex(/^\d{1,8}([.,]\d{1,2})?$/)
  .transform((value) => {
    const [whole, fraction = ""] = value.split(/[.,]/);
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  })
  .pipe(z.number().int().max(2147483647));
const names = z.array(z.string().trim().min(1).max(200)).max(100);
const id = z.string().min(1).max(128);
const version = z.number().int().min(0).max(2147483646);
const day = z.iso
  .date()
  .refine((value) => value >= "1900-01-01" && value <= todayLocal());

export const entrySchema = z.union([
  z
    .object({
      kind: z.literal("appointment"),
      id,
      version,
      amountMinor: amount,
      discountMinor: amount.prefault("0"),
      services: names,
      options: names,
      note: z.string().trim().max(1000),
      method: z.enum(methods).nullable(),
      paidOn: day.nullable(),
    })
    .refine((row) => !row.paidOn || !!row.method)
    .refine((row) => row.discountMinor <= row.amountMinor)
    // Persist the net amount so all summaries and exports count the discount once.
    .transform((row) => ({
      ...row,
      amountMinor: row.amountMinor - row.discountMinor,
    })),
  z
    .object({
      kind: z.literal("expense"),
      id: id.nullable(),
      version,
      amountMinor: amount.refine((n) => n > 0),
      spentOn: day,
      description: z.string().trim().min(1).max(300),
      category: z.enum(categories),
      method: z.enum(methods),
      voided: z.boolean(),
    })
    .refine((row) =>
      row.id ? row.version > 0 : row.version === 0 && !row.voided,
    ),
]);

export type Accounting = {
  discountMinor: number;
  amountMinor: number;
  services: string[];
  options: string[];
  paidOn: string | null;
  method: string | null;
  note: string;
  version: number;
};
export type ExpenseRow = {
  id: string;
  amountMinor: number;
  category: string;
  description: string;
  spentOn: string;
  method: string;
  version: number;
  voided: boolean;
};

export function summarize(
  receipts: { amountMinor: number; method: string | null }[],
  expenses: Pick<ExpenseRow, "amountMinor" | "voided">[],
) {
  const byMethod = new Map<string, number>();
  let received = 0;
  for (const row of receipts) {
    const key = row.method ?? "Autre";
    byMethod.set(key, (byMethod.get(key) ?? 0) + row.amountMinor);
    received += row.amountMinor;
  }
  const spent = expenses.reduce(
    (sum, row) => sum + (row.voided ? 0 : row.amountMinor),
    0,
  );
  return { received, spent, balance: received - spent, byMethod };
}

// Quote every field and neutralize spreadsheet formulas in user-entered text.
export function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(";"),
      )
      .join("\r\n")
  );
}
