import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { ensureBillingDocumentForPaidOrder } from "@/lib/billing-documents";
import { queueAndProcessBillingDocumentEmails } from "@/lib/billing-email-delivery";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "documents.manage",
  );
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "ไม่มีสิทธิ์ออกเอกสาร" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { documentId } = await context.params;
  const document = await prisma.billingDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      orderId: true,
      status: true,
      documentType: true,
      order: {
        select: {
          billingDocumentRequest: { select: { confirmedAt: true } },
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
  if (!document.order.billingDocumentRequest?.confirmedAt) {
    return NextResponse.json(
      { success: false, error: "ลูกค้าต้องยืนยันข้อมูลผู้ซื้อก่อนจึงจะออกใบเสร็จได้" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (document.status === "CANCELLED" || document.documentType !== "RECEIPT") {
    return NextResponse.json(
      { success: false, error: "เอกสารนี้ไม่เข้าเงื่อนไขการออก" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await ensureBillingDocumentForPaidOrder(document.orderId);
  if (!result) {
    return NextResponse.json(
      { success: false, error: "คำสั่งซื้อยังไม่ได้รับการยืนยันชำระเงิน" },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (result.status !== "ISSUED") {
    return NextResponse.json(
      {
        success: false,
        error: "ข้อมูลบริษัทไม่พร้อม ระบบจึงยังไม่ออกใบเสร็จ",
        data: result,
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    await queueAndProcessBillingDocumentEmails(result.id);
  } catch (emailError) {
    console.error("Admin issued a confirmed receipt, but email delivery could not be processed:", emailError);
  }

  await prisma.auditEvent.create({
    data: {
      actorId: principal.userId,
      actorType: "USER",
      action: "BILLING_DOCUMENT_MANUALLY_ISSUED",
      reason: "Admin requested issuance after payment confirmation.",
      result: "SUCCESS",
      requestId: result.id,
    },
  });

  return NextResponse.json(
    { success: true, data: result },
    { headers: { "Cache-Control": "no-store" } },
  );
}
