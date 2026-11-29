ALTER TYPE "EmailDeliveryStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
CREATE TYPE "EmailDeliveryType" AS ENUM ('TRANSACTION_RECEIPT', 'DAILY_SUMMARY', 'MONTHLY_SUMMARY');
CREATE TYPE "EmailRecipientType" AS ENUM ('CUSTOMER', 'COMPANY', 'LEGACY');
ALTER TABLE "email_delivery_logs"
  ADD COLUMN "recipientType" "EmailRecipientType" NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "deliveryType" "EmailDeliveryType" NOT NULL DEFAULT 'TRANSACTION_RECEIPT',
  ADD COLUMN "deliveryKey" TEXT,
  ADD COLUMN "processingAt" TIMESTAMP(3),
  ADD COLUMN "lastAttemptAt" TIMESTAMP(3),
  ADD COLUMN "outcomeUnknown" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "metadata" JSONB;
CREATE UNIQUE INDEX "email_delivery_logs_deliveryKey_key" ON "email_delivery_logs"("deliveryKey");
CREATE INDEX "email_delivery_logs_deliveryType_status_createdAt_idx" ON "email_delivery_logs"("deliveryType", "status", "createdAt");
