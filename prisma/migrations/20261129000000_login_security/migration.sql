-- VEQARI Donate: Login Security
-- Creates account-level lockout state and security event history.
-- This migration is intentionally not applied automatically.

CREATE TABLE "login_security_state" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "failedAttemptCount" INTEGER NOT NULL DEFAULT 0,
    "lockoutLevel" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastFailedAt" TIMESTAMP(3),
    "lastSuccessfulLoginAt" TIMESTAMP(3),
    "reservationToken" VARCHAR(36),
    "reservationExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "login_security_state_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "login_security_state_userId_key"
    ON "login_security_state"("userId");

ALTER TABLE "login_security_state"
    ADD CONSTRAINT "login_security_state_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "login_security_event" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "eventType" VARCHAR(40) NOT NULL,
    "ipAddress" VARCHAR(45),
    "userAgent" VARCHAR(512),
    "attemptCount" INTEGER,
    "lockoutLevel" INTEGER,
    "lockoutDurationSeconds" INTEGER,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_security_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "login_security_event_userId_createdAt_idx"
    ON "login_security_event"("userId", "createdAt");

CREATE INDEX "login_security_event_eventType_createdAt_idx"
    ON "login_security_event"("eventType", "createdAt");

ALTER TABLE "login_security_event"
    ADD CONSTRAINT "login_security_event_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "user"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
