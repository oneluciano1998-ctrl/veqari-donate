import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { parseBillingDocumentInput } from "@/lib/billing-document-input";
import { prisma } from "@/lib/prisma";
import { addBangkokCalendarMonths } from "@/lib/quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

const ORDER_EXPIRY_MINUTES = 15;
const SLIP_VERIFICATION_IN_PROGRESS_PREFIX = "SLIP_VERIFICATION_IN_PROGRESS:";
const SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX =
  "SLIP_VERIFICATION_REQUIRES_MANUAL_REVIEW:";
const TRANSACTION_MAX_WAIT_MS = 10_000;
const TRANSACTION_TIMEOUT_MS = 10_000;

const IDEMPOTENCY_KEY_MIN_LENGTH = 16;
const IDEMPOTENCY_KEY_MAX_LENGTH = 128;

function hashValue(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function buildOrderResponse(order: {
  id: string;
  orderNumber: string;
  planId: string;
  planName: string;
  amount: number;
  currency: string;
  status: string;
  expiresAt: Date;
  productType: "SUBSCRIPTION" | "QUOTA_PACK";
  monthlyQuotaSnapshot: number;
  quotaAmountSnapshot: number;
  durationMonthsSnapshot: number;
  createdAt: Date;
}) {
  const estimatedCycle =
    order.productType === "SUBSCRIPTION"
      ? {
          startsAt: order.createdAt,
          endsAt: addBangkokCalendarMonths(
            order.createdAt,
            order.durationMonthsSnapshot,
          ),
        }
      : null;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    planId: order.planId,
    planName: order.planName,
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    expiresAt: order.expiresAt,
    productType: order.productType,
    monthlyQuotaSnapshot: order.monthlyQuotaSnapshot,
    quotaAmountSnapshot: order.quotaAmountSnapshot,
    durationMonthsSnapshot: order.durationMonthsSnapshot,
    createdAt: order.createdAt,
    estimatedCycle,
  };
}

function jsonOrderResponse(
  order: Parameters<typeof buildOrderResponse>[0],
  status: number,
  replayed = false,
) {
  return NextResponse.json(
    {
      success: true,
      data: buildOrderResponse(order),
    },
    {
      status,
      headers: {
        ...NO_STORE_HEADERS,
        ...(replayed ? { "Idempotency-Replayed": "true" } : {}),
      },
    },
  );
}

type CreateOrderBody = {
  planCode?: unknown;
  document?: unknown;
};

function createOrderNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomPart = randomUUID()
    .replace(/-/g, "")
    .slice(0, 8)
    .toUpperCase();

  return `VQ-${timestamp}-${randomPart}`;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

function hasUnresolvedSlipVerification(verificationError: string | null) {
  return (
    verificationError?.startsWith(SLIP_VERIFICATION_IN_PROGRESS_PREFIX) === true ||
    verificationError?.startsWith(SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX) === true
  );
}

/**
 * Expire stale orders using the same lock order as QR reservation, single-order
 * expiry, and slip verification: lock the Order first, then inspect/update its
 * Payments. The external provider is never called from this transaction.
 *
 * Any VERIFYING/PAID payment or explicit slip-verification marker blocks
 * automatic expiry so uncertain payment outcomes remain available for review.
 */
async function expireEligibleOrders(userId: string, now: Date): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      const expiredOrders = await tx.order.findMany({
        where: {
          userId,
          status: "PENDING",
          expiresAt: { lte: now },
        },
        select: { id: true },
        orderBy: { expiresAt: "asc" },
        take: 100,
      });

      for (const candidate of expiredOrders) {
        // Always acquire the Order lock before reading or writing its Payments.
        // Other billing routes must follow this same order to reduce deadlocks.
        const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`
            SELECT "id"
            FROM "orders"
            WHERE "id" = ${candidate.id}
              AND "userId" = ${userId}
              AND "status" = 'PENDING'
              AND "expiresAt" <= ${now}
            FOR UPDATE
          `,
        );

        if (lockedOrders.length !== 1) continue;

        const payments = await tx.payment.findMany({
          where: { orderId: candidate.id },
          select: {
            id: true,
            status: true,
            expiresAt: true,
            verificationError: true,
          },
        });

        const hasUnresolvedPayment = payments.some(
          (payment) =>
            payment.status === "VERIFYING" ||
            payment.status === "PAID" ||
            hasUnresolvedSlipVerification(payment.verificationError),
        );

        if (hasUnresolvedPayment) {
          // Preserve the entire order for reconciliation. Do not expire a
          // different Payment attached to the same unresolved Order.
          continue;
        }

        for (const payment of payments) {
          if (payment.status !== "PENDING" || payment.expiresAt > now) {
            continue;
          }

          if (hasUnresolvedSlipVerification(payment.verificationError)) {
            continue;
          }

          await tx.payment.updateMany({
            where: {
              id: payment.id,
              orderId: candidate.id,
              status: "PENDING",
              expiresAt: { lte: now },
              verificationError: payment.verificationError,
            },
            data: {
              status: "EXPIRED",
              verificationError: "Payment expired after its order deadline.",
            },
          });
        }

        // Final relational guard protects against unexpected inconsistent rows.
        await tx.order.updateMany({
          where: {
            id: candidate.id,
            userId,
            status: "PENDING",
            expiresAt: { lte: now },
            payments: {
              none: {
                OR: [
                  { status: { in: ["VERIFYING", "PAID"] } },
                  {
                    verificationError: {
                      startsWith: SLIP_VERIFICATION_IN_PROGRESS_PREFIX,
                    },
                  },
                  {
                    verificationError: {
                      startsWith: SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX,
                    },
                  },
                ],
              },
            },
          },
          data: { status: "EXPIRED" },
        });
      }
    },
    {
      maxWait: TRANSACTION_MAX_WAIT_MS,
      timeout: TRANSACTION_TIMEOUT_MS,
    },
  );
}

// GET: Retrieve the current user's order history and expire safe stale orders.
export async function GET() {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return jsonError("กรุณาเข้าสู่ระบบ", 401);
    }

    const now = new Date();
    await expireEligibleOrders(principal.userId, now);
    const orders = await prisma.order.findMany({
      where: {
        userId: principal.userId,
      },
      select: {
        id: true,
        orderNumber: true,
        planName: true,
        amount: true,
        currency: true,
        status: true,
        expiresAt: true,
        paidAt: true,
        createdAt: true,
        productType: true,
        durationMonthsSnapshot: true,
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
            currency: true,
            expiresAt: true,
            paidAt: true,
            verifiedAt: true,
            createdAt: true,
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 100,
    });

    return NextResponse.json(
      {
        success: true,
        data: orders.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          planName: order.planName,
          amount: order.amount,
          currency: order.currency,
          status: order.status,
          expiresAt: order.expiresAt,
          paidAt: order.paidAt,
          createdAt: order.createdAt,
          productType: order.productType,
          estimatedCycle:
            order.status === "PENDING" &&
            order.productType === "SUBSCRIPTION"
              ? {
                  startsAt: now,
                  endsAt: addBangkokCalendarMonths(
                    now,
                    order.durationMonthsSnapshot,
                  ),
                }
              : null,
          payment: order.payments[0] ?? null,
        })),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve billing orders:", error);
    return jsonError("ไม่สามารถดึงประวัติคำสั่งซื้อได้", 500);
  }
}

// POST: Create an order using server-side plan data and an idempotency key.
export async function POST(request: Request) {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนสร้างคำสั่งซื้อ", 401);
    }

    const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
    if (
      idempotencyKey.length < IDEMPOTENCY_KEY_MIN_LENGTH ||
      idempotencyKey.length > IDEMPOTENCY_KEY_MAX_LENGTH ||
      !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)
    ) {
      return jsonError("คำขอสร้างคำสั่งซื้อไม่มี Idempotency Key ที่ถูกต้อง", 400);
    }

    let body: CreateOrderBody;

    try {
      body = (await request.json()) as CreateOrderBody;
    } catch {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    if (
      typeof body.planCode !== "string" ||
      body.planCode.trim().length === 0 ||
      body.planCode.length > 50
    ) {
      return jsonError("กรุณาระบุแพ็กเกจที่ต้องการซื้อ", 400);
    }

    const billingDocument = parseBillingDocumentInput(body.document);
    if (!billingDocument.success) {
      return jsonError(billingDocument.message, 400);
    }

    const normalizedPlanCode = body.planCode.trim();
    const idempotencyKeyHash = hashValue(idempotencyKey);
    const requestFingerprint = hashValue(
      JSON.stringify({
        planCode: normalizedPlanCode,
        document: billingDocument.data,
      }),
    );

    const existingOrder = await prisma.order.findUnique({
      where: {
        userId_idempotencyKeyHash: {
          userId: principal.userId,
          idempotencyKeyHash,
        },
      },
      select: {
        id: true,
        orderNumber: true,
        planId: true,
        planName: true,
        amount: true,
        currency: true,
        status: true,
        expiresAt: true,
        productType: true,
        monthlyQuotaSnapshot: true,
        quotaAmountSnapshot: true,
        durationMonthsSnapshot: true,
        createdAt: true,
        requestFingerprint: true,
      },
    });

    if (existingOrder) {
      if (existingOrder.requestFingerprint !== requestFingerprint) {
        return jsonError(
          "Idempotency Key นี้ถูกใช้กับข้อมูลคำสั่งซื้ออื่นแล้ว กรุณาเริ่มรายการใหม่",
          409,
        );
      }

      return jsonOrderResponse(existingOrder, 200, true);
    }

    const plan = await prisma.plan.findFirst({
      where: {
        code: normalizedPlanCode,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        price: true,
        currency: true,
        productType: true,
        monthlyQuota: true,
        quotaAmount: true,
        durationMonths: true,
      },
    });

    if (!plan) {
      return jsonError("ไม่พบแพ็กเกจหรือแพ็กเกจไม่พร้อมให้บริการ", 404);
    }

    if (
      !Number.isSafeInteger(plan.price) ||
      plan.price <= 0 ||
      plan.currency !== "THB" ||
      (plan.productType === "SUBSCRIPTION" &&
        (!Number.isSafeInteger(plan.monthlyQuota) ||
          plan.monthlyQuota < 0 ||
          !Number.isSafeInteger(plan.durationMonths) ||
          plan.durationMonths < 1 ||
          plan.durationMonths > 24)) ||
      (plan.productType === "QUOTA_PACK" &&
        (!Number.isSafeInteger(plan.quotaAmount) || plan.quotaAmount <= 0))
    ) {
      return jsonError("ข้อมูลราคาแพ็กเกจหรือโควตาไม่ถูกต้อง", 400);
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + ORDER_EXPIRY_MINUTES * 60 * 1000,
    );

    const createOrderData = {
      orderNumber: createOrderNumber(),
      userId: principal.userId,
      planId: plan.id,
      planName: plan.name,
      amount: plan.price,
      currency: plan.currency,
      status: "PENDING" as const,
      expiresAt,
      productType: plan.productType,
      monthlyQuotaSnapshot: plan.monthlyQuota,
      quotaAmountSnapshot: plan.quotaAmount,
      durationMonthsSnapshot: plan.durationMonths,
      idempotencyKeyHash,
      requestFingerprint,
      billingDocumentRequest: {
        create: {
          userId: principal.userId,
          documentType: "RECEIPT" as const,
          buyerType: billingDocument.data.buyerType,
          buyerName: billingDocument.data.buyerName,
          buyerEmail: billingDocument.data.buyerEmail,
          buyerAddress: billingDocument.data.buyerAddress,
          taxId: billingDocument.data.taxId,
          branchCode: billingDocument.data.branchCode,
          status: "REQUESTED" as const,
        },
      },
    };

    let order: Parameters<typeof buildOrderResponse>[0];
    try {
      order = await prisma.order.create({
        data: createOrderData,
        select: {
          id: true,
          orderNumber: true,
          planId: true,
          planName: true,
          amount: true,
          currency: true,
          status: true,
          expiresAt: true,
          productType: true,
          monthlyQuotaSnapshot: true,
          quotaAmountSnapshot: true,
          durationMonthsSnapshot: true,
          createdAt: true,
        },
      });
    } catch (error: unknown) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      // A concurrent request with the same key may have won the unique-index race.
      const racedOrder = await prisma.order.findUnique({
        where: {
          userId_idempotencyKeyHash: {
            userId: principal.userId,
            idempotencyKeyHash,
          },
        },
        select: {
          id: true,
          orderNumber: true,
          planId: true,
          planName: true,
          amount: true,
          currency: true,
          status: true,
          expiresAt: true,
          productType: true,
          monthlyQuotaSnapshot: true,
          quotaAmountSnapshot: true,
          durationMonthsSnapshot: true,
          createdAt: true,
          requestFingerprint: true,
        },
      });

      if (!racedOrder) {
        throw error;
      }

      if (racedOrder.requestFingerprint !== requestFingerprint) {
        return jsonError(
          "Idempotency Key นี้ถูกใช้กับข้อมูลคำสั่งซื้ออื่นแล้ว กรุณาเริ่มรายการใหม่",
          409,
        );
      }

      return jsonOrderResponse(racedOrder, 200, true);
    }

    return jsonOrderResponse(order, 201);
  } catch (error: unknown) {
    console.error("Failed to create billing order:", error);
    return jsonError("ไม่สามารถสร้างคำสั่งซื้อได้ในขณะนี้", 500);
  }
}
