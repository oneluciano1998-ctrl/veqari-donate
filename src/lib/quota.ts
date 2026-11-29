import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";

type TransactionClient = Prisma.TransactionClient;

type PaidOrderSnapshot = {
  id: string;
  userId: string;
  planId: string;
  productType: "SUBSCRIPTION" | "QUOTA_PACK";
  monthlyQuotaSnapshot: number;
  quotaAmountSnapshot: number;
  durationMonthsSnapshot: number;
};

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const FREE_INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000;
const SUBSCRIPTION_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

type BangkokDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
};

function getBangkokDateParts(date: Date): BangkokDateParts {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const result = {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
    millisecond: date.getUTCMilliseconds(),
  };

  if (
    !Object.values(result).every(Number.isInteger) ||
    result.month < 1 ||
    result.month > 12
  ) {
    throw new Error("Unable to determine the Bangkok date and time.");
  }

  return result;
}

function makeBangkokDate(parts: BangkokDateParts): Date {
  return new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      parts.millisecond,
    ) - BANGKOK_OFFSET_MS,
  );
}

export function addBangkokCalendarMonths(anchor: Date, months: number): Date {
  if (!Number.isSafeInteger(months)) {
    throw new Error("Calendar month offset must be an integer.");
  }

  const anchorParts = getBangkokDateParts(anchor);
  const absoluteMonth = anchorParts.year * 12 + anchorParts.month - 1 + months;
  const targetYear = Math.floor(absoluteMonth / 12);
  const targetMonth = ((absoluteMonth % 12) + 12) % 12;
  const targetDay = Math.min(
    anchorParts.day,
    new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate(),
  );

  return makeBangkokDate({
    ...anchorParts,
    year: targetYear,
    month: targetMonth + 1,
    day: targetDay,
  });
}

function getAnchoredCycleIndex(anchor: Date, now: Date): number {
  const anchorParts = getBangkokDateParts(anchor);
  const nowParts = getBangkokDateParts(now);
  const monthDifference =
    (nowParts.year - anchorParts.year) * 12 +
    nowParts.month -
    anchorParts.month;
  const candidate = addBangkokCalendarMonths(anchor, monthDifference);

  return Math.max(0, candidate > now ? monthDifference - 1 : monthDifference);
}

export function getBangkokCycleBounds(anchor: Date, now: Date) {
  const cycleIndex = getAnchoredCycleIndex(anchor, now);

  return {
    cycleIndex,
    startsAt: addBangkokCalendarMonths(anchor, cycleIndex),
    endsAt: addBangkokCalendarMonths(anchor, cycleIndex + 1),
  };
}

async function lockUserQuotaState(tx: TransactionClient, userId: string) {
  await tx.$queryRaw<Array<{ id: string }>>(
    Prisma.sql`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`,
  );
}

export class QuotaConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuotaConfigurationError";
  }
}

export function getBangkokMonthBounds(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);

  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    throw new Error("Unable to determine the Bangkok calendar month.");
  }

  // Thailand is UTC+7 and does not observe daylight saving time.
  const startsAt = new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000);
  const nextMonthIndex = month === 12 ? 0 : month;
  const nextMonthYear = month === 12 ? year + 1 : year;
  const endsAt = new Date(
    Date.UTC(nextMonthYear, nextMonthIndex, 1) - 7 * 60 * 60 * 1000,
  );

  return {
    periodKey: `${year}-${String(month).padStart(2, "0")}`,
    startsAt,
    endsAt,
  };
}

export function addCalendarMonths(date: Date, months: number): Date {
  return addBangkokCalendarMonths(date, months);
}

async function createQuotaGrant(
  tx: TransactionClient,
  input: {
    userId: string;
    type: "MONTHLY" | "PURCHASED";
    grantKey: string;
    periodKey?: string | null;
    grantedAmount: number;
    startsAt: Date;
    expiresAt?: Date | null;
    subscriptionId?: string | null;
    sourceOrderId?: string | null;
    referenceType: string;
    referenceId: string;
    now: Date;
  },
) {
  if (!Number.isSafeInteger(input.grantedAmount) || input.grantedAmount <= 0) {
    return null;
  }

  const operationKey = `grant:${input.grantKey}`;
  const operationInsert = await tx.quotaOperation.createMany({
    data: [
      {
        userId: input.userId,
        idempotencyKey: operationKey,
        type: "GRANT",
        status: "COMPLETED",
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        createdAt: input.now,
        updatedAt: input.now,
      },
    ],
    skipDuplicates: true,
  });

  if (operationInsert.count === 0) {
    const existingOperation = await tx.quotaOperation.findUnique({
      where: { idempotencyKey: operationKey },
      select: {
        userId: true,
        idempotencyKey: true,
        type: true,
        status: true,
        referenceType: true,
        referenceId: true,
      },
    });

    const existingBucket = await tx.quotaBucket.findUnique({
      where: { grantKey: input.grantKey },
      select: {
        id: true,
        userId: true,
        type: true,
        grantKey: true,
        periodKey: true,
        grantedAmount: true,
        usedAmount: true,
        startsAt: true,
        expiresAt: true,
        subscriptionId: true,
        sourceOrderId: true,
      },
    });

    const expectedPeriodKey = input.periodKey ?? null;
    const expectedExpiresAt = input.expiresAt ?? null;
    const expectedSubscriptionId = input.subscriptionId ?? null;
    const expectedSourceOrderId = input.sourceOrderId ?? null;

    const operationMatches =
      existingOperation !== null &&
      existingOperation.userId === input.userId &&
      existingOperation.idempotencyKey === operationKey &&
      existingOperation.type === "GRANT" &&
      existingOperation.status === "COMPLETED" &&
      existingOperation.referenceType === input.referenceType &&
      existingOperation.referenceId === input.referenceId;

    const bucketMatches =
      existingBucket !== null &&
      existingBucket.userId === input.userId &&
      existingBucket.type === input.type &&
      existingBucket.grantKey === input.grantKey &&
      existingBucket.periodKey === expectedPeriodKey &&
      existingBucket.grantedAmount === input.grantedAmount &&
      existingBucket.startsAt.getTime() === input.startsAt.getTime() &&
      (existingBucket.expiresAt?.getTime() ?? null) ===
        (expectedExpiresAt?.getTime() ?? null) &&
      existingBucket.subscriptionId === expectedSubscriptionId &&
      existingBucket.sourceOrderId === expectedSourceOrderId;

    if (!operationMatches || !bucketMatches) {
      throw new QuotaConfigurationError(
        "Existing quota grant operation or bucket does not match the requested grant.",
      );
    }

    return existingBucket;
  }

  const bucket = await tx.quotaBucket.create({
    data: {
      userId: input.userId,
      type: input.type,
      grantKey: input.grantKey,
      periodKey: input.periodKey ?? null,
      grantedAmount: input.grantedAmount,
      usedAmount: 0,
      startsAt: input.startsAt,
      expiresAt: input.expiresAt ?? null,
      subscriptionId: input.subscriptionId ?? null,
      sourceOrderId: input.sourceOrderId ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    },
  });

  const operation = await tx.quotaOperation.findUniqueOrThrow({
    where: { idempotencyKey: operationKey },
    select: { id: true },
  });

  await tx.quotaLedger.create({
    data: {
      userId: input.userId,
      bucketId: bucket.id,
      operationId: operation.id,
      type: "GRANT",
      amount: input.grantedAmount,
      balanceAfter: input.grantedAmount,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      createdAt: input.now,
    },
  });

  return bucket;
}

export class FreeClaimUnavailableError extends Error {
  readonly availableAt: Date | null;

  constructor(message: string, availableAt: Date | null = null) {
    super(message);
    this.name = "FreeClaimUnavailableError";
    this.availableAt = availableAt;
  }
}

async function closeInactiveFreeEntitlement(
  tx: TransactionClient,
  entitlement: {
    id: string;
    userId: string;
    lastActivityAt: Date;
  },
  inactiveAt: Date,
  now: Date,
) {
  await tx.freeEntitlement.updateMany({
    where: { id: entitlement.id, endedAt: null },
    data: { endedAt: inactiveAt, updatedAt: now },
  });
  await tx.quotaBucket.updateMany({
    where: {
      userId: entitlement.userId,
      type: "MONTHLY",
      grantKey: { startsWith: `free:${entitlement.id}:cycle:` },
      OR: [{ expiresAt: null }, { expiresAt: { gt: inactiveAt } }],
    },
    data: { expiresAt: inactiveAt, updatedAt: now },
  });
}

async function refreshFreeEntitlementActivity(
  tx: TransactionClient,
  userId: string,
  now: Date,
) {
  const entitlement = await tx.freeEntitlement.findFirst({
    where: { userId, endedAt: null },
    orderBy: { startedAt: "desc" },
    select: {
      id: true,
      userId: true,
      startedAt: true,
      lastActivityAt: true,
      quotaPerCycle: true,
    },
  });

  if (!entitlement) return null;

  const paidSubscriptionAfterClaim = await tx.subscription.findFirst({
    where: {
      userId,
      startsAt: { gt: entitlement.startedAt },
    },
    select: { id: true },
  });
  if (paidSubscriptionAfterClaim) return null;

  const inactivityDeadline = new Date(
    entitlement.lastActivityAt.getTime() + FREE_INACTIVITY_MS,
  );
  if (inactivityDeadline <= now) {
    await closeInactiveFreeEntitlement(
      tx,
      entitlement,
      inactivityDeadline,
      now,
    );
    return null;
  }

  await tx.freeEntitlement.update({
    where: { id: entitlement.id },
    data: { lastActivityAt: now, updatedAt: now },
  });

  const cycle = getBangkokCycleBounds(entitlement.startedAt, now);
  const nextInactivityDeadline = new Date(now.getTime() + FREE_INACTIVITY_MS);
  const expiresAt = new Date(
    Math.min(cycle.endsAt.getTime(), nextInactivityDeadline.getTime()),
  );
  await tx.quotaBucket.updateMany({
    where: {
      userId,
      type: "MONTHLY",
      grantKey: `free:${entitlement.id}:cycle:${cycle.cycleIndex}`,
      startsAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    data: { expiresAt, updatedAt: now },
  });

  return { ...entitlement, lastActivityAt: now };
}

async function findActiveLegacyMonthlyBucket(
  tx: TransactionClient,
  userId: string,
  now: Date,
) {
  const buckets = await tx.quotaBucket.findMany({
    where: {
      userId,
      type: "MONTHLY",
      startsAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      grantKey: { startsWith: "monthly:" },
    },
    orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
  });

  return buckets[0] ?? null;
}

export async function recordFreeEntitlementActivity(
  userId: string,
  now = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    await lockUserQuotaState(tx, userId);
    return refreshFreeEntitlementActivity(tx, userId, now);
  });
}

export async function claimFreeQuota(userId: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    await lockUserQuotaState(tx, userId);

    const graceCutoff = new Date(now.getTime() - SUBSCRIPTION_GRACE_MS);
    const paidSubscription = await tx.subscription.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        startsAt: { lte: now },
        endsAt: { gt: graceCutoff },
      },
      select: { id: true },
    });
    if (paidSubscription) {
      throw new FreeClaimUnavailableError(
        "แพ็กเกจที่ชำระเงินยังมีผลหรืออยู่ในช่วงผ่อนผัน",
      );
    }

    const activeEntitlement = await refreshFreeEntitlementActivity(
      tx,
      userId,
      now,
    );
    if (activeEntitlement) {
      return {
        id: activeEntitlement.id,
        startsAt: activeEntitlement.startedAt,
        lastActivityAt: activeEntitlement.lastActivityAt,
      };
    }

    const legacyBucket = await findActiveLegacyMonthlyBucket(tx, userId, now);
    if (legacyBucket) {
      throw new FreeClaimUnavailableError(
        "โควตารอบเดิมยังใช้งานได้จนกว่าจะหมดอายุ",
        legacyBucket.expiresAt,
      );
    }

    const freePlan = await tx.plan.findFirst({
      where: {
        code: "FREE",
        isActive: true,
        productType: "SUBSCRIPTION",
      },
      select: { id: true, monthlyQuota: true },
    });
    if (
      !freePlan ||
      !Number.isSafeInteger(freePlan.monthlyQuota) ||
      freePlan.monthlyQuota <= 0
    ) {
      throw new QuotaConfigurationError(
        "ไม่พบการตั้งค่าแพ็กเกจ FREE หรือโควตาที่ถูกต้อง",
      );
    }

    const entitlement = await tx.freeEntitlement.create({
      data: {
        userId,
        startedAt: now,
        lastActivityAt: now,
        quotaPerCycle: freePlan.monthlyQuota,
        createdAt: now,
        updatedAt: now,
      },
      select: { id: true, startedAt: true, quotaPerCycle: true },
    });

    const cycle = getBangkokCycleBounds(entitlement.startedAt, now);
    const inactivityDeadline = new Date(now.getTime() + FREE_INACTIVITY_MS);
    const expiresAt = new Date(
      Math.min(cycle.endsAt.getTime(), inactivityDeadline.getTime()),
    );
    await createQuotaGrant(tx, {
      userId,
      type: "MONTHLY",
      grantKey: `free:${entitlement.id}:cycle:${cycle.cycleIndex}`,
      periodKey: `free:${entitlement.id}:cycle:${cycle.cycleIndex}`,
      grantedAmount: entitlement.quotaPerCycle,
      startsAt: entitlement.startedAt,
      expiresAt,
      referenceType: "FREE_CLAIM",
      referenceId: entitlement.id,
      now,
    });

    return entitlement;
  });
}

export async function ensureCurrentMonthlyQuota(
  tx: TransactionClient,
  userId: string,
  now: Date,
) {
  await lockUserQuotaState(tx, userId);
  const graceCutoff = new Date(now.getTime() - SUBSCRIPTION_GRACE_MS);

  await tx.subscription.updateMany({
    where: {
      userId,
      status: "ACTIVE",
      endsAt: { lte: graceCutoff },
    },
    data: { status: "EXPIRED", updatedAt: now },
  });

  const subscription = await tx.subscription.findFirst({
    where: {
      userId,
      status: "ACTIVE",
      startsAt: { lte: now },
      endsAt: { gt: graceCutoff },
    },
    orderBy: { endsAt: "desc" },
    select: {
      id: true,
      sourceOrderId: true,
      startsAt: true,
      endsAt: true,
      sourceOrder: {
        select: {
          monthlyQuotaSnapshot: true,
          durationMonthsSnapshot: true,
        },
      },
    },
  });

  const legacyBucket = await findActiveLegacyMonthlyBucket(tx, userId, now);
  if (legacyBucket) return legacyBucket;

  let grantInput: Parameters<typeof createQuotaGrant>[1] | null = null;
  if (subscription) {
    const quota = subscription.sourceOrder.monthlyQuotaSnapshot;
    const durationMonths = subscription.sourceOrder.durationMonthsSnapshot;
    if (
      !Number.isSafeInteger(quota) ||
      quota < 0 ||
      !Number.isSafeInteger(durationMonths) ||
      durationMonths < 1
    ) {
      throw new QuotaConfigurationError("ข้อมูลโควตาหรือรอบแพ็กเกจไม่ถูกต้อง");
    }

    if (quota === 0) return null;

    const cycleIndex = Math.min(
      getAnchoredCycleIndex(subscription.startsAt, now),
      durationMonths - 1,
    );
    const cycleStart = addBangkokCalendarMonths(subscription.startsAt, cycleIndex);
    const nextCycleStart = addBangkokCalendarMonths(
      subscription.startsAt,
      cycleIndex + 1,
    );
    const periodEnd = new Date(
      Math.min(nextCycleStart.getTime(), subscription.endsAt.getTime()),
    );
    const finalCycle = cycleIndex === durationMonths - 1;
    const expiresAt = finalCycle
      ? new Date(subscription.endsAt.getTime() + SUBSCRIPTION_GRACE_MS)
      : periodEnd;
    const grantKey = `subscription:${subscription.id}:cycle:${cycleIndex}`;
    const existing = await tx.quotaBucket.findUnique({ where: { grantKey } });
    if (existing) {
      if (
        existing.userId !== userId ||
        existing.type !== "MONTHLY" ||
        existing.subscriptionId !== subscription.id ||
        existing.sourceOrderId !== subscription.sourceOrderId ||
        existing.grantedAmount !== quota ||
        existing.periodKey !== grantKey ||
        existing.startsAt.getTime() !== cycleStart.getTime() ||
        existing.expiresAt?.getTime() !== expiresAt.getTime()
      ) {
        throw new Error(
          "Subscription cycle quota bucket metadata is inconsistent.",
        );
      }
      return existing;
    }

    grantInput = {
      userId,
      type: "MONTHLY",
      grantKey,
      periodKey: grantKey,
      grantedAmount: quota,
      startsAt: cycleStart,
      expiresAt,
      subscriptionId: subscription.id,
      sourceOrderId: subscription.sourceOrderId,
      referenceType: "SUBSCRIPTION_MONTHLY",
      referenceId: subscription.id,
      now,
    };
  } else {
    const entitlement = await refreshFreeEntitlementActivity(tx, userId, now);
    if (!entitlement) return null;

    const cycle = getBangkokCycleBounds(entitlement.startedAt, now);
    const grantKey = `free:${entitlement.id}:cycle:${cycle.cycleIndex}`;
    const existing = await tx.quotaBucket.findUnique({ where: { grantKey } });
    if (existing) return existing;

    const expiresAt = new Date(
      Math.min(
        cycle.endsAt.getTime(),
        entitlement.lastActivityAt.getTime() + FREE_INACTIVITY_MS,
      ),
    );
    grantInput = {
      userId,
      type: "MONTHLY",
      grantKey,
      periodKey: grantKey,
      grantedAmount: entitlement.quotaPerCycle,
      startsAt: cycle.startsAt,
      expiresAt,
      referenceType: "FREE_CLAIM_MONTHLY",
      referenceId: entitlement.id,
      now,
    };
  }

  await tx.quotaBucket.updateMany({
    where: {
      userId,
      type: "MONTHLY",
      startsAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    data: { expiresAt: now, updatedAt: now },
  });

  return createQuotaGrant(tx, grantInput);
}

export async function grantPaidOrderEntitlement(
  tx: TransactionClient,
  order: PaidOrderSnapshot,
  paidAt: Date,
) {
  await lockUserQuotaState(tx, order.userId);

  if (order.productType === "QUOTA_PACK") {
    if (
      !Number.isSafeInteger(order.quotaAmountSnapshot) ||
      order.quotaAmountSnapshot <= 0
    ) {
      throw new QuotaConfigurationError("จำนวนโควตาใน Order ไม่ถูกต้อง");
    }

    return createQuotaGrant(tx, {
      userId: order.userId,
      type: "PURCHASED",
      grantKey: `purchased:${order.id}`,
      grantedAmount: order.quotaAmountSnapshot,
      startsAt: paidAt,
      expiresAt: null,
      sourceOrderId: order.id,
      referenceType: "ORDER_QUOTA_PURCHASE",
      referenceId: order.id,
      now: paidAt,
    });
  }

  if (
    !Number.isSafeInteger(order.durationMonthsSnapshot) ||
    order.durationMonthsSnapshot < 1 ||
    order.durationMonthsSnapshot > 24
  ) {
    throw new QuotaConfigurationError("ระยะเวลาแพ็กเกจใน Order ไม่ถูกต้อง");
  }

  if (
    !Number.isSafeInteger(order.monthlyQuotaSnapshot) ||
    order.monthlyQuotaSnapshot < 0
  ) {
    throw new QuotaConfigurationError("จำนวนโควตารายเดือนใน Order ไม่ถูกต้อง");
  }

  const existingSubscription = await tx.subscription.findUnique({
    where: { sourceOrderId: order.id },
    select: { id: true },
  });
  if (existingSubscription) {
    if (order.monthlyQuotaSnapshot > 0) {
      const firstCycleBucket = await tx.quotaBucket.findUnique({
        where: {
          grantKey: `subscription:${existingSubscription.id}:cycle:0`,
        },
        select: {
          userId: true,
          type: true,
          grantedAmount: true,
          subscriptionId: true,
          sourceOrderId: true,
        },
      });

      if (
        !firstCycleBucket ||
        firstCycleBucket.userId !== order.userId ||
        firstCycleBucket.type !== "MONTHLY" ||
        firstCycleBucket.grantedAmount !== order.monthlyQuotaSnapshot ||
        firstCycleBucket.subscriptionId !== existingSubscription.id ||
        firstCycleBucket.sourceOrderId !== order.id
      ) {
        throw new Error(
          "Existing subscription is missing its matching first-cycle quota bucket.",
        );
      }
    }

    return existingSubscription;
  }

  const activeSubscriptions = await tx.subscription.findMany({
    where: {
      userId: order.userId,
      status: "ACTIVE",
      endsAt: { gt: paidAt },
    },
    select: { id: true },
  });
  const activeSubscriptionIds = activeSubscriptions.map((item) => item.id);

  if (activeSubscriptionIds.length > 0) {
    await tx.subscription.updateMany({
      where: { id: { in: activeSubscriptionIds }, status: "ACTIVE" },
      data: {
        status: "CANCELLED",
        endsAt: paidAt,
        updatedAt: paidAt,
      },
    });
  }

  // Policy B: replacing a plan starts a fresh monthly quota immediately.
  // Expire any previous monthly balance, including a FREE-plan bucket.
  await tx.quotaBucket.updateMany({
    where: {
      userId: order.userId,
      type: "MONTHLY",
      OR: [{ expiresAt: null }, { expiresAt: { gt: paidAt } }],
    },
    data: { expiresAt: paidAt, updatedAt: paidAt },
  });
  await tx.freeEntitlement.updateMany({
    where: { userId: order.userId, endedAt: null },
    data: { endedAt: paidAt, updatedAt: paidAt },
  });

  const endsAt = addBangkokCalendarMonths(
    paidAt,
    order.durationMonthsSnapshot,
  );
  const subscription = await tx.subscription.create({
    data: {
      userId: order.userId,
      planId: order.planId,
      sourceOrderId: order.id,
      status: "ACTIVE",
      startsAt: paidAt,
      endsAt,
      createdAt: paidAt,
      updatedAt: paidAt,
    },
  });

  if (order.monthlyQuotaSnapshot > 0) {
    const firstCycleEnd = addBangkokCalendarMonths(paidAt, 1);
    const firstCycleIsFinal = order.durationMonthsSnapshot === 1;
    const expiresAt = firstCycleIsFinal
      ? new Date(endsAt.getTime() + SUBSCRIPTION_GRACE_MS)
      : new Date(Math.min(firstCycleEnd.getTime(), endsAt.getTime()));

    await createQuotaGrant(tx, {
      userId: order.userId,
      type: "MONTHLY",
      grantKey: `subscription:${subscription.id}:cycle:0`,
      periodKey: `subscription:${subscription.id}:cycle:0`,
      grantedAmount: order.monthlyQuotaSnapshot,
      startsAt: paidAt,
      expiresAt,
      subscriptionId: subscription.id,
      sourceOrderId: order.id,
      referenceType: "SUBSCRIPTION_MONTHLY",
      referenceId: subscription.id,
      now: paidAt,
    });
  }

  return subscription;
}


export class InsufficientQuotaError extends Error {
  constructor(message = "โควตาไม่เพียงพอ") {
    super(message);
    this.name = "InsufficientQuotaError";
  }
}

export class QuotaIdempotencyConflictError extends Error {
  constructor(message = "Idempotency key was already used for a different or inconsistent quota request.") {
    super(message);
    this.name = "QuotaIdempotencyConflictError";
  }
}

export async function consumeQuota(
  userId: string,
  idempotencyKey: string,
  amount = 1,
) {
  if (
    !userId ||
    !idempotencyKey.trim() ||
    idempotencyKey.length > 180 ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new Error("Invalid quota consumption request.");
  }

  const operationKey = `consume:${userId}:${idempotencyKey}`;
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    // Acquire the user's quota-state lock before inserting any row that has a
    // foreign key to the user. This keeps the lock order consistent with
    // grantPaidOrderEntitlement() and avoids FK-lock / FOR UPDATE deadlocks.
    await lockUserQuotaState(tx, userId);

    const inserted = await tx.quotaOperation.createMany({
      data: [
        {
          userId,
          idempotencyKey: operationKey,
          type: "CONSUME",
          status: "COMPLETED",
          referenceType: "QUOTA_CONSUMPTION",
          referenceId: idempotencyKey,
          metadata: { requestedAmount: amount },
          createdAt: now,
          updatedAt: now,
        },
      ],
      skipDuplicates: true,
    });

    if (inserted.count === 0) {
      const existing = await tx.quotaOperation.findUnique({
        where: { idempotencyKey: operationKey },
        select: {
          id: true,
          userId: true,
          type: true,
          status: true,
          metadata: true,
          ledgerEntries: {
            select: { amount: true, type: true },
          },
        },
      });

      if (
        !existing ||
        existing.userId !== userId ||
        existing.type !== "CONSUME" ||
        existing.status !== "COMPLETED"
      ) {
        throw new QuotaIdempotencyConflictError();
      }

      const metadata = existing.metadata;
      const metadataRecord =
        metadata && typeof metadata === "object" && !Array.isArray(metadata)
          ? (metadata as Record<string, unknown>)
          : null;
      const storedAmount =
        metadataRecord && typeof metadataRecord.requestedAmount === "number"
          ? metadataRecord.requestedAmount
          : null;
      const ledgerAmounts = existing.ledgerEntries.map((entry) => entry.amount);
      const ledgerIsValid =
        existing.ledgerEntries.length > 0 &&
        existing.ledgerEntries.every(
          (entry) => entry.type === "CONSUME" && Number.isSafeInteger(entry.amount) && entry.amount < 0,
        );
      const consumedFromLedger = ledgerAmounts.reduce(
        (total, ledgerAmount) => total + Math.abs(ledgerAmount),
        0,
      );

      // Older operations may not have requestedAmount metadata. For those rows,
      // the ledger is the source of truth, but an absent or inconsistent ledger
      // must never be reported as a successful duplicate.
      if (
        (storedAmount !== null && storedAmount !== amount) ||
        !ledgerIsValid ||
        !Number.isSafeInteger(consumedFromLedger) ||
        consumedFromLedger !== amount
      ) {
        throw new QuotaIdempotencyConflictError();
      }

      return {
        success: true as const,
        duplicate: true,
        consumed: consumedFromLedger,
      };
    }

    const monthlyBucket = await ensureCurrentMonthlyQuota(tx, userId, now);

    const lockedBuckets = await tx.$queryRaw<
      Array<{
        id: string;
        type: "MONTHLY" | "PURCHASED";
        grantedAmount: number;
        usedAmount: number;
      }>
    >(Prisma.sql`
      SELECT "id", "type", "grantedAmount", "usedAmount"
      FROM "quota_buckets"
      WHERE "userId" = ${userId}
        AND "startsAt" <= ${now}
        AND ("expiresAt" IS NULL OR "expiresAt" > ${now})
        AND "usedAmount" < "grantedAmount"
        AND ("type" = 'PURCHASED' OR "id" = ${monthlyBucket?.id ?? null})
      ORDER BY
        CASE WHEN "type" = 'MONTHLY' THEN 0 ELSE 1 END,
        "createdAt" ASC
      FOR UPDATE
    `);

    const available = lockedBuckets.reduce(
      (total, bucket) => total + bucket.grantedAmount - bucket.usedAmount,
      0,
    );

    if (available < amount) {
      throw new InsufficientQuotaError();
    }

    const operation = await tx.quotaOperation.findUniqueOrThrow({
      where: { idempotencyKey: operationKey },
      select: { id: true },
    });

    let remainingToConsume = amount;

    for (const bucket of lockedBuckets) {
      if (remainingToConsume <= 0) break;

      const availableInBucket = bucket.grantedAmount - bucket.usedAmount;
      const take = Math.min(availableInBucket, remainingToConsume);
      if (take <= 0) continue;

      const nextUsed = bucket.usedAmount + take;
      await tx.quotaBucket.update({
        where: { id: bucket.id },
        data: { usedAmount: nextUsed, updatedAt: now },
      });

      await tx.quotaLedger.create({
        data: {
          userId,
          bucketId: bucket.id,
          operationId: operation.id,
          type: "CONSUME",
          amount: -take,
          balanceAfter: bucket.grantedAmount - nextUsed,
          referenceType: "QUOTA_CONSUMPTION",
          referenceId: idempotencyKey,
          createdAt: now,
        },
      });

      remainingToConsume -= take;
    }

    if (remainingToConsume !== 0) {
      throw new Error("Quota consumption could not be fully allocated.");
    }

    return {
      success: true as const,
      duplicate: false,
      consumed: amount,
    };
  });
}

export async function getQuotaSummary(userId: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const monthlyBucket = await ensureCurrentMonthlyQuota(tx, userId, now);

    const purchasedBuckets = await tx.quotaBucket.findMany({
      where: {
        userId,
        type: "PURCHASED",
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: {
        grantedAmount: true,
        usedAmount: true,
      },
    });

    const sum = (
      items: typeof purchasedBuckets,
      field: "grantedAmount" | "usedAmount",
    ) =>
      items.reduce((total, item) => total + item[field], 0);
    const monthlyGranted = monthlyBucket?.grantedAmount ?? 0;
    const monthlyUsed = monthlyBucket?.usedAmount ?? 0;
    const purchasedGranted = sum(purchasedBuckets, "grantedAmount");
    const purchasedUsed = sum(purchasedBuckets, "usedAmount");

    return {
      totalRemaining:
        Math.max(0, monthlyGranted - monthlyUsed) +
        Math.max(0, purchasedGranted - purchasedUsed),
      monthly: {
        granted: monthlyGranted,
        used: monthlyUsed,
        remaining: Math.max(0, monthlyGranted - monthlyUsed),
        resetsAt: monthlyBucket?.expiresAt ?? null,
      },
      purchased: {
        granted: purchasedGranted,
        used: purchasedUsed,
        remaining: Math.max(0, purchasedGranted - purchasedUsed),
      },
    };
  });
}
