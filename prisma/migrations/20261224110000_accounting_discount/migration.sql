-- amountMinor remains the net amount for all existing reports.
ALTER TABLE "AppointmentAccounting"
  ADD COLUMN "discountMinor" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "accounting_discount_nonnegative" CHECK ("discountMinor" >= 0);
