ALTER TABLE "WhatsAppInboundMessage" ADD COLUMN "replyToMessageId" TEXT;
ALTER TABLE "WhatsAppOutboundMessage"
  ADD COLUMN "voicePath" TEXT,
  ADD COLUMN "voiceSize" INTEGER;
