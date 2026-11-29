import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "documents.manage",
  );
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "ไม่มีสิทธิ์จัดการเอกสาร" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    typeof (body as Record<string, unknown>).reason !== "string"
  ) {
    return NextResponse.json(
      { success: false, error: "กรุณาระบุเหตุผลในการยกเลิก" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const reason = ((body as Record<string, string>).reason ?? "").trim();
  if (reason.length < 10 || reason.length > 1000) {
    return NextResponse.json(
      { success: false, error: "เหตุผลต้องมีความยาว 10–1,000 ตัวอักษร" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { documentId } = await context.params;
  const result = await prisma.$transaction(async (tx) => {
    const document = await tx.billingDocument.findUnique({
      where: { id: documentId },
      select: { id: true, userId: true, orderId: true, status: true },
    });

    if (!document) return { outcome: "not_found" as const };
    if (document.status !== "ISSUED") {
      return { outcome: "not_issued" as const };
    }

    const update = await tx.billingDocument.updateMany({
      where: { id: document.id, status: "ISSUED" },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledByUserId: principal.userId,
        cancellationReason: reason,
      },
    });
    if (update.count !== 1) return { outcome: "changed" as const };

    await tx.billingDocumentRequest.updateMany({
      where: { orderId: document.orderId, status: "ISSUED" },
      data: { status: "CANCELLED" },
    });
    await tx.auditEvent.create({
      data: {
        actorId: principal.userId,
        targetUserId: document.userId,
        actorType: "USER",
        action: "BILLING_DOCUMENT_CANCELLED",
        reason,
        result: "SUCCESS",
        requestId: document.id,
      },
    });

    return { outcome: "cancelled" as const };
  });

  if (result.outcome === "not_found") {
    return NextResponse.json(
      { success: false, error: "ไม่พบเอกสาร" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (result.outcome !== "cancelled") {
    return NextResponse.json(
      { success: false, error: "เอกสารไม่ได้อยู่ในสถานะที่ยกเลิกได้" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
