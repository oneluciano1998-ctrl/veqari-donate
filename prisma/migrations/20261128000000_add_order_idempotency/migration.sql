-- Add request-level idempotency to billing order creation.
-- Nullable columns preserve all existing orders without backfilling or rewriting data.

ALTER TABLE "orders"
  ADD COLUMN "idempotencyKeyHash" VARCHAR(64),
  ADD COLUMN "requestFingerprint" VARCHAR(64);

CREATE UNIQUE INDEX "orders_userId_idempotencyKeyHash_key"
  ON "orders"("userId", "idempotencyKeyHash");
