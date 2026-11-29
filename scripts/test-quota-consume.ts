import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { prisma } from "../src/lib/prisma";
import {
  consumeQuota,
  InsufficientQuotaError,
  QuotaIdempotencyConflictError,
} from "../src/lib/quota";

const TEST_DATABASE = "veqari_donate_test";
const PREFIX = `quota-test-${randomUUID()}`;
const NOW = new Date();

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function assertTestDatabase() {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error("STOP: DATABASE_URL is missing.");
  }

  const parsed = new URL(url);
  const database = parsed.pathname.replace(/^\/+/, "");

  if (database !== TEST_DATABASE) {
    throw new Error(
      `STOP: Expected ${TEST_DATABASE}, got ${database || "(empty)"}.`,
    );
  }

  const client = new Client({ connectionString: url });

  try {
    await client.connect();

    const result = await client.query(
      "SELECT current_database() AS name",
    );

    assert(
      result.rows[0]?.name === TEST_DATABASE,
      "Connected to an unexpected PostgreSQL database.",
    );
  } finally {
    await client.end();
  }
}

async function createTestUser(label: string) {
  const id = `${PREFIX}-${label}`;

  await prisma.user.create({
    data: {
      id,
      name: "Quota Automated Test",
      email: `${id}@example.invalid`,
      emailVerified: true,
      createdAt: NOW,
      updatedAt: NOW,
    },
  });

  return id;
}

async function testNormalAndIdempotency() {
  const userId = await createTestUser("normal");
  const key = `${PREFIX}-normal`;

  const first = await consumeQuota(userId, key, 2);

  assert(
    first.success && !first.duplicate && first.consumed === 2,
    "First request should consume 2 units.",
  );

  const monthlyBucket = await prisma.quotaBucket.findFirst({
    where: {
      userId,
      type: "MONTHLY",
      startsAt: { lte: new Date() },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });

  assert(monthlyBucket, "FREE monthly bucket should exist.");
  assert(
    monthlyBucket.usedAmount === 2,
    "Monthly bucket should record 2 used units.",
  );

  const operationKey = `consume:${userId}:${key}`;
  const operationCount = await prisma.quotaOperation.count({
    where: { idempotencyKey: operationKey },
  });

  assert(operationCount === 1, "Exactly one operation should exist.");

  const ledgerCount = await prisma.quotaLedger.count({
    where: {
      operation: { idempotencyKey: operationKey },
      type: "CONSUME",
    },
  });

  assert(ledgerCount === 1, "Expected one consumption ledger entry.");

  console.log("PASS: normal consumption");

  const repeated = await consumeQuota(userId, key, 2);

  assert(
    repeated.success && repeated.duplicate && repeated.consumed === 2,
    "Same key and amount should return duplicate success.",
  );

  const afterRepeat = await prisma.quotaBucket.findUniqueOrThrow({
    where: { id: monthlyBucket.id },
  });

  assert(
    afterRepeat.usedAmount === 2,
    "Duplicate request must not consume quota again.",
  );

  assert(
    (await prisma.quotaOperation.count({
      where: { idempotencyKey: operationKey },
    })) === 1,
    "Duplicate request must not create another operation.",
  );

  assert(
    (await prisma.quotaLedger.count({
      where: {
        operation: { idempotencyKey: operationKey },
        type: "CONSUME",
      },
    })) === 1,
    "Duplicate request must not create another ledger entry.",
  );

  console.log("PASS: idempotent retry");

  let conflictCaught = false;

  try {
    await consumeQuota(userId, key, 1);
  } catch (error) {
    conflictCaught = error instanceof QuotaIdempotencyConflictError;
  }

  assert(
    conflictCaught,
    "Reusing a key with a different amount must throw a conflict.",
  );

  const afterConflict = await prisma.quotaBucket.findUniqueOrThrow({
    where: { id: monthlyBucket.id },
  });

  assert(
    afterConflict.usedAmount === 2,
    "Conflict must not change quota usage.",
  );

  console.log("PASS: idempotency amount conflict");
}

async function testInsufficientQuotaRollback() {
  const userId = await createTestUser("insufficient");
  const key = `${PREFIX}-insufficient`;
  const operationKey = `consume:${userId}:${key}`;

  let insufficientCaught = false;

  try {
    await consumeQuota(userId, key, 99);
  } catch (error) {
    insufficientCaught = error instanceof InsufficientQuotaError;
  }

  assert(
    insufficientCaught,
    "Request exceeding available quota must throw InsufficientQuotaError.",
  );

  const operation = await prisma.quotaOperation.findUnique({
    where: { idempotencyKey: operationKey },
  });

  assert(
    operation === null,
    "Failed transaction must not leave a consumption operation.",
  );

  const buckets = await prisma.quotaBucket.count({
    where: { userId },
  });

  assert(
    buckets === 0,
    "Monthly bucket created inside the failed transaction must roll back.",
  );

  const ledgerEntries = await prisma.quotaLedger.count({
    where: { userId },
  });

  assert(
    ledgerEntries === 0,
    "Failed transaction must not leave ledger entries.",
  );

  console.log("PASS: insufficient quota transaction rollback");
}

async function testCrossBucketConsumption() {
  const userId = await createTestUser("split");

  const purchased = await prisma.quotaBucket.create({
    data: {
      userId,
      type: "PURCHASED",
      grantKey: `${PREFIX}-split-purchased`,
      grantedAmount: 4,
      usedAmount: 0,
      startsAt: new Date(Date.now() - 60_000),
      expiresAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  });

  // FREE plan provides 20 monthly units.
  // Consume 23: monthly should supply 20, purchased should supply 3.
  const result = await consumeQuota(
    userId,
    `${PREFIX}-split`,
    23,
  );

  assert(
    result.success && !result.duplicate && result.consumed === 23,
    "Cross-bucket request should consume 23 units.",
  );

  const monthly = await prisma.quotaBucket.findFirst({
    where: {
      userId,
      type: "MONTHLY",
      startsAt: { lte: new Date() },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });

  assert(monthly, "Monthly bucket should exist.");
  assert(
    monthly.grantedAmount === 20 && monthly.usedAmount === 20,
    "Monthly bucket should be consumed first.",
  );

  const purchasedAfter = await prisma.quotaBucket.findUniqueOrThrow({
    where: { id: purchased.id },
  });

  assert(
    purchasedAfter.usedAmount === 3,
    "Purchased bucket should supply the remaining 3 units.",
  );

  const ledger = await prisma.quotaLedger.findMany({
    where: {
      userId,
      type: "CONSUME",
      operation: {
        idempotencyKey: `consume:${userId}:${PREFIX}-split`,
      },
    },
    select: { amount: true },
  });

  assert(
    ledger.length === 2 &&
      ledger.reduce((total, entry) => total + Math.abs(entry.amount), 0) === 23,
    "Two ledger entries should account for exactly 23 consumed units.",
  );

  console.log("PASS: monthly-first cross-bucket consumption");
}

async function main() {
  await assertTestDatabase();
  console.log(`Database guard passed: ${TEST_DATABASE}`);

  try {
    await testNormalAndIdempotency();
    await testInsufficientQuotaRollback();
    await testCrossBucketConsumption();

    console.log("\nAll quota consumption tests passed.");
    console.log(`Test data prefix: ${PREFIX}`);
    console.log("Test data was intentionally retained for inspection.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("\nQuota test failed:");
  console.error(error);
  process.exitCode = 1;
});
