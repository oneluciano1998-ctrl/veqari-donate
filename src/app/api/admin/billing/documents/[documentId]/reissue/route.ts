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
      { success: false, error: "กรุณาระบุเหตุผลในการออกเอกสารใหม่" },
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
    const candidate = await tx.billingDocument.findUnique({
      where: { id: documentId },
      select: { orderId: true },
    });
    if (!candidate) return { outcome: "not_found" as const };

    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "orders" WHERE "id" = ${candidate.orderId} FOR UPDATE
    `;

    const previous = await tx.billingDocument.findUnique({
      where: { id: documentId },
      select: {
        id: true,
        orderId: true,
        userId: true,
        revision: true,
        status: true,
        order: {
          select: {
            status: true,
            productType: true,
            billingDocumentRequest: {
              select: { documentType: true, buyerEmail: true, status: true },
            },
            payments: {
              where: { status: "PAID" },
              take: 1,
              select: { id: true },
            },
          },
        },
        replacedBy: { select: { id: true }, take: 1 },
      },
    });

    if (!previous) return { outcome: "not_found" as const };
    if (
      previous.status !== "CANCELLED" ||
      previous.replacedBy.length > 0 ||
      previous.order.status !== "PAID" ||
      !["SUBSCRIPTION", "QUOTA_PACK"].includes(previous.order.productType) ||
      previous.order.payments.length === 0 ||
      previous.order.billingDocumentRequest?.documentType !== "RECEIPT"
    ) {
      return { outcome: "not_eligible" as const };
    }

    const latest = await tx.billingDocument.findFirst({
      where: { orderId: previous.orderId },
      orderBy: { revision: "desc" },
      select: { id: true, revision: true },
    });
    if (!latest || latest.id !== previous.id) {
      return { outcome: "not_latest" as const };
    }

    await tx.billingDocumentRequest.update({
      where: { orderId: previous.orderId },
      data: { status: "REQUESTED", confirmedAt: null },
    });
    const replacement = await tx.billingDocument.create({
      data: {
        orderId: previous.orderId,
        userId: previous.userId,
        documentType: "RECEIPT",
        status: "PENDING_REVIEW",
        recipientEmail: previous.order.billingDocumentRequest.buyerEmail,
        revision: previous.revision + 1,
        replacesDocumentId: previous.id,
      },
      select: { id: true, revision: true },
    });

    await tx.auditEvent.create({
      data: {
        actorId: principal.userId,
        targetUserId: previous.userId,
        actorType: "USER",
        action: "BILLING_DOCUMENT_REISSUED",
        reason,
        result: "SUCCESS",
        requestId: replacement.id,
      },
    });

    const saved = await tx.billingDocument.findUnique({
      where: { id: replacement.id },
      select: { id: true, status: true, documentNumber: true, revision: true },
    });

    return { outcome: "reissued" as const, document: saved };
  });

  if (result.outcome === "not_found") {
    return NextResponse.json(
      { success: false, error: "ไม่พบเอกสาร" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (result.outcome !== "reissued") {
    return NextResponse.json(
      { success: false, error: "เอกสารนี้ไม่เข้าเงื่อนไขการออกใหม่" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { success: true, data: result.document },
    {
      status: 202,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
