import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";

import { getAuthorizationPrincipal } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

const SLIP_VERIFICATION_IN_PROGRESS = "SLIP_VERIFICATION_IN_PROGRESS:";
const SLIP_VERIFICATION_REQUIRES_MANUAL_REVIEW =
  "SLIP_VERIFICATION_REQUIRES_MANUAL_REVIEW:";
const TRANSACTION_MAX_WAIT_MS = 10_000;
const TRANSACTION_TIMEOUT_MS = 10_000;

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

type OrderResponse = {
  id: string;
  orderNumber: string;
  planName: string;
  amount: number;
  currency: string;
  status: string;
  expiresAt: Date;
  paidAt: Date | null;
  createdAt: Date;
  payments: Array<{
    id: string;
    status: string;
    amount: number;
    currency: string;
    receiverName: string | null;
    expiresAt: Date;
    paidAt: Date | null;
    verifiedAt: Date | null;
    createdAt: Date;
    verificationError: string | null;
  }>;
};

type OrderExpiryResult =
  | { kind: "not-found" }
  | { kind: "found"; order: OrderResponse };

function jsonError(message: string, status: number) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    {
      status,
      headers: NO_STORE_HEADERS,
    },
  );
}

function requiresManualReview(verificationError: string | null): boolean {
  return (
    verificationError?.startsWith(SLIP_VERIFICATION_IN_PROGRESS) === true ||
    verificationError?.startsWith(
      SLIP_VERIFICATION_REQUIRES_MANUAL_REVIEW,
    ) === true
  );
}

async function findOrder(
  orderId: string,
  userId: string,
  tx: Prisma.TransactionClient,
): Promise<OrderResponse | null> {
  return tx.order.findFirst({
    where: {
      id: orderId,
      userId,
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
      payments: {
        select: {
          id: true,
          status: true,
          amount: true,
          currency: true,
          receiverName: true,
          expiresAt: true,
          paidAt: true,
          verifiedAt: true,
          createdAt: true,
          verificationError: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  }) as Promise<OrderResponse | null>;
}

/**
 * Expire an order only when it is still PENDING and past its expiry time.
 * Lock the Order before inspecting or updating its Payments, matching the
 * lock order used by QR reservation and slip verification. VERIFYING/PAID
 * payments and explicit slip-verification markers block automatic expiry.
 */
async function getOrderAndSafelyExpire(
  orderId: string,
  userId: string,
): Promise<OrderExpiryResult> {
  return prisma.$transaction(
    async (tx): Promise<OrderExpiryResult> => {
      // Serialize expiry against QR creation, which also locks the Order row.
      const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT "id"
          FROM "orders"
          WHERE "id" = ${orderId}
            AND "userId" = ${userId}
          FOR UPDATE
        `,
      );

      if (lockedOrders.length !== 1) {
        return { kind: "not-found" };
      }

      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          userId,
        },
        select: {
          id: true,
          status: true,
          expiresAt: true,
        },
      });

      if (!order) {
        return { kind: "not-found" };
      }

      const now = new Date();
      if (order.status !== "PENDING" || order.expiresAt > now) {
        const currentOrder = await findOrder(orderId, userId, tx);
        return currentOrder
          ? { kind: "found", order: currentOrder }
          : { kind: "not-found" };
      }

      // Read all payments. The conditional updates below compare their current
      // status and verificationError, so a concurrent verification claim cannot
      // be overwritten using a stale read.
      const payments = await tx.payment.findMany({
        where: {
          orderId,
        },
        select: {
          id: true,
          status: true,
          expiresAt: true,
          verificationError: true,
        },
      });

      if (
        payments.some(
          (payment) =>
            payment.status === "VERIFYING" ||
            payment.status === "PAID" ||
            requiresManualReview(payment.verificationError),
        )
      ) {
        const currentOrder = await findOrder(orderId, userId, tx);
        return currentOrder
          ? { kind: "found", order: currentOrder }
          : { kind: "not-found" };
      }

      for (const payment of payments) {
        if (payment.status !== "PENDING" || payment.expiresAt > now) {
          continue;
        }

        await tx.payment.updateMany({
          where: {
            id: payment.id,
            orderId,
            status: "PENDING",
            expiresAt: { lte: now },
            verificationError: payment.verificationError,
          },
          data: {
            status: "EXPIRED",
            verificationError: "Payment expired after its expiry time.",
          },
        });
      }

      // Re-check after the conditional Payment updates. If verification started
      // concurrently, leave the Order open for reconciliation instead.
      const finalPayments = await tx.payment.findMany({
        where: {
          orderId,
        },
        select: {
          status: true,
          verificationError: true,
        },
      });

      if (
        finalPayments.some(
          (payment) =>
            payment.status === "VERIFYING" ||
            payment.status === "PAID" ||
            requiresManualReview(payment.verificationError),
        )
      ) {
        const currentOrder = await findOrder(orderId, userId, tx);
        return currentOrder
          ? { kind: "found", order: currentOrder }
          : { kind: "not-found" };
      }

      await tx.order.updateMany({
        where: {
          id: orderId,
          userId,
          status: "PENDING",
          expiresAt: { lte: now },
        },
        data: {
          status: "EXPIRED",
        },
      });

      const refreshedOrder = await findOrder(orderId, userId, tx);
      return refreshedOrder
        ? { kind: "found", order: refreshedOrder }
        : { kind: "not-found" };
    },
    {
      maxWait: TRANSACTION_MAX_WAIT_MS,
      timeout: TRANSACTION_TIMEOUT_MS,
    },
  );
}

export async function GET(
  _request: Request,
  { params }: RouteContext,
) {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return jsonError("กรุณาเข้าสู่ระบบ", 401);
    }

    const { orderId } = await params;

    if (
      typeof orderId !== "string" ||
      orderId.trim().length === 0 ||
      orderId.length > 100
    ) {
      return jsonError("รหัสคำสั่งซื้อไม่ถูกต้อง", 400);
    }

    const result = await getOrderAndSafelyExpire(
      orderId.trim(),
      principal.userId,
    );

    if (result.kind === "not-found") {
      return jsonError("ไม่พบคำสั่งซื้อ", 404);
    }

    const order = result.order;
    const now = new Date();
    const hasManualReviewPayment = order.payments.some((payment) =>
      requiresManualReview(payment.verificationError),
    );
    const hasVerifyingPayment = order.payments.some(
      (payment) => payment.status === "VERIFYING",
    );
    const hasPaidPayment = order.payments.some(
      (payment) => payment.status === "PAID",
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          id: order.id,
          orderNumber: order.orderNumber,
          planName: order.planName,
          amount: order.amount,
          currency: order.currency,
          status: order.status,
          expiresAt: order.expiresAt,
          paidAt: order.paidAt,
          createdAt: order.createdAt,
          isExpired:
            order.status === "PENDING" &&
            order.expiresAt <= now &&
            !hasManualReviewPayment &&
            !hasVerifyingPayment &&
            !hasPaidPayment,
          requiresManualReview: hasManualReviewPayment || hasPaidPayment,
          payment: order.payments[0] ?? null,
        },
      },
      {
        status: 200,
        headers: NO_STORE_HEADERS,
      },
    );
  } catch (error: unknown) {
    console.error("Failed to retrieve billing order status:", error);
    return jsonError("ไม่สามารถตรวจสอบสถานะคำสั่งซื้อได้", 500);
  }
}
