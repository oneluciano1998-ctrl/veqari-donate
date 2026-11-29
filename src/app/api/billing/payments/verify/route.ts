
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { Prisma } from "@/generated/prisma/client";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { grantPaidOrderEntitlement } from "@/lib/quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const SLIP2GO_TIMEOUT_MS = 15_000;
const STALE_VERIFICATION_MARKER_MS = 2 * 60 * 1000;
const SLIP_VERIFICATION_IN_PROGRESS_PREFIX = "SLIP_VERIFICATION_IN_PROGRESS:";
const SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX =
  "SLIP_VERIFICATION_REQUIRES_MANUAL_REVIEW:";

type VerifySlipBody = {
  paymentId?: unknown;
  qrCode?: unknown;
};

type Slip2GoResponse = {
  code?: unknown;
  message?: unknown;
  data?: {
    referenceId?: unknown;
    transRef?: unknown;
    amount?: unknown;
  };
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

async function persistProviderEvidenceForManualReview(args: {
  paymentId: string;
  orderId: string;
  verificationMarker: string;
  verifiedAmount?: number;
  verificationResponse: Prisma.InputJsonValue;
  verifiedAt: Date;
  reason: string;
}) {
  const {
    paymentId,
    orderId,
    verificationMarker,
    verifiedAmount,
    verificationResponse,
    verifiedAt,
    reason,
  } = args;

  // The stale-marker guard may have changed the claim while the original
  // request was still waiting for Slip2Go. Accept either the original claim
  // or an existing manual-review marker, but never change Payment/Order to
  // PAID here. This write only preserves Provider response evidence.
  return prisma.payment.updateMany({
    where: {
      id: paymentId,
      orderId,
      status: { in: ["PENDING", "EXPIRED"] },
      OR: [
        { verificationError: verificationMarker },
        {
          verificationError: {
            startsWith: SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX,
          },
        },
      ],
    },
    data: {
      ...(verifiedAmount === undefined ? {} : { verifiedAmount }),
      verificationResponse,
      verifiedAt,
      verificationError: `${SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX} ${reason}`,
    },
  });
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

export async function POST(request: Request) {
  try {
    const principal = await getAuthorizationPrincipal(await headers());
    if (!principal) {
      return jsonError("กรุณาเข้าสู่ระบบก่อนตรวจสอบสลิป", 401);
    }

    let body: VerifySlipBody;
    try {
      const parsed: unknown = await request.json();
      if (typeof parsed !== "object" || parsed === null) {
        return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
      }
      body = parsed as VerifySlipBody;
    } catch {
      return jsonError("รูปแบบข้อมูลไม่ถูกต้อง", 400);
    }

    if (
      typeof body.paymentId !== "string" ||
      !body.paymentId.trim() ||
      body.paymentId.length > 100
    ) {
      return jsonError("รหัสการชำระเงินไม่ถูกต้อง", 400);
    }

    if (
      typeof body.qrCode !== "string" ||
      !body.qrCode.trim() ||
      body.qrCode.length > 4096
    ) {
      return jsonError("กรุณาส่ง QR Code จากสลิปที่ถูกต้อง", 400);
    }

    const payment = await prisma.payment.findFirst({
      where: {
        id: body.paymentId.trim(),
        order: { userId: principal.userId },
      },
      select: {
        id: true,
        orderId: true,
        provider: true,
        status: true,
        amount: true,
        currency: true,
        expiresAt: true,
        verificationError: true,
        paidAt: true,
        order: {
          select: {
            userId: true,
            orderNumber: true,
            planName: true,
            planId: true,
            status: true,
            amount: true,
            currency: true,
            expiresAt: true,
            paidAt: true,
            productType: true,
            monthlyQuotaSnapshot: true,
            quotaAmountSnapshot: true,
            durationMonthsSnapshot: true,
          },
        },
      },
    });

    if (!payment) {
      return jsonError("ไม่พบรายการชำระเงิน", 404);
    }

    if (payment.status === "PAID" && payment.order.status === "PAID") {
      // Receipt issuance is a separate customer-confirmation step.
      // Payment and entitlement remain successful regardless of document workflow.

      return NextResponse.json(
        {
          success: true,
          message: "รายการนี้ได้รับการยืนยันแล้ว",
          data: {
            paymentId: payment.id,
            status: "PAID",
            orderStatus: "PAID",
          },
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const existingVerificationError = payment.verificationError;

    if (
      existingVerificationError?.startsWith(
        SLIP_VERIFICATION_IN_PROGRESS_PREFIX,
      )
    ) {
      const markerTimestamp = Date.parse(
        existingVerificationError.slice(
          SLIP_VERIFICATION_IN_PROGRESS_PREFIX.length,
        ),
      );
      const markerAge = Date.now() - markerTimestamp;
      const markerIsMalformed =
        !Number.isFinite(markerTimestamp) ||
        markerTimestamp > Date.now() + 60_000;
      const markerIsStale =
        !markerIsMalformed && markerAge >= STALE_VERIFICATION_MARKER_MS;

      if (markerIsMalformed || markerIsStale) {
        // A stale claim is never cleared for automatic retry. It is escalated
        // to manual review because the previous Provider request may have
        // completed even if this application process did not save its result.
        const staleClaimUpdate = await prisma.payment.updateMany({
          where: {
            id: payment.id,
            orderId: payment.orderId,
            status: { in: ["PENDING", "EXPIRED"] },
            verificationError: existingVerificationError,
          },
          data: {
            verificationError:
              `${SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX} A previous verification marker is ${markerIsMalformed ? "malformed" : "stale"}. Review Slip2Go records before resolving this payment.`,
          },
        });

        if (staleClaimUpdate.count !== 1) {
          return jsonError(
            "สถานะการตรวจสอบเปลี่ยนแปลงระหว่างดำเนินการ กรุณาติดต่อผู้ดูแล",
            409,
          );
        }

        return jsonError(
          "รายการตรวจสอบค้างอยู่และถูกพักไว้ให้ผู้ดูแลตรวจสอบ กรุณาอย่าส่งสลิปซ้ำ",
          409,
        );
      }

      return jsonError(
        "รายการนี้กำลังตรวจสอบ กรุณารอผลหรือติดต่อผู้ดูแลหากสถานะไม่เปลี่ยนแปลง",
        409,
      );
    }

    if (
      existingVerificationError?.startsWith(
        SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX,
      )
    ) {
      return jsonError(
        "รายการนี้รอผู้ดูแลตรวจสอบ กรุณาอย่าส่งสลิปซ้ำ",
        409,
      );
    }

    if (
      payment.status !== "PENDING" ||
      payment.order.status !== "PENDING"
    ) {
      return jsonError(
        "รายการนี้ไม่อยู่ในสถานะที่ตรวจสอบการชำระเงินได้",
        409,
      );
    }

    const now = new Date();
    if (payment.expiresAt <= now || payment.order.expiresAt <= now) {
      return jsonError(
        "รายการหมดอายุแล้ว กรุณาติดต่อผู้ดูแลหากโอนเงินไปแล้ว",
        410,
      );
    }

    if (
      payment.provider !== "SLIP2GO" ||
      payment.currency !== "THB" ||
      payment.order.currency !== "THB" ||
      !Number.isSafeInteger(payment.amount) ||
      payment.amount <= 0 ||
      payment.amount !== payment.order.amount
    ) {
      return jsonError("ข้อมูลการชำระเงินไม่ถูกต้อง", 400);
    }

    const apiSecret = process.env.SLIP2GO_API_SECRET?.trim();
    const baseUrl = getSlip2GoBaseUrl();
    const promptPayCode = process.env.PROMPTPAY_CODE?.trim();
    const receiverAccountType =
      process.env.SLIP2GO_RECEIVER_ACCOUNT_TYPE?.trim();

    if (
      !apiSecret ||
      !baseUrl ||
      !promptPayCode ||
      !["02001", "02003", "02004"].includes(receiverAccountType ?? "")
    ) {
      console.error("Slip2Go verification configuration is incomplete.");
      return jsonError("ระบบตรวจสอบสลิปยังตั้งค่าไม่ครบ", 503);
    }

    // Claim the Order first, then its Payment. Keep this lock order consistent
    // with QR reservation and single-order expiry to reduce deadlock risk.
    // The transaction ends before the external Slip2Go request begins.
    const claimAt = new Date();
    const verificationMarker = `${SLIP_VERIFICATION_IN_PROGRESS_PREFIX}${claimAt.toISOString()}`;
    const claimed = await prisma.$transaction(async (tx) => {
      const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT "id"
          FROM "orders"
          WHERE "id" = ${payment.orderId}
            AND "userId" = ${payment.order.userId}
            AND "status" = 'PENDING'
            AND "expiresAt" > ${claimAt}
          FOR UPDATE
        `,
      );

      if (lockedOrders.length !== 1) return false;

      const updated = await tx.payment.updateMany({
        where: {
          id: payment.id,
          orderId: payment.orderId,
          status: "PENDING",
          verificationError: null,
          expiresAt: { gt: claimAt },
        },
        data: { verificationError: verificationMarker },
      });

      return updated.count === 1;
    });

    if (!claimed) {
      return jsonError(
        "สถานะรายการเปลี่ยนแปลงหรือหมดอายุแล้ว กรุณาติดต่อผู้ดูแลหากโอนเงินแล้ว",
        409,
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      SLIP2GO_TIMEOUT_MS,
    );

    let providerResponse: Response;
    try {
      providerResponse = await fetch(
        `${baseUrl}/api/verify-slip/qr-code/info`,
        {
          method: "POST",
          headers: {
            Authorization: apiSecret,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            payload: {
              qrCode: body.qrCode.trim(),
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
          signal: controller.signal,
        },
      );
    } catch (error) {
      console.error(
        "Slip2Go verification request failed:",
        error instanceof Error ? error.name : "Unknown error",
      );
      await prisma.payment.updateMany({
        where: {
          id: payment.id,
          orderId: payment.orderId,
          status: { in: ["PENDING", "EXPIRED"] },
          verificationError: verificationMarker,
        },
        data: {
          verificationError:
            `${SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX} Slip2Go verification outcome is unknown after a network failure. Review provider records before resolving this payment.`,
        },
      });
      return jsonError("ไม่สามารถติดต่อระบบตรวจสอบสลิปได้ รายการถูกพักไว้ตรวจสอบ", 502);
    } finally {
      clearTimeout(timeout);
    }

    if (!providerResponse.ok) {
      console.error(
        "Slip2Go verification returned HTTP",
        providerResponse.status,
      );
      // Do not assume every HTTP 4xx is a definitive slip rejection. Without
      // a documented provider-specific guarantee, preserve the claim for
      // manual review rather than allowing a potentially paid slip to retry.
      await prisma.payment.updateMany({
        where: {
          id: payment.id,
          orderId: payment.orderId,
          status: { in: ["PENDING", "EXPIRED"] },
          verificationError: verificationMarker,
        },
        data: {
          verificationError:
            `${SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX} Slip2Go returned HTTP ${providerResponse.status}; verification outcome may be uncertain. Review provider records before resolving this payment.`,
        },
      });
      return jsonError("ผู้ให้บริการตรวจสอบสลิปไม่สำเร็จ", 502);
    }

    let result: Slip2GoResponse;
    try {
      result = (await providerResponse.json()) as Slip2GoResponse;
    } catch {
      await prisma.payment.updateMany({
        where: {
          id: payment.id,
          orderId: payment.orderId,
          status: { in: ["PENDING", "EXPIRED"] },
          verificationError: verificationMarker,
        },
        data: {
          verificationError:
            `${SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX} Slip2Go returned an unreadable response. Review provider records before resolving this payment.`,
        },
      });
      return jsonError("ได้รับข้อมูลตอบกลับไม่ถูกต้อง รายการถูกพักไว้ตรวจสอบ", 502);
    }

    // JSON.parse only proves that the response is valid JSON. Validate the
    // provider envelope before reading fields or classifying its business code.
    if (
      typeof result !== "object" ||
      result === null ||
      Array.isArray(result) ||
      typeof result.code !== "string" ||
      !result.code.trim()
    ) {
      await prisma.payment.updateMany({
        where: {
          id: payment.id,
          orderId: payment.orderId,
          status: { in: ["PENDING", "EXPIRED"] },
          verificationError: verificationMarker,
        },
        data: {
          verificationError:
            `${SLIP_VERIFICATION_MANUAL_REVIEW_PREFIX} Slip2Go returned a JSON response with an invalid response envelope. Review provider records before resolving this payment.`,
        },
      });
      return jsonError("รูปแบบข้อมูลจากผู้ให้บริการไม่ถูกต้อง รายการถูกพักไว้ตรวจสอบ", 502);
    }

    if (result.code !== "200000") {
      // Only clear the claim for the three known, explicit business
      // rejections already handled by this route. Unknown provider codes are
      // treated conservatively because their settlement meaning is not known.
      if (["200501", "200401", "200402"].includes(String(result.code))) {
        await prisma.payment.updateMany({
          where: {
            id: payment.id,
            orderId: payment.orderId,
            status: { in: ["PENDING", "EXPIRED"] },
            verificationError: verificationMarker,
          },
          data: { verificationError: null },
        });

        if (result.code === "200501") {
          return jsonError("สลิปนี้ถูกใช้ไปแล้ว", 409);
        }
        if (result.code === "200401") {
          return jsonError("บัญชีผู้รับในสลิปไม่ตรงกัน", 422);
        }
        return jsonError("ยอดเงินในสลิปไม่ตรงกับคำสั่งซื้อ", 422);
      }

      const providerResultAt = new Date();
      await persistProviderEvidenceForManualReview({
        paymentId: payment.id,
        orderId: payment.orderId,
        verificationMarker,
        verificationResponse:
          JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
        verifiedAt: providerResultAt,
        reason: `Slip2Go returned an unclassified non-success code (${String(result.code)}). Review provider records before resolving this payment.`,
      });
      return jsonError("ไม่สามารถยืนยันสลิปได้ รายการถูกพักไว้ตรวจสอบ", 422);
    }

    const referenceId = result.data?.referenceId;
    const transRef = result.data?.transRef;
    const verifiedAmount = result.data?.amount;

    if (
      typeof referenceId !== "string" ||
      !referenceId.trim() ||
      typeof transRef !== "string" ||
      !transRef.trim() ||
      typeof verifiedAmount !== "number" ||
      !Number.isFinite(verifiedAmount) ||
      verifiedAmount !== payment.amount
    ) {
      console.error("Slip2Go returned incomplete or mismatched slip data.");
      await persistProviderEvidenceForManualReview({
        paymentId: payment.id,
        orderId: payment.orderId,
        verificationMarker,
        ...(typeof verifiedAmount === "number" &&
        Number.isSafeInteger(verifiedAmount)
          ? { verifiedAmount }
          : {}),
        verificationResponse:
          JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
        verifiedAt: new Date(),
        reason:
          "Slip2Go reported success but returned incomplete or mismatched slip data. Provider evidence has been saved for manual review.",
      });
      return jsonError("ข้อมูลสลิปที่ตรวจสอบได้ไม่ถูกต้อง รายการถูกพักไว้ตรวจสอบ", 422);
    }

    const verifiedAt = new Date();

    try {
      await prisma.$transaction(async (tx) => {
        // Lock Order before touching Payment, matching the reservation/expiry
        // lock order. If the deadline passed while Slip2Go was checking, do not
        // auto-mark either record PAID; the catch path preserves evidence.
        const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`
            SELECT "id"
            FROM "orders"
            WHERE "id" = ${payment.orderId}
              AND "userId" = ${payment.order.userId}
              AND "status" = 'PENDING'
              AND "amount" = ${payment.amount}
              AND "currency" = 'THB'
              AND "expiresAt" > ${verifiedAt}
            FOR UPDATE
          `,
        );

        if (lockedOrders.length !== 1) {
          throw new Error("PAYMENT_OR_ORDER_NO_LONGER_PENDING");
        }

        const updatedPayment = await tx.payment.updateMany({
          where: {
            id: payment.id,
            orderId: payment.orderId,
            status: "PENDING",
            verificationError: verificationMarker,
            amount: payment.amount,
            currency: "THB",
            expiresAt: { gt: verifiedAt },
          },
          data: {
            status: "PAID",
            providerTransactionId: transRef,
            slipReference: referenceId,
            // Slip2Go returns amount in THB; keep the same unit as Payment.amount.
            verifiedAmount,
            verificationResponse:
              JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
            verifiedAt,
            paidAt: verifiedAt,
            verificationError: null,
          },
        });

        if (updatedPayment.count !== 1) {
          throw new Error("PAYMENT_OR_ORDER_NO_LONGER_PENDING");
        }

        const updatedOrder = await tx.order.updateMany({
          where: {
            id: payment.orderId,
            status: "PENDING",
            amount: payment.amount,
            currency: "THB",
            expiresAt: { gt: verifiedAt },
          },
          data: {
            status: "PAID",
            paidAt: verifiedAt,
          },
        });

        if (updatedOrder.count !== 1) {
          throw new Error("ORDER_ALREADY_PROCESSED");
        }

        await grantPaidOrderEntitlement(
          tx,
          {
            id: payment.orderId,
            userId: payment.order.userId,
            planId: payment.order.planId,
            productType: payment.order.productType,
            monthlyQuotaSnapshot: payment.order.monthlyQuotaSnapshot,
            quotaAmountSnapshot: payment.order.quotaAmountSnapshot,
            durationMonthsSnapshot: payment.order.durationMonthsSnapshot,
          },
          verifiedAt,
        );
      });
    } catch (error: unknown) {
      // Slip2Go has already confirmed the slip at this point. If the local
      // PAID transition lost a race with expiry or another order transition,
      // preserve the provider response for manual reconciliation instead of
      // losing the successful verification result. Do not grant entitlement
      // or force either record back to PENDING/PAID here.
      if (
        error instanceof Error &&
        [
          "PAYMENT_OR_ORDER_NO_LONGER_PENDING",
          "ORDER_ALREADY_PROCESSED",
        ].includes(error.message)
      ) {
        try {
          await persistProviderEvidenceForManualReview({
            paymentId: payment.id,
            orderId: payment.orderId,
            verificationMarker,
            verifiedAmount,
            verificationResponse:
              JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
            verifiedAt,
            reason:
              "Slip2Go confirmed the slip, but the local payment/order state changed before the PAID transaction committed. Review the provider response before resolving this order.",
          });
        } catch (evidenceError) {
          // Keep the original transition error as the response cause. The
          // provider result is still available in application logs if the
          // evidence write itself fails.
          console.error(
            "Failed to persist successful Slip2Go verification for manual review:",
            evidenceError,
          );
        }
      }

      if (
        error instanceof Error &&
        error.message === "PAYMENT_OR_ORDER_NO_LONGER_PENDING"
      ) {
        return jsonError(
          "รายการหมดอายุหรือถูกดำเนินการแล้ว กรุณาติดต่อผู้ดูแลหากโอนเงินแล้ว",
          409,
        );
      }

      if (
        error instanceof Error &&
        error.message === "ORDER_ALREADY_PROCESSED"
      ) {
        return jsonError(
          "คำสั่งซื้อถูกดำเนินการแล้ว กรุณาตรวจสอบสถานะ",
          409,
        );
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        try {
          await persistProviderEvidenceForManualReview({
            paymentId: payment.id,
            orderId: payment.orderId,
            verificationMarker,
            verifiedAmount,
            verificationResponse:
              JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
            verifiedAt,
            reason:
              "Slip2Go confirmed a slip whose transaction reference conflicts with an existing record. Review both payments before resolving.",
          });
        } catch (evidenceError) {
          console.error(
            "Failed to persist duplicate Slip2Go verification evidence:",
            evidenceError,
          );
        }
        return jsonError(
          "สลิปนี้ถูกบันทึกในระบบแล้ว รายการถูกพักไว้ตรวจสอบ",
          409,
        );
      }

      // Any other local transaction failure after a positive Slip2Go response
      // must also be preserved for manual review; never leave an ambiguous
      // verification marker that could be mistaken for an active request.
      try {
        await persistProviderEvidenceForManualReview({
          paymentId: payment.id,
          orderId: payment.orderId,
          verificationMarker,
          verifiedAmount,
          verificationResponse:
            JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
          verifiedAt,
          reason:
            "Slip2Go confirmed the slip, but a local transaction error prevented automatic confirmation. Review the provider response and entitlement state before resolving.",
        });
      } catch (evidenceError) {
        console.error(
          "Failed to persist Slip2Go verification evidence after a local transaction error:",
          evidenceError,
        );
      }

      throw error;
    }

    // Company Transaction Report PDF is generated on demand by the Admin API.
    // No company report email is queued during payment verification.

    return NextResponse.json(
      {
        success: true,
        message: "ตรวจสอบและยืนยันการชำระเงินสำเร็จ",
        data: {
          paymentId: payment.id,
          orderId: payment.orderId,
          status: "PAID",
          orderStatus: "PAID",
          amount: payment.amount,
          currency: payment.currency,
          verifiedAt,
        },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error: unknown) {
    console.error("Failed to verify billing slip:", error);
    return jsonError("ไม่สามารถยืนยันการชำระเงินได้ในขณะนี้", 500);
  }
}
