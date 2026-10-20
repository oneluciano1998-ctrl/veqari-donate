-- Persist opt-in FREE entitlement claims and rolling inactivity activity.
-- This migration is intentionally not executed here.

CREATE TABLE "free_entitlements" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "lastActivityAt" TIMESTAMP(3) NOT NULL,
  "quotaPerCycle" INTEGER NOT NULL,
  "endedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "free_entitlements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "free_entitlements_quotaPerCycle_check" CHECK ("quotaPerCycle" > 0)
);

CREATE INDEX "free_entitlements_userId_endedAt_startedAt_idx"
ON "free_entitlements"("userId", "endedAt", "startedAt");

ALTER TABLE "free_entitlements"
ADD CONSTRAINT "free_entitlements_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "user"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
