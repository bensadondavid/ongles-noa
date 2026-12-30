BEGIN;
CREATE TABLE "WaitlistSettings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "WaitlistSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WaitlistSettings_singleton" CHECK ("id" = 1)
);
INSERT INTO "WaitlistSettings" ("id", "enabled") VALUES (1, true);
COMMIT;
