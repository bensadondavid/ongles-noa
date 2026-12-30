ALTER TABLE "WhatsAppInboundMessage"
  ADD COLUMN "mediaId" TEXT,
  ADD COLUMN "mediaMimeType" TEXT,
  ADD COLUMN "mediaFilename" TEXT,
  ADD COLUMN "mediaSize" INTEGER,
  ADD COLUMN "mediaPath" TEXT,
  ADD COLUMN "mediaStatus" TEXT,
  ADD COLUMN "isVoice" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "readAt" TIMESTAMP(3);

-- Only messages received after rollout should trigger unread badges.
UPDATE "WhatsAppInboundMessage" SET "readAt" = CURRENT_TIMESTAMP;
CREATE INDEX "WhatsAppInboundMessage_mediaStatus_createdAt_idx"
  ON "WhatsAppInboundMessage" ("mediaStatus", "createdAt");
