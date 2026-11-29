import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { prisma } from "@/lib/prisma";
import { RECEIPT_TEMPLATE_KEY } from "@/lib/billing-document-template";
export const dynamic = "force-dynamic";
export async function GET() {
  const principal = await getBillingDocumentAdminPrincipal(await headers(), "documents.read");
  if (!principal) return NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ดูประวัติ Template" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const template = await prisma.billingDocumentTemplate.findUnique({ where: { key: RECEIPT_TEMPLATE_KEY }, select: { id: true } });
  if (!template) return NextResponse.json({ success: true, data: [] }, { headers: { "Cache-Control": "no-store" } });
  const versions = await prisma.billingDocumentTemplateVersion.findMany({ where: { templateId: template.id }, orderBy: { version: "desc" }, take: 100, select: { id: true, version: true, changeReason: true, createdByUserId: true, createdAt: true } });
  return NextResponse.json({ success: true, data: versions }, { headers: { "Cache-Control": "no-store" } });
}
