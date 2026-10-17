
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

type VerifyBody = {
  paymentId?: unknown;
  qrCode?: unknown;
};

type Slip2GoVerifyResponse = {
  code?: string;
  message?: string;
  data?: {
    referenceId?: string;
    transRef?: string;
    dateTime?: string;
    amount?: number;
    receiver?: {
      account?: {
        name?: string;
        bank?: { account?: string | null };
        proxy?: {
          type?: string | null;
          account?: string | null;
        } | null;
      };
    };
  };
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
  try {
    // 1. Require an authenticated user.
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนตรวจสอบสลิป", 401);
    }

    // 2. Validate input.
    let body: VerifyBody;

    try {
      body = (await request.json()) as VerifyBody;
    } catch {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    if (
      typeof body.paymentId !== "string" ||
      body.paymentId.trim().length === 0 ||
      body.paymentId.length > 100
    ) {
      return jsonError("กรุณาระบุรายการชำระเงิน", 400);
    }

    if (
      typeof body.qrCode !== "string" ||
      body.qrCode.trim().length === 0 ||
      body.qrCode.length > 10000
    ) {
      return jsonError("ไม่พบข้อมูล QR จากสลิป", 400);
    }

    const paymentId = body.paymentId.trim();
    const qrCode = body.qrCode.trim();

    // 3. Load the payment and verify ownership.
    const payment = await prisma.payment.findFirst({
      where: {
        id: paymentId,
        order: {
          userId: session.user.id,
        },
      },
      select: {
        id: true,
        orderId: true,
        provider: true,
        status: true,
        amount: true,
        currency: true,
        expiresAt: true,
        order: {
          select: {
            status: true,
            expiresAt: true,
          },
        },
      },
    });

    if (!payment) {
      return jsonError("ไม่พบรายการชำระเงิน", 404);
    }

    if (payment.provider !== "SLIP2GO") {
      return jsonError("ผู้ให้บริการชำระเงินไม่ถูกต้อง", 400);
    }

    if (payment.status === "PAID" || payment.order.status === "PAID") {
      return jsonError("รายการนี้ได้รับการชำระเงินแล้ว", 409);
    }

    if (payment.status !== "PENDING" || payment.order.status !== "PENDING") {
      return jsonError("รายการนี้ไม่อยู่ในสถานะรอตรวจสอบ", 409);
    }

    const now = new Date();

    if (payment.expiresAt <= now || payment.order.expiresAt <= now) {
      return jsonError("รายการหมดอายุแล้ว กรุณาติดต่อฝ่ายสนับสนุน", 410);
    }

    if (
      payment.currency !== "THB" ||
      !Number.isSafeInteger(payment.amount) ||
      payment.amount <= 0
    ) {
      return jsonError("ข้อมูลยอดชำระไม่ถูกต้อง", 400);
    }

    // 4. Require provider and receiver configuration.
    const apiSecret = process.env.SLIP2GO_API_SECRET;
    const apiBaseUrl = process.env.SLIP2GO_API_BASE_URL;
    const receiverAccountType =
      process.env.SLIP2GO_RECEIVER_ACCOUNT_TYPE;
    const promptPayCode = process.env.PROMPTPAY_CODE;

    if (
      !apiSecret ||
      !apiBaseUrl ||
      !promptPayCode ||
      !["02001", "02003", "02004"].includes(
        receiverAccountType ?? "",
      )
    ) {
      console.error("Slip2Go verification configuration is incomplete.");
      return jsonError("ระบบตรวจสอบสลิปยังตั้งค่าไม่ครบถ้วน", 503);
    }

    let endpoint: URL;

    try {
      endpoint = new URL(
        "/api/verify-slip/qr-code/info",
        apiBaseUrl,
      );

      if (endpoint.protocol !== "https:") {
        return jsonError("การตั้งค่าผู้ให้บริการไม่ปลอดภัย", 503);
      }
    } catch {
      return jsonError("การตั้งค่าผู้ให้บริการไม่ถูกต้อง", 503);
    }

    // 5. Verify with Slip2Go.
    const providerResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: apiSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        payload: {
          qrCode,
          checkCondition: {
            checkDuplicate: true,
            checkReceiver: [
              {
                accountType: receiverAccountType,
                accountNumber: promptPayCode,
              },
            ],
            checkAmount: {
              type: "eq",
              amount: payment.amount.toFixed(2),
            },
          },
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    if (!providerResponse.ok) {
      console.error(
        "Slip2Go verification returned HTTP status:",
        providerResponse.status,
      );

      return jsonError("ผู้ให้บริการยังตรวจสอบสลิปไม่ได้ กรุณาลองใหม่", 502);
    }

    const result =
      (await providerResponse.json()) as Slip2GoVerifyResponse;

    // Slip2Go success code documented for a verified slip: 200000.
    if (result.code !== "200000" || !result.data) {
      return jsonError(
        "ไม่สามารถยืนยันสลิปได้ กรุณาตรวจสอบสลิปและยอดเงิน",
        422,
      );
    }

    const slip = result.data;
    const verifiedAmount = slip.amount;

    if (
      typeof slip.transRef !== "string" ||
      slip.transRef.length === 0 ||
      typeof slip.referenceId !== "string" ||
      slip.referenceId.length === 0 ||
      typeof verifiedAmount !== "number" ||
      !Number.isFinite(verifiedAmount) ||
      Math.round(verifiedAmount * 100) !== payment.amount * 100
    ) {
      return jsonError("ข้อมูลสลิปไม่ตรงกับรายการชำระเงิน", 422);
    }

    // 6. Save verification and mark payment/order as paid atomically.
    // Unique indexes on provider transaction/slip references prevent reuse.
    try {
      await prisma.$transaction(async (tx) => {
        const paymentUpdate = await tx.payment.updateMany({
          where: {
            id: payment.id,
            status: "PENDING",
            expiresAt: { gt: new Date() },
            order: {
              status: "PENDING",
              expiresAt: { gt: new Date() },
            },
          },
          data: {
            status: "PAID",
            providerTransactionId: slip.transRef,
            slipReference: slip.referenceId,
            verifiedAmount: payment.amount,
            verificationResponse:
              result as Prisma.InputJsonValue,
            verificationError: null,
            verifiedAt: new Date(),
            paidAt: new Date(),
          },
        });

        if (paymentUpdate.count !== 1) {
          throw new Error("PAYMENT_STATE_CHANGED");
        }

        const orderUpdate = await tx.order.updateMany({
          where: {
            id: payment.orderId,
            status: "PENDING",
            expiresAt: { gt: new Date() },
          },
          data: {
            status: "PAID",
            paidAt: new Date(),
          },
        });

        if (orderUpdate.count !== 1) {
          throw new Error("ORDER_STATE_CHANGED");
        }
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return jsonError("สลิปนี้ถูกใช้ไปแล้ว", 409);
      }

      if (
        error instanceof Error &&
        (error.message === "PAYMENT_STATE_CHANGED" ||
          error.message === "ORDER_STATE_CHANGED")
      ) {
        return jsonError(
          "สถานะรายการเปลี่ยนแปลงแล้ว กรุณาตรวจสอบอีกครั้ง",
          409,
        );
      }

      throw error;
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          paymentId: payment.id,
          status: "PAID",
          amount: payment.amount,
          currency: payment.currency,
          verifiedAt: new Date().toISOString(),
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to verify billing payment:", error);

    return jsonError("ไม่สามารถตรวจสอบสลิปได้ในขณะนี้", 500);
  }
}
