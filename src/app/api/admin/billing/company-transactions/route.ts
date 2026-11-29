
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { evaluateCompanyTransactionEligibility } from "@/lib/company-transaction-eligibility";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET() {
  try {
    const principal = await getBillingDocumentAdminPrincipal(
      await headers(),
      "company.billing.read",
    );

    if (!principal) {
      return NextResponse.json(
        { success: false, error: "ไม่มีสิทธิ์เข้าถึงรายงานธุรกรรม" },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    const orders = await prisma.order.findMany({
      where: {
        status: "PAID",
        productType: { in: ["SUBSCRIPTION", "QUOTA_PACK"] },
      },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        orderNumber: true,
        planName: true,
        amount: true,
        currency: true,
        status: true,
        productType: true,
        paidAt: true,
        createdAt: true,
        billingDocumentRequest: {
          select: { buyerName: true, buyerEmail: true },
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

    const data = orders.flatMap((order) => {
      const payment = order.payments[0] ?? null;
      const buyer = order.billingDocumentRequest;

      const eligibility = evaluateCompanyTransactionEligibility({
        order,
        payment,
        buyer: buyer
          ? { buyerName: buyer.buyerName, buyerEmail: buyer.buyerEmail }
          : null,
      });

      // Exclude transactions that do not have verified payment evidence.
      if (!eligibility.paymentEligible) {
        return [];
      }

      return [
        {
          id: order.id,
          orderNumber: order.orderNumber,
          planName: order.planName,
          amount: order.amount,
          currency: order.currency,
          productType: order.productType,
          paidAt: payment?.paidAt ?? order.paidAt,
          buyerName: buyer?.buyerName ?? null,
          buyerEmail: buyer?.buyerEmail ?? null,
          paymentAvailable: eligibility.paymentEligible,
          pdfAvailable: eligibility.pdfEligible,
        },
      ];
    });

    return NextResponse.json(
      { success: true, data },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("Failed to load company transactions:", error);

    return NextResponse.json(
      { success: false, error: "ไม่สามารถโหลดรายการธุรกรรมได้" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
