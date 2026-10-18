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
  const targetMonthIndex = date.getUTCMonth() + months;
  const targetYear =
    date.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const targetDay = Math.min(
    date.getUTCDate(),
    new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate(),
  );

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      targetDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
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
    return tx.quotaBucket.findUnique({
      where: { grantKey: input.grantKey },
    });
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

export async function ensureCurrentMonthlyQuota(
  tx: TransactionClient,
  userId: string,
  now: Date,
) {
  await lockUserQuotaState(tx, userId);
  const month = getBangkokMonthBounds(now);

  await tx.subscription.updateMany({
    where: {
      userId,
      status: "ACTIVE",
      endsAt: { lte: now },
    },
    data: { status: "EXPIRED", updatedAt: now },
  });

  const subscription = await tx.subscription.findFirst({
    where: {
      userId,
      status: "ACTIVE",
      startsAt: { lte: now },
      endsAt: { gt: now },
    },
    orderBy: { endsAt: "desc" },
    select: {
      id: true,
      sourceOrderId: true,
      startsAt: true,
      endsAt: true,
      plan: {
        select: {
          id: true,
          monthlyQuota: true,
        },
      },
    },
  });

  const latestEndedSubscription = subscription
    ? null
    : await tx.subscription.findFirst({
        where: {
          userId,
          status: { in: ["EXPIRED", "CANCELLED", "REFUNDED"] },
          endsAt: { gt: month.startsAt, lte: now },
        },
        orderBy: { endsAt: "desc" },
        select: { id: true, endsAt: true },
      });

  const freePlan = subscription
    ? null
    : await tx.plan.findFirst({
        where: {
          code: "FREE",
          isActive: true,
          productType: "SUBSCRIPTION",
        },
        select: { id: true, monthlyQuota: true },
      });

  const plan = subscription?.plan ?? freePlan;

  if (!plan || !Number.isSafeInteger(plan.monthlyQuota) || plan.monthlyQuota < 0) {
    throw new QuotaConfigurationError(
      "ไม่พบการตั้งค่าแพ็กเกจ FREE หรือโควตารายเดือนที่ถูกต้อง",
    );
  }

  const grantKey = subscription
    ? `monthly:${userId}:${subscription.id}:${month.periodKey}`
    : latestEndedSubscription
      ? `monthly:${userId}:free:${plan.id}:${month.periodKey}:after:${latestEndedSubscription.id}`
      : `monthly:${userId}:free:${plan.id}:${month.periodKey}`;

  const existing = await tx.quotaBucket.findUnique({
    where: { grantKey },
  });

  if (existing) {
    return existing;
  }

  // Any older monthly bucket must stop being usable before a replacement is granted.
  await tx.quotaBucket.updateMany({
    where: {
      userId,
      type: "MONTHLY",
      startsAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    data: {
      expiresAt: now,
      updatedAt: now,
    },
  });

  const startsAt = subscription
    ? new Date(Math.max(month.startsAt.getTime(), subscription.startsAt.getTime()))
    : latestEndedSubscription
      ? new Date(Math.max(month.startsAt.getTime(), latestEndedSubscription.endsAt.getTime()))
      : month.startsAt;
  const expiryCandidates = [month.endsAt];
  if (subscription) expiryCandidates.push(subscription.endsAt);
  const expiresAt = new Date(
    Math.min(...expiryCandidates.map((date) => date.getTime())),
  );

  return createQuotaGrant(tx, {
    userId,
    type: "MONTHLY",
    grantKey,
    periodKey: month.periodKey,
    grantedAmount: plan.monthlyQuota,
    startsAt,
    expiresAt,
    subscriptionId: subscription?.id ?? null,
    sourceOrderId: subscription?.sourceOrderId ?? null,
    referenceType: subscription
      ? "SUBSCRIPTION_MONTHLY"
      : latestEndedSubscription
        ? "FREE_AFTER_SUBSCRIPTION"
        : "FREE_MONTHLY",
    referenceId: subscription?.id ?? latestEndedSubscription?.id ?? plan.id,
    now,
  });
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

  const existingSubscription = await tx.subscription.findUnique({
    where: { sourceOrderId: order.id },
    select: { id: true },
  });
  if (existingSubscription) return existingSubscription;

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

  const subscription = await tx.subscription.create({
    data: {
      userId: order.userId,
      planId: order.planId,
      sourceOrderId: order.id,
      status: "ACTIVE",
      startsAt: paidAt,
      endsAt: addCalendarMonths(paidAt, order.durationMonthsSnapshot),
      createdAt: paidAt,
      updatedAt: paidAt,
    },
  });

  if (order.monthlyQuotaSnapshot > 0) {
    const month = getBangkokMonthBounds(paidAt);
    const expiresAt = new Date(
      Math.min(
        month.endsAt.getTime(),
        subscription.endsAt.getTime(),
      ),
    );

    await createQuotaGrant(tx, {
      userId: order.userId,
      type: "MONTHLY",
      grantKey: `monthly:${order.userId}:${subscription.id}:${month.periodKey}`,
      periodKey: month.periodKey,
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

    await ensureCurrentMonthlyQuota(tx, userId, now);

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
    await ensureCurrentMonthlyQuota(tx, userId, now);

    const buckets = await tx.quotaBucket.findMany({
      where: {
        userId,
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: {
        id: true,
        type: true,
        grantedAmount: true,
        usedAmount: true,
        startsAt: true,
        expiresAt: true,
        periodKey: true,
      },
    });

    const monthly = buckets.filter((bucket) => bucket.type === "MONTHLY");
    const purchased = buckets.filter((bucket) => bucket.type === "PURCHASED");
    const sum = (items: typeof buckets, field: "grantedAmount" | "usedAmount") =>
      items.reduce((total, item) => total + item[field], 0);
    const monthlyGranted = sum(monthly, "grantedAmount");
    const monthlyUsed = sum(monthly, "usedAmount");
    const purchasedGranted = sum(purchased, "grantedAmount");
    const purchasedUsed = sum(purchased, "usedAmount");

    return {
      totalRemaining:
        Math.max(0, monthlyGranted - monthlyUsed) +
        Math.max(0, purchasedGranted - purchasedUsed),
      monthly: {
        granted: monthlyGranted,
        used: monthlyUsed,
        remaining: Math.max(0, monthlyGranted - monthlyUsed),
        resetsAt: getBangkokMonthBounds(now).endsAt,
      },
      purchased: {
        granted: purchasedGranted,
        used: purchasedUsed,
        remaining: Math.max(0, purchasedGranted - purchasedUsed),
      },
    };
  });
}
