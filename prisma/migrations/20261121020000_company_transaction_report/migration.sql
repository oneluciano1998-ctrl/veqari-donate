-- Add a separate internal company transaction report delivery type.
-- Allow the company recipient to be resolved by the worker so missing email
-- configuration can never roll back a successful payment transaction.
ALTER TYPE "EmailDeliveryType" ADD VALUE IF NOT EXISTS 'COMPANY_TRANSACTION_REPORT';

ALTER TABLE "email_delivery_logs"
  ALTER COLUMN "recipientEmail" DROP NOT NULL;
