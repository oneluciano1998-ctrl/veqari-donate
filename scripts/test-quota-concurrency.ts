
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { prisma } from "../src/lib/prisma";
import {
  consumeQuota,
  InsufficientQuotaError,
} from "../src/lib/quota";

const TEST_DATABASE = "veqari_donate_test";
const PREFIX = `quota-concurrency-${randomUUID()}`;

function assert(
  condition: unknown,
  message: string,
): asserts condition {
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
      "Connected to an unexpected database.",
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
      name: "Quota Concurrency Test",
      email: `${id}@example.invalid`,
      emailVerified: true,
    },
  });

  return id;
}

async function testConcurrentDifferentKeys() {
  const userId = await createTestUser("different-keys");
  const requestCount = 10;
  const amountPerRequest = 3;

  const results = await Promise.allSettled(
    Array.from({ length: requestCount }, (_, index) =>
      consumeQuota(
        userId,
        `${PREFIX}-request-${index}`,
        amountPerRequest,
      ),
    ),
  );

  let successCount = 0;
  let insufficientCount = 0;
  let unexpectedErrors = 0;

  for (const result of results) {
    if (result.status === "fulfilled") {
      assert(
        result.value.success &&
          result.value.duplicate === false &&
          result.value.consumed === amountPerRequest,
        "Unexpected successful result.",
      );

      successCount++;
      continue;
    }

    if (result.reason instanceof InsufficientQuotaError) {
      insufficientCount++;
    } else {
      unexpectedErrors++;
      console.error("Unexpected concurrent error:", result.reason);
    }
  }

  assert(
    unexpectedErrors === 0,
    `${unexpectedErrors} unexpected errors occurred.`,
  );

  // FREE quota is 20. Ten requests each ask for 3 units.
  // Exactly six requests can succeed: 18 units total.
  assert(
    successCount === 6,
    `Expected 6 successful requests, got ${successCount}.`,
  );

  assert(
    insufficientCount === 4,
    `Expected 4 insufficient-quota errors, got ${insufficientCount}.`,
  );

  const bucket = await prisma.quotaBucket.findFirstOrThrow({
    where: {
      userId,
      type: "MONTHLY",
    },
  });

  assert(
    bucket.grantedAmount === 20,
    `Expected FREE quota 20, got ${bucket.grantedAmount}.`,
  );

  assert(
    bucket.usedAmount === 18,
    `Expected usedAmount 18, got ${bucket.usedAmount}.`,
  );

  assert(
    bucket.usedAmount >= 0 &&
      bucket.usedAmount <= bucket.grantedAmount,
    "Bucket usage is outside its allowed range.",
  );

  const operations = await prisma.quotaOperation.findMany({
    where: {
      userId,
      idempotencyKey: { startsWith: `consume:${userId}:` },
    },
    select: { id: true, idempotencyKey: true },
  });

  assert(
    operations.length === successCount,
    `Expected ${successCount} committed operations, got ${operations.length}.`,
  );

  const ledger = await prisma.quotaLedger.findMany({
    where: {
      userId,
      type: "CONSUME",
    },
    select: { amount: true, bucketId: true },
  });

  const ledgerTotal = ledger.reduce(
    (total, entry) => total + Math.abs(entry.amount),
    0,
  );

  assert(
    ledgerTotal === 18,
    `Expected ledger total 18, got ${ledgerTotal}.`,
  );

  assert(
    ledger.every((entry) => entry.amount < 0),
    "Every consumption ledger entry must be negative.",
  );

  console.log("PASS: concurrent requests with different keys");
  console.log({
    requests: requestCount,
    succeeded: successCount,
    insufficient: insufficientCount,
    usedAmount: bucket.usedAmount,
    grantedAmount: bucket.grantedAmount,
    ledgerTotal,
    committedOperations: operations.length,
  });
}

async function testConcurrentSameKey() {
  const userId = await createTestUser("same-key");
  const key = `${PREFIX}-same-key`;
  const concurrentCalls = 8;
  const amount = 2;

  const results = await Promise.allSettled(
    Array.from({ length: concurrentCalls }, () =>
      consumeQuota(userId, key, amount),
    ),
  );

  const errors = results.filter(
    (result) => result.status === "rejected",
  );

  assert(
    errors.length === 0,
    `Expected all same-key retries to succeed, got ${errors.length} errors.`,
  );

  const values = results.map((result) => {
    assert(result.status === "fulfilled", "Unexpected rejected result.");
    return result.value;
  });

  const firstRequests = values.filter(
    (value) => value.duplicate === false,
  );
  const duplicateRequests = values.filter(
    (value) => value.duplicate === true,
  );

  assert(
    firstRequests.length === 1,
    `Expected exactly 1 original request, got ${firstRequests.length}.`,
  );

  assert(
    duplicateRequests.length === concurrentCalls - 1,
    `Expected ${concurrentCalls - 1} duplicate results, got ${duplicateRequests.length}.`,
  );

  assert(
    values.every((value) => value.consumed === amount),
    "Every result must report the requested amount.",
  );

  const bucket = await prisma.quotaBucket.findFirstOrThrow({
    where: {
      userId,
      type: "MONTHLY",
    },
  });

  assert(
    bucket.usedAmount === amount,
    `Same-key retries must consume only ${amount} unit(s); got ${bucket.usedAmount}.`,
  );

  const operationCount = await prisma.quotaOperation.count({
    where: {
      idempotencyKey: `consume:${userId}:${key}`,
    },
  });

  assert(
    operationCount === 1,
    `Expected one operation, got ${operationCount}.`,
  );

  const ledger = await prisma.quotaLedger.findMany({
    where: {
      userId,
      type: "CONSUME",
    },
    select: { amount: true },
  });

  assert(
    ledger.reduce((total, entry) => total + Math.abs(entry.amount), 0) === amount,
    "Ledger total must equal one consumption only.",
  );

  console.log("PASS: concurrent retries with the same idempotency key");
  console.log({
    concurrentCalls,
    originalRequests: firstRequests.length,
    duplicateRequests: duplicateRequests.length,
    usedAmount: bucket.usedAmount,
    committedOperations: operationCount,
  });
}

async function main() {
  await assertTestDatabase();
  console.log(`Database guard passed: ${TEST_DATABASE}`);

  try {
    await testConcurrentDifferentKeys();
    await testConcurrentSameKey();

    console.log("\nAll concurrency tests passed.");
    console.log(`Test data prefix: ${PREFIX}`);
    console.log("Test data was intentionally retained.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("\nQuota concurrency test failed:");
  console.error(error);
  process.exitCode = 1;
});
