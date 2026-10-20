
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import QRCode from "qrcode";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

const SLIP2GO_TIMEOUT_MS = 15_000;
const TRANSACTION_MAX_WAIT_MS = 10_000;
const TRANSACTION_TIMEOUT_MS = 10_000;

type GenerateQrResponse = {
  code?: unknown;
  message?: unknown;
  data?: {
    qrCode?: unknown;
    accountName?: unknown;
    amount?: unknown;
  };
};

type CheckoutData = {
  paymentId: string;
  orderId: string;
  amount: number;
  currency: string;
  qrImageUrl: string;
  receiverName: string | null;
  expiresAt: Date;
};

type RouteResult =
  | {
      kind: "error";
      message: string;
      status: number;
    }
  | {
      kind: "success";
      data: CheckoutData;
      status: number;
    }
  | {
      kind: "reserved";
      paymentId: string;
      orderId: string;
      amount: number;
      currency: string;
      expiresAt: Date;
      receiverAccount: string;
      isNewReservation: boolean;
    };

type RecoveryResult = Exclude<RouteResult, { kind: "reserved" }>;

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

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

function isValidQrImage(value: unknown): value is string {
  if (typeof value !== "string") return false;

  if (
    value.startsWith("data:image/png;base64,") &&
    value.length > "data:image/png;base64,".length
  ) {
    return true;
  }

  try {
    const url = new URL(value);

    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isValidPayload(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 4096
  );
}

async function createQrImageDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    type: "image/png",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
  });
}

function success(data: CheckoutData, status: number) {
  return NextResponse.json(
    { success: true, data },
    { status, headers: NO_STORE_HEADERS },
  );
}

async function failReservation(
  paymentId: string,
  message: string,
): Promise<void> {
  await prisma.payment.updateMany({
    where: {
      id: paymentId,
      status: "VERIFYING",
      qrPayload: null,
    },
    data: {
      status: "FAILED",
      verificationError: message,
    },
  });
}

/**
 * Expire a QR reservation only when its payload was saved but it never became
 * an active PENDING payment before its own expiry. Lock Order first to preserve
 * the billing lock order used by the other routes. The payload remains stored
 * as evidence; this function does not claim that money was or was not received.
 */
async function expireUnactivatedQrIfExpired(
  paymentId: string,
  orderId: string,
  qrPayload: string,
): Promise<boolean> {
  const now = new Date();

  return prisma.$transaction(
    async (tx) => {
      const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT "id"
          FROM "orders"
          WHERE "id" = ${orderId}
            AND "status" = 'PENDING'
          FOR UPDATE
        `,
      );

      if (lockedOrders.length !== 1) return false;

      const updated = await tx.payment.updateMany({
        where: {
          id: paymentId,
          orderId,
          status: "VERIFYING",
          qrPayload,
          expiresAt: { lte: now },
          verificationError: null,
        },
        data: {
          status: "EXPIRED",
          verificationError:
            "QR was generated but never activated before expiry. Payment receipt was not verified by this route; manual reconciliation may be needed if funds were sent.",
        },
      });

      return updated.count === 1;
    },
    {
      maxWait: TRANSACTION_MAX_WAIT_MS,
      timeout: TRANSACTION_TIMEOUT_MS,
    },
  );
}

async function recoverReservedQr(
  payment: {
    id: string;
    orderId: string;
    amount: number;
    currency: string;
    qrPayload: string | null;
    qrImageData: string | null;
    receiverName: string | null;
    expiresAt: Date;
  },
): Promise<RecoveryResult> {
  if (!isValidPayload(payment.qrPayload)) {
    return {
      kind: "error",
      message:
        "รายการนี้กำลังสร้าง QR หรือรอการตรวจสอบผล กรุณารอสักครู่ก่อนลองใหม่",
      status: 409,
    };
  }

  if (payment.expiresAt <= new Date()) {
    try {
      await expireUnactivatedQrIfExpired(
        payment.id,
        payment.orderId,
        payment.qrPayload,
      );
    } catch (error) {
      console.error(
        "Failed to expire an unactivated QR reservation:",
        error instanceof Error ? error.message : "Unknown error",
      );
    }

    return {
      kind: "error",
      message: "QR หมดอายุแล้ว กรุณาติดต่อผู้ดูแลเพื่อตรวจสอบรายการ",
      status: 409,
    };
  }

  let image = payment.qrImageData;

  if (
    !isValidQrImage(image) ||
    !image.startsWith("data:image/png;base64,")
  ) {
    try {
      image = await createQrImageDataUrl(payment.qrPayload);
    } catch (error) {
      console.error(
        "Failed to recover reserved QR image:",
        error instanceof Error ? error.message : "Unknown error",
      );

      return {
        kind: "error",
        message: "ไม่สามารถกู้คืนภาพ QR ได้ กรุณาลองใหม่ภายหลัง",
        status: 500,
      };
    }
  }

  // Re-check and activate under the same lock order used by the other
  // billing routes: Order first, then Payment. The Order must still be
  // payable; a valid QR payload alone is not enough to reactivate a payment.
  const activationAt = new Date();
  const updated = await prisma.$transaction(
    async (tx) => {
      const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT "id"
          FROM "orders"
          WHERE "id" = ${payment.orderId}
            AND "status" = 'PENDING'
            AND "expiresAt" > ${activationAt}
          FOR UPDATE
        `,
      );

      if (lockedOrders.length !== 1) return 0;

      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          orderId: payment.orderId,
          status: "VERIFYING",
          qrPayload: payment.qrPayload,
          expiresAt: { gt: activationAt },
          verificationError: null,
        },
        data: {
          qrImageData: image,
          status: "PENDING",
          verificationError: null,
        },
      });

      return result.count;
    },
    {
      maxWait: TRANSACTION_MAX_WAIT_MS,
      timeout: TRANSACTION_TIMEOUT_MS,
    },
  );

  if (updated !== 1) {
    return {
      kind: "error",
      message: "สถานะรายการเปลี่ยนแปลง กรุณาตรวจสอบสถานะอีกครั้ง",
      status: 409,
    };
  }

  return {
    kind: "success",
    status: 200,
    data: {
      paymentId: payment.id,
      orderId: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      qrImageUrl: image,
      receiverName: payment.receiverName,
      expiresAt: payment.expiresAt,
    },
  };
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
      !body.orderId.trim() ||
      body.orderId.length > 100
    ) {
      return jsonError("กรุณาระบุรหัสคำสั่งซื้อให้ถูกต้อง", 400);
    }

    const orderId = body.orderId.trim();
    const userId = session.user.id;
    const now = new Date();

    const apiSecret = process.env.SLIP2GO_API_SECRET?.trim();
    const baseUrl = getSlip2GoBaseUrl();
    const promptPayCode = process.env.PROMPTPAY_CODE?.trim();
    const promptPayType = process.env.PROMPTPAY_TYPE?.trim();
    const accountName = process.env.PROMPTPAY_ACCOUNT_NAME?.trim();

    if (
      !apiSecret ||
      !baseUrl ||
      !promptPayCode ||
      !accountName ||
      !["phone_number", "citizen_id", "e_wallet"].includes(
        promptPayType ?? "",
      )
    ) {
      console.error("Billing QR configuration is incomplete.");
      return jsonError("ระบบสร้าง QR ยังตั้งค่าไม่ครบ", 503);
    }

    /*
     * Phase 1:
     * Lock the order briefly and inspect/reserve one Payment.
     * Never call Slip2Go inside this transaction.
     */
    const reservation = await prisma.$transaction(
      async (tx): Promise<RouteResult> => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`
            SELECT "id"
            FROM "orders"
            WHERE "id" = ${orderId}
              AND "userId" = ${userId}
            FOR UPDATE
          `,
        );

        if (locked.length !== 1) {
          return {
            kind: "error",
            message: "ไม่พบคำสั่งซื้อ",
            status: 404,
          };
        }

        const order = await tx.order.findFirst({
          where: { id: orderId, userId },
          select: {
            id: true,
            amount: true,
            currency: true,
            status: true,
            expiresAt: true,
          },
        });

        if (!order) {
          return {
            kind: "error",
            message: "ไม่พบคำสั่งซื้อ",
            status: 404,
          };
        }

        if (order.status !== "PENDING") {
          return {
            kind: "error",
            message: "คำสั่งซื้อนี้ไม่อยู่ในสถานะรอชำระเงิน",
            status: 409,
          };
        }

        if (order.expiresAt <= now) {
          return {
            kind: "error",
            message: "คำสั่งซื้อหมดอายุแล้ว กรุณาสร้างคำสั่งซื้อใหม่",
            status: 410,
          };
        }

        if (
          !Number.isSafeInteger(order.amount) ||
          order.amount <= 0 ||
          order.currency !== "THB"
        ) {
          return {
            kind: "error",
            message: "ยอดเงินของคำสั่งซื้อไม่ถูกต้อง",
            status: 400,
          };
        }

        const existing = await tx.payment.findFirst({
          where: {
            orderId: order.id,
            provider: "SLIP2GO",
            status: { in: ["PENDING", "VERIFYING"] },
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            orderId: true,
            status: true,
            amount: true,
            currency: true,
            qrPayload: true,
            qrImageData: true,
            receiverName: true,
            expiresAt: true,
            verificationError: true,
          },
        });

        if (existing) {
          // A slip verification is in progress or requires manual review.
          // Never recover/reset this Payment as a QR reservation and never
          // create a replacement Payment while the marker is present.
          if (
            typeof existing.verificationError === "string" &&
            (existing.verificationError.startsWith(
              "SLIP_VERIFICATION_IN_PROGRESS:",
            ) ||
              existing.verificationError.startsWith(
                "SLIP_VERIFICATION_REQUIRES_MANUAL_REVIEW:",
              ))
          ) {
            return {
              kind: "error",
              message:
                "รายการนี้กำลังตรวจสอบสลิปหรือรอผู้ดูแลตรวจสอบ กรุณารอผลก่อนดำเนินการต่อ",
              status: 409,
            };
          }

          if (
            existing.amount !== order.amount ||
            existing.currency !== order.currency ||
            existing.expiresAt <= now
          ) {
            if (existing.status === "VERIFYING") {
              return {
                kind: "error",
                message:
                  "รายการสร้าง QR ก่อนหน้านี้ยังต้องตรวจสอบ กรุณาติดต่อผู้ดูแล",
                status: 409,
              };
            }

            await tx.payment.updateMany({
              where: {
                id: existing.id,
                status: "PENDING",
              },
              data: {
                status: "EXPIRED",
                verificationError: "Payment expired or no longer matches its order.",
              },
            });
          } else if (existing.status === "PENDING") {
            if (isValidPayload(existing.qrPayload)) {
              return {
                kind: "success",
                status: 200,
                data: {
                  paymentId: existing.id,
                  orderId: existing.orderId,
                  amount: existing.amount,
                  currency: existing.currency,
                  qrImageUrl: existing.qrImageData ?? "",
                  receiverName: existing.receiverName,
                  expiresAt: existing.expiresAt,
                },
              };
            }

            if (isValidQrImage(existing.qrImageData)) {
              return {
                kind: "success",
                status: 200,
                data: {
                  paymentId: existing.id,
                  orderId: existing.orderId,
                  amount: existing.amount,
                  currency: existing.currency,
                  qrImageUrl: existing.qrImageData,
                  receiverName: existing.receiverName,
                  expiresAt: existing.expiresAt,
                },
              };
            }

            await tx.payment.updateMany({
              where: {
                id: existing.id,
                status: "PENDING",
              },
              data: {
                status: "FAILED",
                verificationError: "Payment QR data is missing or invalid.",
              },
            });
          } else {
            return {
              kind: "reserved",
              paymentId: existing.id,
              orderId: existing.orderId,
              amount: existing.amount,
              currency: existing.currency,
              expiresAt: existing.expiresAt,
              receiverAccount: promptPayCode,
              isNewReservation: false,
            };
          }
        }

        const payment = await tx.payment.create({
          data: {
            orderId: order.id,
            provider: "SLIP2GO",
            status: "VERIFYING",
            amount: order.amount,
            currency: order.currency,
            receiverAccount: promptPayCode,
            expiresAt: order.expiresAt,
            verificationError: null,
          },
          select: {
            id: true,
            orderId: true,
            amount: true,
            currency: true,
            expiresAt: true,
          },
        });

        return {
          kind: "reserved",
          paymentId: payment.id,
          orderId: payment.orderId,
          amount: payment.amount,
          currency: payment.currency,
          expiresAt: payment.expiresAt,
          receiverAccount: promptPayCode,
          isNewReservation: true,
        };
      },
      {
        maxWait: TRANSACTION_MAX_WAIT_MS,
        timeout: TRANSACTION_TIMEOUT_MS,
      },
    );

    if (reservation.kind === "error") {
      return jsonError(reservation.message, reservation.status);
    }

    if (reservation.kind === "success") {
      /*
       * Older PENDING records may contain a payload but lack a local image.
       * Regenerate the image without calling Slip2Go again.
       */
      if (
        reservation.data.qrImageUrl === "" &&
        reservation.data.paymentId
      ) {
        const payment = await prisma.payment.findFirst({
          where: {
            id: reservation.data.paymentId,
            orderId,
            status: "PENDING",
          },
          select: {
            id: true,
            orderId: true,
            amount: true,
            currency: true,
            qrPayload: true,
            qrImageData: true,
            receiverName: true,
            expiresAt: true,
          },
        });

        if (!payment || !isValidPayload(payment.qrPayload)) {
          return jsonError("ไม่พบข้อมูล QR ที่สามารถนำกลับมาใช้ได้", 409);
        }

        const image = await createQrImageDataUrl(payment.qrPayload);

        await prisma.payment.updateMany({
          where: { id: payment.id, status: "PENDING" },
          data: { qrImageData: image },
        });

        return success(
          {
            paymentId: payment.id,
            orderId: payment.orderId,
            amount: payment.amount,
            currency: payment.currency,
            qrImageUrl: image,
            receiverName: payment.receiverName,
            expiresAt: payment.expiresAt,
          },
          200,
        );
      }

      return success(reservation.data, reservation.status);
    }

    /*
     * A previous reservation is reused. If it has a stored payload,
     * recover the local image and finish the transition to PENDING.
     * A reservation without a payload is considered unresolved; never
     * blindly issue a second provider request.
     */
    const existingReservation = await prisma.payment.findUnique({
      where: { id: reservation.paymentId },
      select: {
        id: true,
        orderId: true,
        amount: true,
        currency: true,
        status: true,
        qrPayload: true,
        qrImageData: true,
        receiverName: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!existingReservation) {
      return jsonError("ไม่พบรายการจองการชำระเงิน", 409);
    }

    if (existingReservation.status === "PENDING") {
      if (
        isValidQrImage(existingReservation.qrImageData) &&
        existingReservation.qrImageData
      ) {
        return success(
          {
            paymentId: existingReservation.id,
            orderId: existingReservation.orderId,
            amount: existingReservation.amount,
            currency: existingReservation.currency,
            qrImageUrl: existingReservation.qrImageData,
            receiverName: existingReservation.receiverName,
            expiresAt: existingReservation.expiresAt,
          },
          200,
        );
      }

      return jsonError("รายการกำลังเตรียมข้อมูล QR กรุณาลองใหม่ภายหลัง", 409);
    }

    if (existingReservation.status !== "VERIFYING") {
      return jsonError("สถานะรายการเปลี่ยนแปลง กรุณาตรวจสอบอีกครั้ง", 409);
    }

    if (isValidPayload(existingReservation.qrPayload)) {
      const recovered = await recoverReservedQr(existingReservation);

      if (recovered.kind === "error") {
        return jsonError(recovered.message, recovered.status);
      }

      return success(recovered.data, recovered.status);
    }

    /*
     * The reservation has no payload. It may belong to an in-flight request
     * or a request whose provider outcome is unknown. Do not retry automatically.
     */
    if (!reservation.isNewReservation) {
      return jsonError(
        "รายการนี้กำลังสร้าง QR หรือรอการตรวจสอบผล กรุณารอสักครู่ก่อนลองใหม่",
        409,
      );
    }

    /*
     * Phase 2:
     * This branch only executes for a newly created reservation.
     */
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      SLIP2GO_TIMEOUT_MS,
    );

    let providerResponse: Response;

    try {
      providerResponse = await fetch(
        `${baseUrl}/api/qr-payment/generate-qr-code`,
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
            accountName,
            amount: reservation.amount.toFixed(2),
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

      await prisma.payment.updateMany({
        where: {
          id: reservation.paymentId,
          status: "VERIFYING",
          qrPayload: null,
        },
        data: {
          verificationError:
            "Slip2Go QR result is unknown after a network failure. Manual review is required.",
        },
      });

      return jsonError(
        "ไม่สามารถยืนยันผลการสร้าง QR ได้ กรุณาตรวจสอบสถานะก่อนลองใหม่",
        502,
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!providerResponse.ok) {
      console.error(
        "Slip2Go QR request returned HTTP",
        providerResponse.status,
      );

      if (providerResponse.status >= 400 && providerResponse.status < 500) {
        await failReservation(
          reservation.paymentId,
          `Slip2Go rejected QR generation with HTTP ${providerResponse.status}.`,
        );
      } else {
        await prisma.payment.updateMany({
          where: {
            id: reservation.paymentId,
            status: "VERIFYING",
            qrPayload: null,
          },
          data: {
            verificationError:
              `Slip2Go returned HTTP ${providerResponse.status}; provider outcome may be uncertain.`,
          },
        });
      }

      return jsonError("ผู้ให้บริการไม่สามารถยืนยันผลการสร้าง QR ได้", 502);
    }

    let providerResult: GenerateQrResponse;

    try {
      providerResult = (await providerResponse.json()) as GenerateQrResponse;
    } catch {
      await prisma.payment.updateMany({
        where: {
          id: reservation.paymentId,
          status: "VERIFYING",
          qrPayload: null,
        },
        data: {
          verificationError:
            "Slip2Go returned an unreadable response; manual review is required.",
        },
      });

      return jsonError("ได้รับข้อมูลตอบกลับจากผู้ให้บริการไม่ถูกต้อง", 502);
    }

    const qrPayload = providerResult.data?.qrCode;
    const receiverName = providerResult.data?.accountName;
    const providerAmount = providerResult.data?.amount;

    if (
      providerResult.code !== "200" ||
      !isValidPayload(qrPayload) ||
      typeof receiverName !== "string" ||
      !receiverName.trim() ||
      typeof providerAmount !== "string" ||
      !Number.isFinite(Number(providerAmount)) ||
      Math.abs(Number(providerAmount) - reservation.amount) > 0.001
    ) {
      console.error("Slip2Go returned an invalid QR response.");

      await failReservation(
        reservation.paymentId,
        "Slip2Go returned a definitive error or an invalid QR response.",
      );

      return jsonError("ข้อมูล QR ไม่ตรงกับคำสั่งซื้อ", 502);
    }

    /*
     * Save the provider payload first while keeping VERIFYING.
     * If image generation fails, the next request can recover the image
     * locally instead of requesting another QR from Slip2Go.
     */
    const savedPayload = await prisma.payment.updateMany({
      where: {
        id: reservation.paymentId,
        orderId: reservation.orderId,
        status: "VERIFYING",
        amount: reservation.amount,
        currency: reservation.currency,
        qrPayload: null,
      },
      data: {
        qrPayload,
        receiverName: receiverName.trim(),
        receiverAccount: reservation.receiverAccount,
        verificationError: null,
      },
    });

    if (savedPayload.count !== 1) {
      return jsonError(
        "สถานะรายการเปลี่ยนแปลง กรุณาตรวจสอบสถานะก่อนดำเนินการต่อ",
        409,
      );
    }

    let qrImageUrl: string;

    try {
      qrImageUrl = await createQrImageDataUrl(qrPayload);
    } catch (error) {
      console.error(
        "Failed to create QR image:",
        error instanceof Error ? error.message : "Unknown error",
      );

      return jsonError(
        "บันทึกข้อมูล QR แล้ว แต่ยังสร้างภาพไม่สำเร็จ กรุณาลองเรียกข้อมูลอีกครั้ง",
        500,
      );
    }

    /*
     * Phase 3:
     * Make the QR available only after its payload and image are saved.
     */
    // Activate only while the Order and Payment are both still payable.
    // Keep this transition atomic and lock Order before Payment to serialize
    // against expiry and slip-verification routes.
    const activationAt = new Date();
    const activated = await prisma.$transaction(
      async (tx) => {
        const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`
            SELECT "id"
            FROM "orders"
            WHERE "id" = ${reservation.orderId}
              AND "status" = 'PENDING'
              AND "expiresAt" > ${activationAt}
            FOR UPDATE
          `,
        );

        if (lockedOrders.length !== 1) return 0;

        const result = await tx.payment.updateMany({
          where: {
            id: reservation.paymentId,
            orderId: reservation.orderId,
            status: "VERIFYING",
            qrPayload,
            expiresAt: { gt: activationAt },
            verificationError: null,
          },
          data: {
            qrImageData: qrImageUrl,
            status: "PENDING",
            verificationError: null,
          },
        });

        return result.count;
      },
      {
        maxWait: TRANSACTION_MAX_WAIT_MS,
        timeout: TRANSACTION_TIMEOUT_MS,
      },
    );

    if (activated !== 1) {
      if (reservation.expiresAt <= new Date()) {
        try {
          await expireUnactivatedQrIfExpired(
            reservation.paymentId,
            reservation.orderId,
            qrPayload,
          );
        } catch (error) {
          console.error(
            "Failed to expire QR after activation was rejected:",
            error instanceof Error ? error.message : "Unknown error",
          );
        }
      }

      return jsonError(
        "สร้าง QR แล้ว แต่ไม่สามารถยืนยันสถานะรายการได้ กรุณาตรวจสอบสถานะ",
        409,
      );
    }

    return success(
      {
        paymentId: reservation.paymentId,
        orderId: reservation.orderId,
        amount: reservation.amount,
        currency: reservation.currency,
        qrImageUrl,
        receiverName: receiverName.trim(),
        expiresAt: reservation.expiresAt,
      },
      201,
    );
  } catch (error: unknown) {
    console.error("Failed to create billing QR:", error);

    return jsonError("ไม่สามารถสร้าง QR สำหรับชำระเงินได้", 500);
  }
}
