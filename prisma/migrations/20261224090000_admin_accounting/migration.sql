-- CreateTable
CREATE TABLE "AppointmentAccounting" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "services" TEXT[],
    "options" TEXT[],
    "paidOn" DATE,
    "method" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentAccounting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "spentOn" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentAccounting_appointmentId_key" ON "AppointmentAccounting"("appointmentId");

-- CreateIndex
CREATE INDEX "AppointmentAccounting_paidOn_idx" ON "AppointmentAccounting"("paidOn");

-- CreateIndex
CREATE INDEX "Expense_spentOn_idx" ON "Expense"("spentOn");

-- AddForeignKey
ALTER TABLE "AppointmentAccounting" ADD CONSTRAINT "AppointmentAccounting_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AppointmentAccounting"
  ADD CONSTRAINT "accounting_amount" CHECK ("amountMinor" >= 0),
  ADD CONSTRAINT "accounting_payment_method" CHECK ("paidOn" IS NULL OR "method" IS NOT NULL);
ALTER TABLE "Expense" ADD CONSTRAINT "expense_amount" CHECK ("amountMinor" > 0);
