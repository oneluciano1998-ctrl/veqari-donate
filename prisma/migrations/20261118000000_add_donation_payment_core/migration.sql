-- VEQARI Donate V.1
-- Additive Donation Payment core schema.
-- This migration does not alter or remove existing Billing tables.

CREATE TYPE "PromptPayType" AS ENUM ('PHONE', 'NATIONAL_ID', 'EWALLET');
CREATE TYPE "PaymentProfileVerificationStatus" AS ENUM ('SELF_ATTESTED', 'PROVIDER_VERIFIED', 'REJECTED');
CREATE TYPE "PaymentProfileStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');
CREATE TYPE "DonationStatus" AS ENUM ('PENDING_PAYMENT', 'VERIFYING', 'PAID', 'EXPIRED', 'REVIEW_REQUIRED', 'CANCELLED');
CREATE TYPE "DonationPaymentStatus" AS ENUM ('PENDING', 'VERIFYING', 'VERIFIED', 'FAILED', 'EXPIRED', 'REVIEW_REQUIRED');
CREATE TYPE "VerificationAttemptStatus" AS ENUM ('PROCESSING', 'VERIFIED', 'REJECTED', 'DUPLICATE', 'RETRYABLE_ERROR', 'PERMANENT_ERROR', 'UNKNOWN');
CREATE TYPE "DonationOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED');

CREATE TABLE "streamer_payment_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "promptPayType" "PromptPayType" NOT NULL,
    "promptPayCodeEncrypted" TEXT NOT NULL,
    "encryptionKeyVersion" TEXT NOT NULL,
    "promptPayCodeMasked" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "verificationStatus" "PaymentProfileVerificationStatus" NOT NULL DEFAULT 'SELF_ATTESTED',
    "status" "PaymentProfileStatus" NOT NULL DEFAULT 'ACTIVE',
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "streamer_payment_profiles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "streamer_payment_profiles_promptPayCodeMasked_check" CHECK (length("promptPayCodeMasked") > 0)
);
CREATE UNIQUE INDEX "streamer_payment_profiles_userId_key" ON "streamer_payment_profiles"("userId");
CREATE INDEX "streamer_payment_profiles_status_verificationStatus_idx"
    ON "streamer_payment_profiles"("status", "verificationStatus");
ALTER TABLE "streamer_payment_profiles"
    ADD CONSTRAINT "streamer_payment_profiles_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "donations" (
    "id" TEXT NOT NULL,
    "donationNumber" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "donationPageSettingId" TEXT NOT NULL,
    "donorName" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'THB',
    "status" "DonationStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "donations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donations_amount_check" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "donations_donationNumber_key" ON "donations"("donationNumber");
CREATE INDEX "donations_creatorId_createdAt_idx" ON "donations"("creatorId", "createdAt");
CREATE INDEX "donations_donationPageSettingId_createdAt_idx" ON "donations"("donationPageSettingId", "createdAt");
CREATE INDEX "donations_status_expiresAt_idx" ON "donations"("status", "expiresAt");
CREATE INDEX "donations_status_paidAt_idx" ON "donations"("status", "paidAt");
ALTER TABLE "donations"
    ADD CONSTRAINT "donations_creatorId_fkey"
    FOREIGN KEY ("creatorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donations"
    ADD CONSTRAINT "donations_donationPageSettingId_fkey"
    FOREIGN KEY ("donationPageSettingId") REFERENCES "donation_page_settings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "donation_payments" (
    "id" TEXT NOT NULL,
    "donationId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'SLIP2GO',
    "status" "DonationPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'THB',
    "receiverType" "PromptPayType" NOT NULL,
    "receiverAccountEncrypted" TEXT NOT NULL,
    "receiverEncryptionKeyVersion" TEXT NOT NULL,
    "receiverName" TEXT NOT NULL,
    "providerReference" TEXT,
    "providerTransactionId" TEXT,
    "slipReference" TEXT,
    "verifiedAmount" INTEGER,
    "providerPaidAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "donation_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donation_payments_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "donation_payments_verifiedAmount_check" CHECK ("verifiedAmount" IS NULL OR "verifiedAmount" >= 0)
);
CREATE UNIQUE INDEX "donation_payments_donationId_key" ON "donation_payments"("donationId");
CREATE UNIQUE INDEX "donation_payments_provider_providerTransactionId_key"
    ON "donation_payments"("provider", "providerTransactionId");
CREATE UNIQUE INDEX "donation_payments_provider_slipReference_key"
    ON "donation_payments"("provider", "slipReference");
CREATE INDEX "donation_payments_status_expiresAt_idx" ON "donation_payments"("status", "expiresAt");
CREATE INDEX "donation_payments_provider_providerReference_idx" ON "donation_payments"("provider", "providerReference");
ALTER TABLE "donation_payments"
    ADD CONSTRAINT "donation_payments_donationId_fkey"
    FOREIGN KEY ("donationId") REFERENCES "donations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "donation_slip_submissions" (
    "id" TEXT NOT NULL,
    "donationPaymentId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retentionUntil" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "donation_slip_submissions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donation_slip_submissions_fileSize_check" CHECK ("fileSize" > 0)
);
CREATE INDEX "donation_slip_submissions_donationPaymentId_uploadedAt_idx"
    ON "donation_slip_submissions"("donationPaymentId", "uploadedAt");
CREATE INDEX "donation_slip_submissions_sha256_idx" ON "donation_slip_submissions"("sha256");
CREATE INDEX "donation_slip_submissions_retentionUntil_deletedAt_idx"
    ON "donation_slip_submissions"("retentionUntil", "deletedAt");
ALTER TABLE "donation_slip_submissions"
    ADD CONSTRAINT "donation_slip_submissions_donationPaymentId_fkey"
    FOREIGN KEY ("donationPaymentId") REFERENCES "donation_payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "donation_verification_attempts" (
    "id" TEXT NOT NULL,
    "slipSubmissionId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'SLIP2GO',
    "status" "VerificationAttemptStatus" NOT NULL DEFAULT 'PROCESSING',
    "providerCode" TEXT,
    "providerReference" TEXT,
    "providerTransactionId" TEXT,
    "slipReference" TEXT,
    "verifiedAmount" INTEGER,
    "providerPaidAt" TIMESTAMP(3),
    "requestSnapshot" JSONB,
    "responseSnapshot" JSONB,
    "errorCategory" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "nextRetryAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "donation_verification_attempts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donation_verification_attempts_attemptNumber_check" CHECK ("attemptNumber" > 0),
    CONSTRAINT "donation_verification_attempts_verifiedAmount_check" CHECK ("verifiedAmount" IS NULL OR "verifiedAmount" >= 0)
);
CREATE UNIQUE INDEX "dva_slip_attempt_key"
    ON "donation_verification_attempts"("slipSubmissionId", "attemptNumber");
CREATE INDEX "donation_verification_attempts_status_nextRetryAt_idx"
    ON "donation_verification_attempts"("status", "nextRetryAt");
CREATE INDEX "dva_provider_tx_idx"
    ON "donation_verification_attempts"("provider", "providerTransactionId");
CREATE INDEX "donation_verification_attempts_slipReference_idx"
    ON "donation_verification_attempts"("slipReference");
ALTER TABLE "donation_verification_attempts"
    ADD CONSTRAINT "donation_verification_attempts_slipSubmissionId_fkey"
    FOREIGN KEY ("slipSubmissionId") REFERENCES "donation_slip_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "donation_outbox_events" (
    "id" TEXT NOT NULL,
    "donationId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "DonationOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "donation_outbox_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "donation_outbox_events_attempts_check" CHECK ("attempts" >= 0)
);
CREATE UNIQUE INDEX "donation_outbox_events_donationId_eventType_key"
    ON "donation_outbox_events"("donationId", "eventType");
CREATE INDEX "donation_outbox_events_status_nextAttemptAt_idx"
    ON "donation_outbox_events"("status", "nextAttemptAt");
ALTER TABLE "donation_outbox_events"
    ADD CONSTRAINT "donation_outbox_events_donationId_fkey"
    FOREIGN KEY ("donationId") REFERENCES "donations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
