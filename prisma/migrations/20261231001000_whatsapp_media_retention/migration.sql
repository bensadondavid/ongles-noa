ALTER TABLE "WhatsAppInboundMessage" ADD COLUMN "mediaStoredAt" TIMESTAMP(3);

-- Previous uploads have no storage timestamp. Give them a full retention period.
UPDATE "WhatsAppInboundMessage"
SET "mediaStoredAt" = CURRENT_TIMESTAMP
WHERE "mediaPath" IS NOT NULL AND "mediaStatus" = 'ready';
