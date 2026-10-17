-- VEQARI Donate V.1
-- Billing Foundation Migration
-- REVIEW ONLY: DO NOT APPLY TO DATABASE YET.
-- Existing Authentication tables are intentionally preserved.

-- Create enums
CREATE TYPE "OrderStatus" AS ENUM (
    'PENDING',
    'PAID',
    'EXPIRED',
    'CANCELLED',
    'REFUND_PENDING',
    'REFUNDED'
);

CREATE TYPE "PaymentStatus" AS ENUM (
    'PENDING',
    'VERIFYING',
    'PAID',
    'FAILED',
    'EXPIRED',
    'REJECTED',
    'REFUND_PENDING',
    'REFUNDED'
);

CREATE TYPE "BillingDocumentType" AS ENUM (
    'NONE',
    'RECEIPT',
    'TAX_INVOICE',
    'WITHHOLDING_TAX'
);

CREATE TYPE "BillingDocumentStatus" AS ENUM (
    'REQUESTED',
    'PENDING_REVIEW',
    'ISSUED',
    'REJECTED',
    'CANCELLED'
);

CREATE TYPE "EmailDeliveryStatus" AS ENUM (
    'PENDING',
    'SENT',
    'FAILED'
);

-- Create plans
CREATE TABLE "plans" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'THB',
    "interval" TEXT NOT NULL DEFAULT 'MONTH',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "features" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- Create orders
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planName" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'THB',
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- Create payments
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'SLIP2GO',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'THB',
    "qrPayload" TEXT,
    "qrImageData" TEXT,
    "providerReference" TEXT,
    "providerTransactionId" TEXT,
    "slipReference" TEXT,
    "slipImageUrl" TEXT,
    "receiverAccount" TEXT,
    "receiverName" TEXT,
    "verifiedAmount" INTEGER,
    "verificationResponse" JSONB,
    "verificationError" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- Create billing document requests
CREATE TABLE "billing_document_requests" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentType" "BillingDocumentType" NOT NULL,
    "buyerName" TEXT NOT NULL,
    "buyerEmail" TEXT NOT NULL,
    "buyerAddress" TEXT,
    "taxId" TEXT,
    "branchCode" TEXT,
    "withholdingTaxNotes" TEXT,
    "status" "BillingDocumentStatus" NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_document_requests_pkey" PRIMARY KEY ("id")
);

-- Create issued billing documents
CREATE TABLE "billing_documents" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentType" "BillingDocumentType" NOT NULL,
    "documentNumber" TEXT,
    "status" "BillingDocumentStatus" NOT NULL DEFAULT 'REQUESTED',
    "fileUrl" TEXT,
    "recipientEmail" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3),
    "emailSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_documents_pkey" PRIMARY KEY ("id")
);

-- Create email delivery logs
CREATE TABLE "email_delivery_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "orderId" TEXT,
    "billingDocumentId" TEXT,
    "recipientEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "EmailDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "providerMessageId" TEXT,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "nextRetryAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- Unique indexes
CREATE UNIQUE INDEX "plans_code_key"
    ON "plans"("code");

CREATE UNIQUE INDEX "orders_orderNumber_key"
    ON "orders"("orderNumber");

CREATE UNIQUE INDEX "billing_document_requests_orderId_key"
    ON "billing_document_requests"("orderId");

CREATE UNIQUE INDEX "billing_documents_orderId_key"
    ON "billing_documents"("orderId");

CREATE UNIQUE INDEX "billing_documents_documentNumber_key"
    ON "billing_documents"("documentNumber");

-- Unique indexes to prevent duplicate provider transaction/slip references
CREATE UNIQUE INDEX "payments_provider_providerTransactionId_key"
    ON "payments"("provider", "providerTransactionId");

CREATE UNIQUE INDEX "payments_provider_slipReference_key"
    ON "payments"("provider", "slipReference");

-- Supporting indexes
CREATE INDEX "plans_isActive_idx"
    ON "plans"("isActive");

CREATE INDEX "orders_userId_createdAt_idx"
    ON "orders"("userId", "createdAt");

CREATE INDEX "orders_status_expiresAt_idx"
    ON "orders"("status", "expiresAt");

CREATE INDEX "payments_orderId_createdAt_idx"
    ON "payments"("orderId", "createdAt");

CREATE INDEX "payments_status_expiresAt_idx"
    ON "payments"("status", "expiresAt");

CREATE INDEX "billing_document_requests_userId_createdAt_idx"
    ON "billing_document_requests"("userId", "createdAt");

CREATE INDEX "billing_document_requests_status_idx"
    ON "billing_document_requests"("status");

CREATE INDEX "billing_documents_userId_createdAt_idx"
    ON "billing_documents"("userId", "createdAt");

CREATE INDEX "billing_documents_status_idx"
    ON "billing_documents"("status");

CREATE INDEX "email_delivery_logs_status_nextRetryAt_idx"
    ON "email_delivery_logs"("status", "nextRetryAt");

CREATE INDEX "email_delivery_logs_orderId_createdAt_idx"
    ON "email_delivery_logs"("orderId", "createdAt");

CREATE INDEX "email_delivery_logs_billingDocumentId_idx"
    ON "email_delivery_logs"("billingDocumentId");

-- Foreign keys to existing Authentication user table
ALTER TABLE "orders"
    ADD CONSTRAINT "orders_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "billing_document_requests"
    ADD CONSTRAINT "billing_document_requests_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "billing_document_requests"
    ADD CONSTRAINT "billing_document_requests_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "billing_documents"
    ADD CONSTRAINT "billing_documents_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "billing_documents"
    ADD CONSTRAINT "billing_documents_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "email_delivery_logs"
    ADD CONSTRAINT "email_delivery_logs_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "email_delivery_logs"
    ADD CONSTRAINT "email_delivery_logs_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "email_delivery_logs"
    ADD CONSTRAINT "email_delivery_logs_billingDocumentId_fkey"
    FOREIGN KEY ("billingDocumentId") REFERENCES "billing_documents"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "orders"
    ADD CONSTRAINT "orders_planId_fkey"
    FOREIGN KEY ("planId") REFERENCES "plans"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payments"
    ADD CONSTRAINT "payments_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;