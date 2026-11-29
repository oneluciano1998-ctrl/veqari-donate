-- Billing subscriptions and quota accounting.
-- Review before applying. This migration is intentionally not executed here.

CREATE TYPE "ProductType" AS ENUM ('SUBSCRIPTION', 'QUOTA_PACK');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED', 'REFUNDED');
CREATE TYPE "QuotaBucketType" AS ENUM ('MONTHLY', 'PURCHASED');
CREATE TYPE "QuotaOperationType" AS ENUM ('GRANT', 'CONSUME', 'REFUND', 'ADJUSTMENT', 'RESET');
CREATE TYPE "QuotaOperationStatus" AS ENUM ('COMPLETED', 'FAILED');
CREATE TYPE "QuotaLedgerType" AS ENUM ('GRANT', 'CONSUME', 'REFUND', 'ADJUSTMENT', 'EXPIRE');

ALTER TABLE "plans"
  ADD COLUMN "productType" "ProductType" NOT NULL DEFAULT 'SUBSCRIPTION',
  ADD COLUMN "monthlyQuota" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "quotaAmount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "durationMonths" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "orders"
  ADD COLUMN "productType" "ProductType" NOT NULL DEFAULT 'SUBSCRIPTION',
  ADD COLUMN "monthlyQuotaSnapshot" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "quotaAmountSnapshot" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "durationMonthsSnapshot" INTEGER NOT NULL DEFAULT 1;

-- Keep the approved subscription catalog and quota packs available after migration.
-- Existing Plan IDs are preserved when their code already exists.
INSERT INTO "plans"
  ("id", "code", "name", "description", "price", "currency", "interval",
   "isActive", "features", "productType", "monthlyQuota", "quotaAmount",
   "durationMonths", "createdAt", "updatedAt")
VALUES
  ('plan-free', 'FREE', 'FREE', 'แพ็กเกจเริ่มต้นสำหรับครีเอเตอร์', 0, 'THB', 'MONTH',
   TRUE, '["ตรวจสลิปอัตโนมัติ 20 ครั้ง/เดือน"]'::jsonb, 'SUBSCRIPTION', 20, 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('plan-creator', 'CREATOR', 'CREATOR', 'แพ็กเกจสำหรับครีเอเตอร์', 69, 'THB', 'MONTH',
   TRUE, '["ตรวจสลิปอัตโนมัติ 100 ครั้ง/เดือน"]'::jsonb, 'SUBSCRIPTION', 100, 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('plan-creator-plus', 'CREATOR_PLUS', 'CREATOR PLUS', 'แพ็กเกจสำหรับครีเอเตอร์ที่ต้องการโควตามากขึ้น', 99, 'THB', 'MONTH',
   TRUE, '["ตรวจสลิปอัตโนมัติ 150 ครั้ง/เดือน"]'::jsonb, 'SUBSCRIPTION', 150, 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('quota-pack-100', 'QUOTA_100', 'โควตา 100 ครั้ง', 'โควตาตรวจสลิปอัตโนมัติเพิ่มเติม 100 ครั้ง', 49, 'THB', 'ONCE',
   TRUE, '["โควตาไม่มีวันหมดอายุ", "ใช้หลังโควตารายเดือน"]'::jsonb, 'QUOTA_PACK', 0, 100, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('quota-pack-300', 'QUOTA_300', 'โควตา 300 ครั้ง', 'โควตาตรวจสลิปอัตโนมัติเพิ่มเติม 300 ครั้ง', 99, 'THB', 'ONCE',
   TRUE, '["โควตาไม่มีวันหมดอายุ", "ใช้หลังโควตารายเดือน"]'::jsonb, 'QUOTA_PACK', 0, 300, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('quota-pack-500', 'QUOTA_500', 'โควตา 500 ครั้ง', 'โควตาตรวจสลิปอัตโนมัติเพิ่มเติม 500 ครั้ง', 149, 'THB', 'ONCE',
   TRUE, '["โควตาไม่มีวันหมดอายุ", "ใช้หลังโควตารายเดือน"]'::jsonb, 'QUOTA_PACK', 0, 500, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('quota-pack-1000', 'QUOTA_1000', 'โควตา 1,000 ครั้ง', 'โควตาตรวจสลิปอัตโนมัติเพิ่มเติม 1,000 ครั้ง', 269, 'THB', 'ONCE',
   TRUE, '["โควตาไม่มีวันหมดอายุ", "ใช้หลังโควตารายเดือน"]'::jsonb, 'QUOTA_PACK', 0, 1000, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "price" = EXCLUDED."price",
  "currency" = EXCLUDED."currency",
  "interval" = EXCLUDED."interval",
  "isActive" = EXCLUDED."isActive",
  "features" = EXCLUDED."features",
  "productType" = EXCLUDED."productType",
  "monthlyQuota" = EXCLUDED."monthlyQuota",
  "quotaAmount" = EXCLUDED."quotaAmount",
  "durationMonths" = EXCLUDED."durationMonths",
  "updatedAt" = CURRENT_TIMESTAMP;

-- Preserve correct product terms on orders that were still pending at migration time.
UPDATE "orders" AS o
SET
  "productType" = p."productType",
  "monthlyQuotaSnapshot" = p."monthlyQuota",
  "quotaAmountSnapshot" = p."quotaAmount",
  "durationMonthsSnapshot" = p."durationMonths"
FROM "plans" AS p
WHERE o."planId" = p."id"
  AND o."status" = 'PENDING';

CREATE TABLE "subscriptions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "sourceOrderId" TEXT NOT NULL,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quota_buckets" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "subscriptionId" TEXT,
  "sourceOrderId" TEXT,
  "type" "QuotaBucketType" NOT NULL,
  "grantKey" TEXT NOT NULL,
  "periodKey" TEXT,
  "grantedAmount" INTEGER NOT NULL,
  "usedAmount" INTEGER NOT NULL DEFAULT 0,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "quota_buckets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quota_operations" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "type" "QuotaOperationType" NOT NULL,
  "status" "QuotaOperationStatus" NOT NULL DEFAULT 'COMPLETED',
  "referenceType" TEXT,
  "referenceId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "quota_operations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quota_ledger" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "bucketId" TEXT NOT NULL,
  "operationId" TEXT NOT NULL,
  "type" "QuotaLedgerType" NOT NULL,
  "amount" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "referenceType" TEXT,
  "referenceId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quota_ledger_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "plans"
  ADD CONSTRAINT "plans_quota_configuration_check"
  CHECK (
    ("productType" = 'SUBSCRIPTION' AND "monthlyQuota" >= 0 AND "quotaAmount" = 0 AND "durationMonths" BETWEEN 1 AND 24)
    OR
    ("productType" = 'QUOTA_PACK' AND "monthlyQuota" = 0 AND "quotaAmount" > 0 AND "durationMonths" = 1)
  );

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_quota_snapshot_check"
  CHECK (
    ("monthlyQuotaSnapshot" >= 0)
    AND ("quotaAmountSnapshot" >= 0)
    AND ("durationMonthsSnapshot" BETWEEN 1 AND 24)
    AND (
      ("productType" = 'SUBSCRIPTION' AND "quotaAmountSnapshot" = 0)
      OR
      ("productType" = 'QUOTA_PACK' AND "monthlyQuotaSnapshot" = 0 AND "quotaAmountSnapshot" > 0)
    )
  );

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_valid_period_check"
  CHECK ("endsAt" > "startsAt");

ALTER TABLE "quota_buckets"
  ADD CONSTRAINT "quota_buckets_amount_check"
  CHECK ("grantedAmount" > 0 AND "usedAmount" >= 0 AND "usedAmount" <= "grantedAmount");

ALTER TABLE "quota_ledger"
  ADD CONSTRAINT "quota_ledger_balance_check"
  CHECK ("balanceAfter" >= 0);

CREATE UNIQUE INDEX "subscriptions_sourceOrderId_key" ON "subscriptions"("sourceOrderId");
CREATE INDEX "subscriptions_userId_status_endsAt_idx" ON "subscriptions"("userId", "status", "endsAt");
CREATE INDEX "subscriptions_planId_idx" ON "subscriptions"("planId");

CREATE UNIQUE INDEX "quota_buckets_grantKey_key" ON "quota_buckets"("grantKey");
CREATE INDEX "quota_buckets_userId_type_expiresAt_idx" ON "quota_buckets"("userId", "type", "expiresAt");
CREATE INDEX "quota_buckets_subscriptionId_idx" ON "quota_buckets"("subscriptionId");
CREATE INDEX "quota_buckets_sourceOrderId_idx" ON "quota_buckets"("sourceOrderId");

CREATE UNIQUE INDEX "quota_operations_idempotencyKey_key" ON "quota_operations"("idempotencyKey");
CREATE INDEX "quota_operations_userId_createdAt_idx" ON "quota_operations"("userId", "createdAt");
CREATE INDEX "quota_operations_referenceType_referenceId_idx" ON "quota_operations"("referenceType", "referenceId");

CREATE UNIQUE INDEX "quota_ledger_operationId_bucketId_type_key" ON "quota_ledger"("operationId", "bucketId", "type");
CREATE INDEX "quota_ledger_userId_createdAt_idx" ON "quota_ledger"("userId", "createdAt");
CREATE INDEX "quota_ledger_bucketId_createdAt_idx" ON "quota_ledger"("bucketId", "createdAt");
CREATE INDEX "quota_ledger_referenceType_referenceId_idx" ON "quota_ledger"("referenceType", "referenceId");

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_sourceOrderId_fkey"
  FOREIGN KEY ("sourceOrderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "quota_buckets"
  ADD CONSTRAINT "quota_buckets_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quota_buckets"
  ADD CONSTRAINT "quota_buckets_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quota_buckets"
  ADD CONSTRAINT "quota_buckets_sourceOrderId_fkey"
  FOREIGN KEY ("sourceOrderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "quota_operations"
  ADD CONSTRAINT "quota_operations_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "quota_ledger"
  ADD CONSTRAINT "quota_ledger_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quota_ledger"
  ADD CONSTRAINT "quota_ledger_bucketId_fkey"
  FOREIGN KEY ("bucketId") REFERENCES "quota_buckets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quota_ledger"
  ADD CONSTRAINT "quota_ledger_operationId_fkey"
  FOREIGN KEY ("operationId") REFERENCES "quota_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
