
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { generateCompanyTransactionReportPdf } from "@/lib/billing-company-transaction";
import { evaluateCompanyTransactionEligibility } from "@/lib/company-transaction-eligibility";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const principal = await getBillingDocumentAdminPrincipal(
      await headers(),
      "company.billing.read",
    );

    if (!principal) {
      return jsonError("ไม่มีสิทธิ์ดาวน์โหลดรายงานธุรกรรม", 403);
    }

    const { orderId } = await context.params;

    if (!orderId || orderId.length > 100) {
      return jsonError("รหัสคำสั่งซื้อไม่ถูกต้อง", 400);
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        planName: true,
        amount: true,
        currency: true,
        status: true,
        productType: true,
        paidAt: true,
        billingDocumentRequest: {
          select: {
            buyerType: true,
            buyerName: true,
            buyerEmail: true,
            buyerAddress: true,
            taxId: true,
            branchCode: true,
          },
        },
        payments: {
          where: { status: "PAID" },
          orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
          take: 1,
          select: {
            status: true,
            provider: true,
            providerReference: true,
            providerTransactionId: true,
            slipReference: true,
            amount: true,
            currency: true,
            verifiedAmount: true,
            verificationResponse: true,
            verificationError: true,
            paidAt: true,
            verifiedAt: true,
          },
        },
      },
    });

    if (!order) {
      return jsonError("ไม่พบคำสั่งซื้อ", 404);
    }

    const payment = order.payments[0] ?? null;
    const buyer = order.billingDocumentRequest;

    const eligibility = evaluateCompanyTransactionEligibility({
      order,
      payment,
      buyer: buyer
        ? {
            buyerName: buyer.buyerName,
            buyerEmail: buyer.buyerEmail,
          }
        : null,
    });

    if (!eligibility.paymentEligible) {
      return jsonError(
        "ไม่พบข้อมูลการชำระเงินจริงที่ผ่านการตรวจสอบตามเงื่อนไขรายงาน",
        409,
      );
    }

    if (!eligibility.pdfEligible || !buyer || !payment) {
      return jsonError(
        "ไม่พบข้อมูลผู้ซื้อที่จำเป็นสำหรับรายงาน",
        409,
      );
    }

    const paidAt = payment.paidAt ?? order.paidAt;

    if (!paidAt || !Number.isFinite(paidAt.getTime())) {
      return jsonError("ไม่พบวันเวลาชำระเงินที่ตรวจสอบได้", 409);
    }

    // Eligibility validates the payment evidence; these explicit guards also
    // narrow nullable Prisma fields before constructing the PDF snapshot.
    const providerTransactionId = payment.providerTransactionId?.trim();
    const slipReference = payment.slipReference?.trim();

    if (!providerTransactionId || !slipReference) {
      return jsonError(
        "ข้อมูลอ้างอิงการชำระเงินไม่ครบถ้วน ไม่สามารถสร้างรายงานได้",
        409,
      );
    }

    try {
      const pdf = await generateCompanyTransactionReportPdf({
        orderNumber: order.orderNumber,
        productType: order.productType as "SUBSCRIPTION" | "QUOTA_PACK",
        planName: order.planName,
        amount: order.amount,
        currency: "THB",
        provider: payment.provider,
        providerTransactionId,
        slipReference,
        paidAt,
        buyer: {
          type: buyer.buyerType,
          name: buyer.buyerName,
          email: buyer.buyerEmail,
          address: buyer.buyerAddress,
          taxId: buyer.taxId,
          branchCode: buyer.branchCode,
        },
      });

      const safeOrderNumber = order.orderNumber.replace(
        /[^A-Za-z0-9_-]/g,
        "_",
      );

      return new NextResponse(new Uint8Array(pdf), {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="VEQARI-Company-Transaction-${safeOrderNumber}.pdf"`,
          "Content-Length": String(pdf.byteLength),
        },
      });
    } catch (error) {
      console.error("Failed to generate company transaction PDF:", error);

      return jsonError(
        "ไม่สามารถสร้างรายงาน PDF ได้ในขณะนี้",
        500,
      );
    }
  } catch (error) {
    console.error("Failed to process company transaction PDF request:", error);

    return jsonError(
      "ไม่สามารถดาวน์โหลดรายงาน PDF ได้ในขณะนี้",
      500,
    );
  }
}
