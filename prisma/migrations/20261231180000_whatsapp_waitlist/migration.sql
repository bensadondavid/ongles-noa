-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestedDate" DATE NOT NULL,
    "earliestMin" INTEGER NOT NULL,
    "latestEndMin" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "phone" TEXT NOT NULL,
    "locale" "Locale" NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "slotMessageId" TEXT,
    "slotFailedAt" TIMESTAMP(3),
    "offeredMin" INTEGER,
    "warningMessageId" TEXT,
    "warningFailedAt" TIMESTAMP(3),
    "slotClaimedAt" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3),
    "warningDueAt" TIMESTAMP(3) NOT NULL,
    "warningClaimedAt" TIMESTAMP(3),
    "warnedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_slotMessageId_key" ON "WaitlistEntry"("slotMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_warningMessageId_key" ON "WaitlistEntry"("warningMessageId");

-- CreateIndex
CREATE INDEX "WaitlistEntry_warningDueAt_warningClaimedAt_idx" ON "WaitlistEntry"("warningDueAt", "warningClaimedAt");

-- CreateIndex
CREATE INDEX "WaitlistEntry_requestedDate_revokedAt_notifiedAt_idx" ON "WaitlistEntry"("requestedDate", "revokedAt", "notifiedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_userId_requestedDate_key" ON "WaitlistEntry"("userId", "requestedDate");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistEntry_phone_requestedDate_key" ON "WaitlistEntry"("phone", "requestedDate");

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only windows that can contain the requested visit are valid.
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_window_check"
CHECK ("earliestMin" >= 0 AND "latestEndMin" <= 1440 AND "durationMin" > 0
    AND "durationMin" <= "latestEndMin" - "earliestMin");
