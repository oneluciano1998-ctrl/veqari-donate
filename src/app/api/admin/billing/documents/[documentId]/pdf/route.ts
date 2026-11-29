import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import {
  generateBillingDocumentPdf,
  parseBillingDocumentSnapshot,
} from "@/lib/billing-documents";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ documentId: string }>;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: RouteContext) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "documents.read",
  );
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "ไม่มีสิทธิ์ดาวน์โหลดเอกสาร" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { documentId } = await context.params;
  const document = await prisma.billingDocument.findUnique({
    where: { id: documentId },
    select: {
      documentType: true,
      documentNumber: true,
      status: true,
      issuedSnapshot: true,
    },
  });

  if (
    !document ||
    document.documentType !== "RECEIPT" ||
    document.status !== "ISSUED"
  ) {
    return NextResponse.json(
      { success: false, error: "ไม่พบใบเสร็จรับเงินที่ออกแล้ว" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const snapshot = parseBillingDocumentSnapshot(document.issuedSnapshot);
  if (!document.documentNumber || !snapshot) {
    return NextResponse.json(
      {
        success: false,
        error:
          "เอกสารนี้ออกก่อนระบบจัดเก็บ Snapshot จึงไม่สามารถสร้าง PDF ที่ยืนยันข้อมูลได้",
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  const pdf = await generateBillingDocumentPdf(snapshot);
  const filename = `${document.documentNumber}.pdf`;

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
