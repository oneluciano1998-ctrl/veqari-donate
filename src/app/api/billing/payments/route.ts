
import { NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

const SLIP2GO_TIMEOUT_MS = 15_000;

type GenerateQrResponse = {
  code?: unknown;
  message?: unknown;
  data?: {
    qrImageLink?: unknown;
    accountName?: unknown;
    amount?: unknown;
  };
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

function getSlip2GoBaseUrl(): string | null {
  const value = process.env.SLIP2GO_API_BASE_URL?.trim();

  if (!value) return null;

  try {
    const url = new URL(value);

    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (url.search || url.hash) return null;

    return url.origin;
  } catch {
    return null;
  }
}

function isValidImageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนชำระเงิน", 401);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("orderId" in body) ||
      typeof body.orderId !== "string" ||
      body.orderId.trim().length === 0 ||
      body.orderId.length > 100
    ) {
      return jsonError("กรุณาระบุรหัสคำสั่งซื้อให้ถูกต้อง", 400);
    }

    const orderId = body.orderId.trim();

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: session.user.id,
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        status: true,
        expiresAt: true,
        payments: {
          where: {
            status: "PENDING",
          },
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
          select: {
            id: true,
            amount: true,
            currency: true,
            qrImageData: true,
            receiverName: true,
            expiresAt: true,
          },
        },
      },
    });

    if (!order) {
      return jsonError("ไม่พบคำสั่งซื้อ", 404);
    }

    const now = new Date();

    if (order.status !== "PENDING") {
      return jsonError("คำสั่งซื้อนี้ไม่อยู่ในสถานะรอชำระเงิน", 409);
    }

    if (order.expiresAt <= now) {
      return jsonError("คำสั่งซื้อหมดอายุแล้ว กรุณาสร้างคำสั่งซื้อใหม่", 410);
    }

    if (
      !Number.isSafeInteger(order.amount) ||
      order.amount <= 0 ||
      order.currency !== "THB"
    ) {
      return jsonError("ยอดเงินของคำสั่งซื้อไม่ถูกต้อง", 400);
    }

    const existingPayment = order.payments[0];

    if (
      existingPayment &&
      existingPayment.amount === order.amount &&
      existingPayment.currency === order.currency &&
      existingPayment.expiresAt > now &&
      isValidImageUrl(existingPayment.qrImageData)
    ) {
      return NextResponse.json(
        {
          success: true,
          data: {
            paymentId: existingPayment.id,
            orderId: order.id,
            amount: existingPayment.amount,
            currency: existingPayment.currency,
            qrImageUrl: existingPayment.qrImageData,
            receiverName: existingPayment.receiverName,
            expiresAt: existingPayment.expiresAt,
          },
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    const apiSecret = process.env.SLIP2GO_API_SECRET?.trim();
    const baseUrl = getSlip2GoBaseUrl();
    const promptPayCode = process.env.PROMPTPAY_CODE?.trim();
    const promptPayType = process.env.PROMPTPAY_TYPE?.trim();
    const promptPayAccountName =
      process.env.PROMPTPAY_ACCOUNT_NAME?.trim();

    if (
      !apiSecret ||
      !baseUrl ||
      !promptPayCode ||
      !promptPayAccountName ||
      !["phone_number", "citizen_id", "e_wallet"].includes(
        promptPayType ?? "",
      )
    ) {
      console.error("Billing QR configuration is incomplete.");
      return jsonError("ระบบสร้าง QR ยังตั้งค่าไม่ครบ", 503);
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      SLIP2GO_TIMEOUT_MS,
    );

    let providerResponse: Response;

    try {
      providerResponse = await fetch(
        `${baseUrl}/api/qr-payment/generate-qr-image-link`,
        {
          method: "POST",
          headers: {
            Authorization: apiSecret,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            promptPayCode,
            promptPayType,
            accountName: promptPayAccountName,
            amount: order.amount.toFixed(2),
          }),
          cache: "no-store",
          signal: controller.signal,
        },
      );
    } catch (error) {
      console.error(
        "Slip2Go QR request failed:",
        error instanceof Error ? error.name : "Unknown error",
      );

      return jsonError("ไม่สามารถติดต่อระบบสร้าง QR ได้", 502);
    } finally {
      clearTimeout(timeout);
    }

    if (!providerResponse.ok) {
      console.error(
        "Slip2Go QR request returned HTTP",
        providerResponse.status,
      );

      return jsonError("ผู้ให้บริการไม่สามารถสร้าง QR ได้", 502);
    }

    let providerResult: GenerateQrResponse;

    try {
      providerResult =
        (await providerResponse.json()) as GenerateQrResponse;
    } catch {
      return jsonError("ได้รับข้อมูลตอบกลับจากผู้ให้บริการไม่ถูกต้อง", 502);
    }

    const qrImageUrl = providerResult.data?.qrImageLink;
    const receiverName = providerResult.data?.accountName;
    const providerAmount = providerResult.data?.amount;

    if (
      providerResult.code !== "200" ||
      !isValidImageUrl(qrImageUrl) ||
      typeof receiverName !== "string" ||
      receiverName.trim().length === 0 ||
      typeof providerAmount !== "string" ||
      !Number.isFinite(Number(providerAmount)) ||
      Math.abs(Number(providerAmount) - order.amount) > 0.001
    ) {
      console.error("Slip2Go returned an invalid QR response.");
      return jsonError("ข้อมูล QR ไม่ตรงกับคำสั่งซื้อ", 502);
    }

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        provider: "SLIP2GO",
        status: "PENDING",
        amount: order.amount,
        currency: order.currency,
        qrImageData: qrImageUrl,
        receiverName: receiverName.trim(),
        receiverAccount: promptPayCode,
        expiresAt: order.expiresAt,
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        qrImageData: true,
        receiverName: true,
        expiresAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          paymentId: payment.id,
          orderId: order.id,
          amount: payment.amount,
          currency: payment.currency,
          qrImageUrl: payment.qrImageData,
          receiverName: payment.receiverName,
          expiresAt: payment.expiresAt,
        },
      },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to create billing QR:", error);
    return jsonError("ไม่สามารถสร้าง QR สำหรับชำระเงินได้", 500);
  }
}
