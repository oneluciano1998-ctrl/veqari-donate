import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { parseBillingDocumentSnapshot } from "@/lib/billing-documents";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "documents.read",
  );
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "ไม่มีสิทธิ์ดูเอกสาร" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { documentId } = await context.params;
  const document = await prisma.billingDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      documentType: true,
      revenueCategory: true,
      documentNumber: true,
      revision: true,
      status: true,
      recipientEmail: true,
      issuedSnapshot: true,
      issuedAt: true,
      cancelledAt: true,
      cancelledByUserId: true,
      cancellationReason: true,
      replacesDocumentId: true,
      createdAt: true,
      updatedAt: true,
      order: {
        select: {
          orderNumber: true,
          planName: true,
          amount: true,
          currency: true,
          status: true,
          productType: true,
          payments: {
            where: { status: "PAID" },
            select: {
              provider: true,
              providerReference: true,
              providerTransactionId: true,
              paidAt: true,
            },
            take: 1,
          },
        },
      },
    },
  });

  if (!document) {
    return NextResponse.json(
      { success: false, error: "ไม่พบเอกสาร" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      success: true,
      data: {
        ...document,
        pdfAvailable:
          document.documentType === "RECEIPT" &&
          document.status === "ISSUED" &&
          Boolean(parseBillingDocumentSnapshot(document.issuedSnapshot)),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
