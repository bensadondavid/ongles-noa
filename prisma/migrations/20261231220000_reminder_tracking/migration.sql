-- Existing appointments retain their original sent timestamp.
ALTER TABLE "Appointment" ADD COLUMN "reminderTracking" JSONB;
