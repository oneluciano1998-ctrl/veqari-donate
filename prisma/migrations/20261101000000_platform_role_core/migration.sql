BEGIN;

CREATE TYPE "PlatformRole" AS ENUM ('OWNER', 'ADMIN', 'CREATOR');
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "AuditActorType" AS ENUM ('USER', 'DBA', 'SYSTEM');
CREATE TYPE "AuditResult" AS ENUM ('SUCCESS', 'FAILURE');
CREATE TYPE "AuditValue" AS ENUM ('OWNER', 'ADMIN', 'CREATOR', 'ACTIVE', 'SUSPENDED');

ALTER TABLE "user"
ADD COLUMN "role" "PlatformRole" NOT NULL DEFAULT 'CREATOR',
ADD COLUMN "accountStatus" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "suspendedAt" TIMESTAMP(3),
ADD COLUMN "suspendedByUserId" TEXT;

CREATE TABLE "audit_log" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "targetUserId" TEXT,
  "actorType" "AuditActorType" NOT NULL,
  "action" TEXT NOT NULL,
  "previousValue" "AuditValue",
  "newValue" "AuditValue",
  "reason" TEXT,
  "result" "AuditResult" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requestId" TEXT,
  "approvedChangeReference" TEXT,
  CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "audit_log_actorId_createdAt_idx"
ON "audit_log"("actorId", "createdAt");

CREATE INDEX "audit_log_targetUserId_createdAt_idx"
ON "audit_log"("targetUserId", "createdAt");

CREATE INDEX "audit_log_action_createdAt_idx"
ON "audit_log"("action", "createdAt");

CREATE FUNCTION "reject_audit_log_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
  RETURN NULL;
END;
$$;

CREATE TRIGGER "audit_log_append_only"
BEFORE UPDATE OR DELETE ON "audit_log"
FOR EACH ROW
EXECUTE FUNCTION "reject_audit_log_mutation"();

CREATE FUNCTION "reject_audit_log_truncate"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
  RETURN NULL;
END;
$$;

CREATE TRIGGER "audit_log_no_truncate"
BEFORE TRUNCATE ON "audit_log"
FOR EACH STATEMENT
EXECUTE FUNCTION "reject_audit_log_truncate"();

COMMIT;
