BEGIN;

ALTER TYPE "BillingDocumentType" ADD VALUE 'CASH_BILL';

CREATE TYPE "BillingBuyerType" AS ENUM ('INDIVIDUAL', 'COMPANY');
CREATE TYPE "BillingRevenueCategory" AS ENUM (
  'COMPANY_SUBSCRIPTION',
  'COMPANY_QUOTA_PACK',
  'PLATFORM_FEE',
  'CREATOR_DONATION'
);

ALTER TABLE "billing_document_requests"
ADD COLUMN "buyerType" "BillingBuyerType";

ALTER TABLE "billing_documents"
ADD COLUMN "revenueCategory" "BillingRevenueCategory",
ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "issuedSnapshot" JSONB,
ADD COLUMN "cancelledAt" TIMESTAMP(3),
ADD COLUMN "cancelledByUserId" TEXT,
ADD COLUMN "cancellationReason" TEXT,
ADD COLUMN "replacesDocumentId" TEXT;

DROP INDEX "billing_documents_orderId_key";

CREATE UNIQUE INDEX "billing_documents_orderId_revision_key"
ON "billing_documents"("orderId", "revision");

CREATE INDEX "billing_documents_status_issuedAt_idx"
ON "billing_documents"("status", "issuedAt");

CREATE INDEX "billing_documents_replacesDocumentId_idx"
ON "billing_documents"("replacesDocumentId");

ALTER TABLE "billing_documents"
ADD CONSTRAINT "billing_documents_replacesDocumentId_fkey"
FOREIGN KEY ("replacesDocumentId") REFERENCES "billing_documents"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "billing_company_profiles" (
  "id" TEXT NOT NULL DEFAULT 'primary',
  "legalName" TEXT NOT NULL,
  "taxId" TEXT NOT NULL,
  "branchCode" TEXT NOT NULL DEFAULT '00000',
  "address" TEXT NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "receiptsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "logoUrl" TEXT,
  "signatureImageUrl" TEXT,
  "vatRegistrationEffectiveAt" TIMESTAMP(3),
  "vatCertificateReference" TEXT,
  "vatVerifiedAt" TIMESTAMP(3),
  "updatedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "billing_company_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "billing_company_profiles_singleton_check" CHECK ("id" = 'primary')
);

CREATE TABLE "billing_document_number_counters" (
  "year" INTEGER NOT NULL,
  "lastNumber" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "billing_document_number_counters_pkey" PRIMARY KEY ("year"),
  CONSTRAINT "billing_document_number_counters_lastNumber_check" CHECK ("lastNumber" >= 0)
);

INSERT INTO "billing_document_number_counters" ("year", "lastNumber", "updatedAt")
SELECT
  split_part("documentNumber", '-', 3)::INTEGER,
  MAX(split_part("documentNumber", '-', 4)::INTEGER),
  CURRENT_TIMESTAMP
FROM "billing_documents"
WHERE "documentNumber" ~ '^VQ-RCP-[0-9]{4}-[0-9]{6,}$'
GROUP BY split_part("documentNumber", '-', 3)
ON CONFLICT ("year") DO UPDATE
SET
  "lastNumber" = GREATEST(
    "billing_document_number_counters"."lastNumber",
    EXCLUDED."lastNumber"
  ),
  "updatedAt" = EXCLUDED."updatedAt";

COMMIT;
