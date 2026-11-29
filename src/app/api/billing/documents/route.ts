import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { parseBillingDocumentSnapshot } from "@/lib/billing-documents";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const principal = await getAuthorizationPrincipal(await headers());
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "กรุณาเข้าสู่ระบบอีกครั้ง" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const documents = await prisma.billingDocument.findMany({
    where: { userId: principal.userId },
    orderBy: [{ createdAt: "desc" }, { revision: "desc" }],
    select: {
      id: true,
      documentType: true,
      documentNumber: true,
      revision: true,
      status: true,
      recipientEmail: true,
      issuedAt: true,
      cancelledAt: true,
      cancellationReason: true,
      createdAt: true,
      issuedSnapshot: true,
      order: {
        select: {
          orderNumber: true,
          planName: true,
          amount: true,
          currency: true,
          status: true,
        },
      },
    },
  });

  return NextResponse.json(
    {
      success: true,
      data: documents.map(({ issuedSnapshot, ...document }) => ({
        ...document,
        pdfAvailable:
          document.documentType === "RECEIPT" &&
          document.status === "ISSUED" &&
          Boolean(parseBillingDocumentSnapshot(issuedSnapshot)),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
