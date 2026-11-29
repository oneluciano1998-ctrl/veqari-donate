import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { parseBillingDocumentSnapshot } from "@/lib/billing-documents";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: RouteContext) {
  const principal = await getAuthorizationPrincipal(await headers());
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "กรุณาเข้าสู่ระบบอีกครั้ง" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { documentId } = await context.params;
  const document = await prisma.billingDocument.findFirst({
    where: { id: documentId, userId: principal.userId },
    select: {
      id: true,
      documentType: true,
      documentNumber: true,
      revision: true,
      status: true,
      recipientEmail: true,
      issuedSnapshot: true,
      issuedAt: true,
      cancelledAt: true,
      cancellationReason: true,
      createdAt: true,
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
