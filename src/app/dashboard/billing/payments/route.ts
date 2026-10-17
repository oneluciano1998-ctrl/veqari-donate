
import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

type CreatePaymentBody = {
  orderId?: unknown;
};

type Slip2GoQrResponse = {
  code?: string;
  message?: string;
  data?: {
    qrCode?: string;
    accountName?: string;
    amount?: string;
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
      return jsonError("กรุณาเข้าสู่ระบบก่อนชำระเงิน", 401);
    }

    // 2. Validate request body.
    let body: CreatePaymentBody;

    try {
      body = (await request.json()) as CreatePaymentBody;
    } catch {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    if (
      typeof body.orderId !== "string" ||
      body.orderId.trim().length === 0 ||
      body.orderId.length > 100
    ) {
      return jsonError("กรุณาระบุคำสั่งซื้อ", 400);
    }

    const orderId = body.orderId.trim();

    // 3. Load the order belonging to the current user.
    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: session.user.id,
      },
      select: {
        id: true,
        orderNumber: true,
        amount: true,
        currency: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!order) {
      return jsonError("ไม่พบคำสั่งซื้อ", 404);
    }

    if (order.status !== "PENDING") {
      return jsonError("คำสั่งซื้อนี้ไม่อยู่ในสถานะรอชำระเงิน", 409);
    }

    const now = new Date();

    if (order.expiresAt <= now) {
      return jsonError("คำสั่งซื้อหมดอายุแล้ว กรุณาสร้างคำสั่งซื้อใหม่", 410);
    }

    if (
      order.currency !== "THB" ||
      !Number.isSafeInteger(order.amount) ||
      order.amount <= 0
    ) {
      return jsonError("ข้อมูลยอดชำระไม่ถูกต้อง", 400);
    }

    // 4. Reuse an existing unexpired pending payment where possible.
    const existingPayment = await prisma.payment.findFirst({
      where: {
        orderId: order.id,
        status: "PENDING",
        expiresAt: { gt: now },
        qrPayload: { not: null },
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        qrPayload: true,
        receiverName: true,
        expiresAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (existingPayment?.qrPayload) {
      return NextResponse.json(
        {
          success: true,
          data: {
            paymentId: existingPayment.id,
            orderNumber: order.orderNumber,
            amount: existingPayment.amount,
            currency: existingPayment.currency,
            qrPayload: existingPayment.qrPayload,
            receiverName: existingPayment.receiverName,
            expiresAt: existingPayment.expiresAt,
          },
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    // 5. Require server-only provider configuration.
    const apiSecret = process.env.SLIP2GO_API_SECRET;
    const apiBaseUrl = process.env.SLIP2GO_API_BASE_URL;
    const promptPayCode = process.env.PROMPTPAY_CODE;
    const promptPayType = process.env.PROMPTPAY_TYPE;
    const accountName = process.env.PROMPTPAY_ACCOUNT_NAME;

    if (
      !apiSecret ||
      !apiBaseUrl ||
      !promptPayCode ||
      !accountName ||
      !["phone_number", "citizen_id", "e_wallet"].includes(
        promptPayType ?? "",
      )
    ) {
      console.error("Billing payment provider configuration is incomplete.");
      return jsonError("ระบบชำระเงินยังตั้งค่าไม่ครบถ้วน", 503);
    }

    let endpoint: URL;

    try {
      endpoint = new URL(
        "/api/qr-payment/generate-qr-code",
        apiBaseUrl,
      );

      if (endpoint.protocol !== "https:") {
        return jsonError("การตั้งค่าผู้ให้บริการชำระเงินไม่ปลอดภัย", 503);
      }
    } catch {
      return jsonError("การตั้งค่าผู้ให้บริการชำระเงินไม่ถูกต้อง", 503);
    }

    // 6. Generate a fixed-amount PromptPay QR with Slip2Go.
    // The amount comes from the server-side order, never from the client.
    const providerResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: apiSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        promptPayCode,
        promptPayType,
        accountName,
        amount: order.amount.toFixed(2),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    if (!providerResponse.ok) {
      console.error(
        "Slip2Go QR generation returned HTTP status:",
        providerResponse.status,
      );
      return jsonError("ไม่สามารถสร้าง QR ชำระเงินได้ในขณะนี้", 502);
    }

    const providerResult =
      (await providerResponse.json()) as Slip2GoQrResponse;

    const qrPayload = providerResult.data?.qrCode;
    const returnedAmount = Number(providerResult.data?.amount);
    const receiverName = providerResult.data?.accountName;

    if (
      providerResult.code !== "200" ||
      typeof qrPayload !== "string" ||
      qrPayload.length === 0 ||
      !Number.isFinite(returnedAmount) ||
      returnedAmount !== order.amount ||
      typeof receiverName !== "string" ||
      receiverName.length === 0
    ) {
      console.error("Slip2Go returned an invalid QR response.");
      return jsonError("ข้อมูล QR จากผู้ให้บริการไม่ถูกต้อง", 502);
    }

    // 7. Do not extend the order's expiry when creating a payment.
    const expiresAt = order.expiresAt;

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        provider: "SLIP2GO",
        status: "PENDING",
        amount: order.amount,
        currency: order.currency,
        qrPayload,
        receiverName,
        receiverAccount: promptPayCode,
        expiresAt,
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        qrPayload: true,
        receiverName: true,
        expiresAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          paymentId: payment.id,
          orderNumber: order.orderNumber,
          amount: payment.amount,
          currency: payment.currency,
          qrPayload: payment.qrPayload,
          receiverName: payment.receiverName,
          expiresAt: payment.expiresAt,
        },
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to create billing payment:", error);

    return jsonError("ไม่สามารถสร้างรายการชำระเงินได้ในขณะนี้", 500);
  }
}
