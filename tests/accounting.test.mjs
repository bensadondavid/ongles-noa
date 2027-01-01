import {
  bookingDays,
  paymentStatus,
  receiptDays,
} from "../app/dashboard/revenue/presentation.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bookingMethods,
  csv,
  entrySchema,
  summarize,
} from "../lib/accounting/ledger.ts";

const entry = {
  kind: "appointment",
  id: "abc",
  version: 0,
  amountMinor: "120,05",
  services: ["Pose"],
  options: [],
  method: null,
  paidOn: null,
  note: "",
};

test("editing services never reprices the amount and zero is a valid override", () => {
  assert.equal(entrySchema.parse(entry).amountMinor, 12005);
  assert.equal(
    entrySchema.parse({ ...entry, services: [], options: ["Test"] })
      .amountMinor,
    12005,
  );
  assert.equal(
    entrySchema.parse({ ...entry, amountMinor: "0" }).amountMinor,
    0,
  );
  for (const amountMinor of ["-2", "1.005", "", "100000000", "1e3", "NaN"]) {
    assert.equal(
      entrySchema.safeParse({ ...entry, amountMinor }).success,
      false,
    );
  }
});

test("receipts require a method and an actual business date", () => {
  const payment = { ...entry, paidOn: "2025-12-01", method: "Bit" };
  assert.ok(entrySchema.safeParse(payment).success);
  for (const data of [
    { method: null },
    { paidOn: "2025-02-30" },
    { paidOn: "2999-01-01" },
    { version: -1 },
  ]) {
    assert.equal(entrySchema.safeParse({ ...payment, ...data }).success, false);
  }
});

test("only paid expenses with a positive amount can be created", () => {
  const expense = {
    kind: "expense",
    id: null,
    version: 0,
    voided: false,
    amountMinor: "4.2",
    method: "Carte",
    category: "Matériel",
    description: "Lampe",
    spentOn: "2025-01-01",
  };
  assert.equal(entrySchema.parse(expense).amountMinor, 420);
  for (const data of [
    { amountMinor: "0" },
    { voided: true },
    { method: null },
    { description: " " },
  ]) {
    assert.equal(entrySchema.safeParse({ ...expense, ...data }).success, false);
  }
});

test("cash balances use integer agorot and exclude voided expenses", () => {
  const summary = summarize(
    [
      { amountMinor: 12005, method: "Bit" },
      { amountMinor: 15, method: "Bit" },
      { amountMinor: 10, method: "Carte" },
    ],
    [
      { amountMinor: 5000, voided: false },
      { amountMinor: 900, voided: true },
    ],
  );
  assert.equal(summary.received, 12030);
  assert.equal(summary.byMethod.get("Bit"), 12020);
  assert.equal(summary.spent, 5000);
  assert.equal(summary.balance, 7030);
});

test("CSV preserves French text, quotes delimiters and escapes formula prefixes", () => {
  assert.equal(
    csv([['A;"B"', " =1+2", "Été"]]),
    '\uFEFF"A;""B""";"\' =1+2";"Été"',
  );
});

test("fixed discounts are deducted once in agorot and cannot exceed the gross amount", () => {
  const discounted = entrySchema.parse({ ...entry, discountMinor: "20,10" });
  assert.equal(discounted.amountMinor, 9995);
  assert.equal(discounted.discountMinor, 2010);
  assert.equal(discounted.amountMinor + discounted.discountMinor, 12005);
  assert.equal(
    entrySchema.parse({ ...entry, discountMinor: "120.05" }).amountMinor,
    0,
  );
  for (const discountMinor of ["-1", "120.06", "20%", "0.001"]) {
    assert.equal(
      entrySchema.safeParse({ ...entry, discountMinor }).success,
      false,
    );
  }
});

test("booking payment methods support both pending and collected payments", () => {
  assert.deepEqual(bookingMethods, ["Espèces", "Bit", "Revolut", "Virement"]);
  for (const method of bookingMethods) {
    for (const paidOn of [null, "2025-12-01"]) {
      const saved = entrySchema.parse({ ...entry, method, paidOn });
      assert.equal(saved.method, method);
      assert.equal(saved.paidOn, paidOn);
    }
  }
});

test("journal labels distinguish forecasts from unreviewed past visits", () => {
  assert.equal(paymentStatus(false, false, false), "À venir");
  assert.equal(paymentStatus(false, false, true), "À venir");
  assert.equal(paymentStatus(false, true, false), "À vérifier");
  assert.equal(paymentStatus(false, true, true), "En attente");
  assert.equal(paymentStatus(true, false, true), "Encaissé");
});

test("journal search runs before pagination and preserves appointment order", () => {
  const entries = [
    { date: "2026-12-03", customerName: "Léa" },
    { date: "2026-12-02", customerName: "Sarah A" },
    { date: "2026-12-02", customerName: "Sarah B" },
    { date: "2026-12-01", customerName: "Sarah C" },
  ];
  assert.deepEqual(bookingDays(entries, " SARAH ", 2), {
    count: 3,
    groups: [["2026-12-02", entries.slice(1, 3)]],
  });
  assert.equal(bookingDays(entries, "", 20).groups.length, 3);
});

test("receipt totals follow payment dates even for earlier appointments", () => {
  const receipts = [
    { date: "2027-01-02", appointmentDate: "2026-12-31", amountMinor: 12050 },
    { date: "2027-01-02", appointmentDate: "2027-01-02", amountMinor: 10000 },
    { date: "2027-01-01", appointmentDate: "2026-12-31", amountMinor: 2000 },
  ];
  assert.deepEqual(receiptDays(receipts), [
    { date: "2027-01-02", total: 22050, receipts: receipts.slice(0, 2) },
    { date: "2027-01-01", total: 2000, receipts: receipts.slice(2) },
  ]);
  assert.deepEqual(receiptDays([]), []);
});
