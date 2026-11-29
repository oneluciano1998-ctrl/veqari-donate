import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

const ATTEMPTS_PER_LOCKOUT = 3;
const LOCKOUT_DURATIONS_SECONDS = [
  5 * 60,
  15 * 60,
  30 * 60,
  60 * 60,
  3 * 60 * 60,
  8 * 60 * 60,
] as const;

/**
 * A reservation is a short-lived lease around Better Auth's password check.
 *
 * Only the request holding the current token may commit a login result.
 * If a request stalls beyond the lease and another request takes over,
 * the stale request cannot update the account security state.
 */
export const LOGIN_ATTEMPT_RESERVATION_TTL_MS = 120_000;

export type LoginSecurityMetadata = {
  ipAddress?: string | null;
  userAgent?: string | null;
};

type LoginSecurityStateRow = {
  id: string;
  failedAttemptCount: number;
  lockoutLevel: number;
  lockedUntil: Date | null;
  reservationToken: string | null;
  reservationExpiresAt: Date | null;
};

type LoginSecurityStatus = {
  isLocked: boolean;
  lockedUntil: Date | null;
  lockoutLevel: number;
  failedAttemptCount: number;
  reservationActive: boolean;
  reservationExpiresAt: Date | null;
};

export type LoginAttemptReservation =
  | {
      status: "reserved";
      token: string;
      expiresAt: Date;
    }
  | {
      status: "locked";
      lockedUntil: Date;
      lockoutLevel: number;
    }
  | {
      status: "busy";
      retryAfter: Date;
    };

export type LoginFailureResult =
  | {
      recorded: false;
      reason: "RESERVATION_LOST";
    }
  | {
      recorded: true;
      locked: false;
      failedAttemptCount: number;
      lockoutLevel: number;
    }
  | {
      recorded: true;
      locked: true;
      failedAttemptCount: 0;
      lockoutLevel: number;
      lockoutDurationSeconds: number;
      lockedUntil: Date;
    };

export type LoginSuccessResult = {
  recorded: boolean;
  shouldNotifyUser: boolean;
};

function normalizeMetadata(metadata: LoginSecurityMetadata) {
  const ipAddress = metadata.ipAddress?.trim().slice(0, 45) || null;
  const userAgent = metadata.userAgent?.trim().slice(0, 512) || null;

  return { ipAddress, userAgent };
}

/**
 * Reads the current account lockout/reservation state.
 * This function is informational; reserveLoginAttempt is the authoritative gate.
 */
export async function getLoginLockoutStatus(
  userId: string
): Promise<LoginSecurityStatus> {
  const rows = await prisma.$queryRaw<
    Array<{
      failedAttemptCount: number;
      lockoutLevel: number;
      lockedUntil: Date | null;
      reservationExpiresAt: Date | null;
    }>
  >`
    SELECT
      "failedAttemptCount",
      "lockoutLevel",
      "lockedUntil",
      "reservationExpiresAt"
    FROM "login_security_state"
    WHERE "userId" = ${userId}
    LIMIT 1
  `;

  const row = rows[0];

  if (!row) {
    return {
      isLocked: false,
      lockedUntil: null,
      lockoutLevel: 0,
      failedAttemptCount: 0,
      reservationActive: false,
      reservationExpiresAt: null,
    };
  }

  const now = new Date();

  return {
    isLocked: Boolean(row.lockedUntil && row.lockedUntil > now),
    lockedUntil: row.lockedUntil,
    lockoutLevel: row.lockoutLevel,
    failedAttemptCount: row.failedAttemptCount,
    reservationActive: Boolean(
      row.reservationExpiresAt && row.reservationExpiresAt > now
    ),
    reservationExpiresAt: row.reservationExpiresAt,
  };
}

/**
 * Atomically reserves the right to perform one password verification
 * for this account. A row lock serializes competing reservations.
 *
 * Database errors intentionally propagate so callers can fail closed.
 */
export async function reserveLoginAttempt(
  userId: string
): Promise<LoginAttemptReservation> {
  const token = randomUUID();

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`
        INSERT INTO "login_security_state" (
          "id",
          "userId",
          "failedAttemptCount",
          "lockoutLevel",
          "createdAt",
          "updatedAt"
        )
        VALUES (
          ${randomUUID()},
          ${userId},
          0,
          0,
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP
        )
        ON CONFLICT ("userId") DO NOTHING
      `;

      const rows = await tx.$queryRaw<LoginSecurityStateRow[]>`
        SELECT
          "id",
          "failedAttemptCount",
          "lockoutLevel",
          "lockedUntil",
          "reservationToken",
          "reservationExpiresAt"
        FROM "login_security_state"
        WHERE "userId" = ${userId}
        FOR UPDATE
      `;

      const state = rows[0];

      if (!state) {
        throw new Error("Login security state could not be initialized.");
      }

      const databaseNowRows = await tx.$queryRaw<Array<{ now: Date }>>`
        SELECT CURRENT_TIMESTAMP AS "now"
      `;
      const databaseNow = databaseNowRows[0]?.now ?? new Date();

      if (state.lockedUntil && state.lockedUntil > databaseNow) {
        return {
          status: "locked",
          lockedUntil: state.lockedUntil,
          lockoutLevel: state.lockoutLevel,
        };
      }

      if (
        state.reservationExpiresAt &&
        state.reservationExpiresAt > databaseNow
      ) {
        return {
          status: "busy",
          retryAfter: state.reservationExpiresAt,
        };
      }

      // Derive the lease from the database clock so app/database clock skew
      // cannot shorten or extend the reservation unexpectedly.
      const expiresAt = new Date(
        databaseNow.getTime() + LOGIN_ATTEMPT_RESERVATION_TTL_MS
      );

      await tx.$executeRaw`
        UPDATE "login_security_state"
        SET
          "reservationToken" = ${token},
          "reservationExpiresAt" = ${expiresAt},
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = ${state.id}
      `;

      return {
        status: "reserved",
        token,
        expiresAt,
      };
    },
    {
      maxWait: 5_000,
      timeout: 10_000,
    }
  );
}

/**
 * Records an incorrect password only if the caller still owns the reservation.
 * The failed-attempt counter resets after a lockout expires, but the lockout
 * level remains until a successful login.
 */
export async function recordLoginFailure(
  userId: string,
  reservationToken: string,
  metadata: LoginSecurityMetadata = {}
): Promise<LoginFailureResult> {
  const { ipAddress, userAgent } = normalizeMetadata(metadata);

  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<LoginSecurityStateRow[]>`
        SELECT
          "id",
          "failedAttemptCount",
          "lockoutLevel",
          "lockedUntil",
          "reservationToken",
          "reservationExpiresAt"
        FROM "login_security_state"
        WHERE "userId" = ${userId}
        FOR UPDATE
      `;

      const state = rows[0];

      const nowRows = await tx.$queryRaw<Array<{ now: Date }>>`
        SELECT CURRENT_TIMESTAMP AS "now"
      `;
      const now = nowRows[0]?.now ?? new Date();

      if (
        !state ||
        state.reservationToken !== reservationToken ||
        !state.reservationExpiresAt ||
        state.reservationExpiresAt <= now
      ) {
        return {
          recorded: false,
          reason: "RESERVATION_LOST",
        };
      }

      let failedAttemptCount = state.failedAttemptCount;
      let lockoutLevel = state.lockoutLevel;

      if (state.lockedUntil && state.lockedUntil <= now) {
        failedAttemptCount = 0;
      }

      failedAttemptCount += 1;

      if (failedAttemptCount >= ATTEMPTS_PER_LOCKOUT) {
        lockoutLevel = Math.min(
          lockoutLevel + 1,
          LOCKOUT_DURATIONS_SECONDS.length
        );

        const lockoutDurationSeconds =
          LOCKOUT_DURATIONS_SECONDS[lockoutLevel - 1];

        const lockedUntil = new Date(
          now.getTime() + lockoutDurationSeconds * 1_000
        );

        await tx.$executeRaw`
          UPDATE "login_security_state"
          SET
            "failedAttemptCount" = 0,
            "lockoutLevel" = ${lockoutLevel},
            "lockedUntil" = ${lockedUntil},
            "lastFailedAt" = ${now},
            "reservationToken" = NULL,
            "reservationExpiresAt" = NULL,
            "updatedAt" = CURRENT_TIMESTAMP
          WHERE "id" = ${state.id}
        `;

        await tx.$executeRaw`
          INSERT INTO "login_security_event" (
            "id",
            "userId",
            "eventType",
            "ipAddress",
            "userAgent",
            "attemptCount",
            "lockoutLevel",
            "lockoutDurationSeconds",
            "lockedUntil",
            "createdAt"
          )
          VALUES (
            ${randomUUID()},
            ${userId},
            'LOGIN_FAILED',
            ${ipAddress},
            ${userAgent},
            ${ATTEMPTS_PER_LOCKOUT},
            ${lockoutLevel},
            ${lockoutDurationSeconds},
            ${lockedUntil},
            CURRENT_TIMESTAMP
          )
        `;

        await tx.$executeRaw`
          INSERT INTO "login_security_event" (
            "id",
            "userId",
            "eventType",
            "ipAddress",
            "userAgent",
            "attemptCount",
            "lockoutLevel",
            "lockoutDurationSeconds",
            "lockedUntil",
            "createdAt"
          )
          VALUES (
            ${randomUUID()},
            ${userId},
            'ACCOUNT_LOCKED',
            ${ipAddress},
            ${userAgent},
            ${ATTEMPTS_PER_LOCKOUT},
            ${lockoutLevel},
            ${lockoutDurationSeconds},
            ${lockedUntil},
            CURRENT_TIMESTAMP
          )
        `;

        return {
          recorded: true,
          locked: true,
          failedAttemptCount: 0,
          lockoutLevel,
          lockoutDurationSeconds,
          lockedUntil,
        };
      }

      await tx.$executeRaw`
        UPDATE "login_security_state"
        SET
          "failedAttemptCount" = ${failedAttemptCount},
          "lockedUntil" = NULL,
          "lastFailedAt" = ${now},
          "reservationToken" = NULL,
          "reservationExpiresAt" = NULL,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = ${state.id}
      `;

      await tx.$executeRaw`
        INSERT INTO "login_security_event" (
          "id",
          "userId",
          "eventType",
          "ipAddress",
          "userAgent",
          "attemptCount",
          "lockoutLevel",
          "createdAt"
        )
        VALUES (
          ${randomUUID()},
          ${userId},
          'LOGIN_FAILED',
          ${ipAddress},
          ${userAgent},
          ${failedAttemptCount},
          ${lockoutLevel},
          CURRENT_TIMESTAMP
        )
      `;

      return {
        recorded: true,
        locked: false,
        failedAttemptCount,
        lockoutLevel,
      };
    },
    {
      maxWait: 5_000,
      timeout: 10_000,
    }
  );
}

/**
 * Resets both the failed-attempt counter and lockout level after a successful
 * password login. The success is accepted only from the current reservation.
 */
export async function recordLoginSuccess(
  userId: string,
  reservationToken: string,
  metadata: LoginSecurityMetadata = {}
): Promise<LoginSuccessResult> {
  const { ipAddress, userAgent } = normalizeMetadata(metadata);

  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<LoginSecurityStateRow[]>`
        SELECT
          "id",
          "failedAttemptCount",
          "lockoutLevel",
          "lockedUntil",
          "reservationToken",
          "reservationExpiresAt"
        FROM "login_security_state"
        WHERE "userId" = ${userId}
        FOR UPDATE
      `;

      const state = rows[0];

      const nowRows = await tx.$queryRaw<Array<{ now: Date }>>`
        SELECT CURRENT_TIMESTAMP AS "now"
      `;
      const now = nowRows[0]?.now ?? new Date();

      if (
        !state ||
        state.reservationToken !== reservationToken ||
        !state.reservationExpiresAt ||
        state.reservationExpiresAt <= now
      ) {
        return {
          recorded: false,
          shouldNotifyUser: false,
        };
      }

      const hadSuspiciousFailures =
        state.failedAttemptCount > 0 ||
        state.lockoutLevel > 0 ||
        state.lockedUntil !== null;

      await tx.$executeRaw`
        UPDATE "login_security_state"
        SET
          "failedAttemptCount" = 0,
          "lockoutLevel" = 0,
          "lockedUntil" = NULL,
          "lastFailedAt" = NULL,
          "lastSuccessfulLoginAt" = CURRENT_TIMESTAMP,
          "reservationToken" = NULL,
          "reservationExpiresAt" = NULL,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE "id" = ${state.id}
      `;

      await tx.$executeRaw`
        INSERT INTO "login_security_event" (
          "id",
          "userId",
          "eventType",
          "ipAddress",
          "userAgent",
          "attemptCount",
          "lockoutLevel",
          "createdAt"
        )
        VALUES (
          ${randomUUID()},
          ${userId},
          ${hadSuspiciousFailures ? "LOGIN_SUCCESS_AFTER_FAILURES" : "LOGIN_SUCCESS"},
          ${ipAddress},
          ${userAgent},
          ${state.failedAttemptCount},
          ${state.lockoutLevel},
          CURRENT_TIMESTAMP
        )
      `;

      return {
        recorded: true,
        shouldNotifyUser: hadSuspiciousFailures,
      };
    },
    {
      maxWait: 5_000,
      timeout: 10_000,
    }
  );
}

/**
 * Releases a reservation when the request did not reach password verification
 * (for example, an email-verification or CAPTCHA-related error).
 * It never changes the failed-attempt counter.
 */
export async function releaseLoginAttempt(
  userId: string,
  reservationToken: string
): Promise<boolean> {
  const affected = await prisma.$executeRaw`
    UPDATE "login_security_state"
    SET
      "reservationToken" = NULL,
      "reservationExpiresAt" = NULL,
      "updatedAt" = CURRENT_TIMESTAMP
    WHERE
      "userId" = ${userId}
      AND "reservationToken" = ${reservationToken}
  `;

  return affected === 1;
}
