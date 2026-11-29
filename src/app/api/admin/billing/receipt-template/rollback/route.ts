import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { prisma } from "@/lib/prisma";
import { RECEIPT_TEMPLATE_KEY, validateReceiptLayout } from "@/lib/billing-document-template";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const principal = await getBillingDocumentAdminPrincipal(await headers(), "documents.manage");
  if (!principal) return NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ย้อนเวอร์ชัน Template" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 16_384) return NextResponse.json({ success: false, error: "ข้อมูลคำขอมีขนาดใหญ่เกินกำหนด" }, { status: 413 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: "ข้อมูล JSON ไม่ถูกต้อง" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ success: false, error: "รูปแบบคำขอไม่ถูกต้อง" }, { status: 400 });
  const input = body as Record<string, unknown>;
  if (typeof input.versionId !== "string" || input.versionId.length > 64 || (typeof input.expectedActiveVersionId !== "string" || input.expectedActiveVersionId.length > 64)) return NextResponse.json({ success: false, error: "ข้อมูลเวอร์ชันไม่ครบถ้วน" }, { status: 400 });
  const reason = typeof input.reason === "string" && input.reason.trim() ? input.reason.trim().slice(0, 500) : "Rollback จากเวอร์ชันที่เลือก";
  const result = await prisma.$transaction(async (tx) => {
    const template = await tx.billingDocumentTemplate.findUnique({ where: { key: RECEIPT_TEMPLATE_KEY } });
    if (!template) return { error: "NOT_FOUND" as const };
    if (template.activeVersionId !== input.expectedActiveVersionId) return { error: "CONFLICT" as const };
    const source = await tx.billingDocumentTemplateVersion.findFirst({ where: { id: input.versionId as string, templateId: template.id } });
    const layout = validateReceiptLayout(source?.layout);
    if (!source || !layout) return { error: "VERSION_NOT_FOUND" as const };
    const latest = await tx.billingDocumentTemplateVersion.findFirst({ where: { templateId: template.id }, orderBy: { version: "desc" }, select: { version: true } });
    const version = await tx.billingDocumentTemplateVersion.create({ data: { templateId: template.id, version: (latest?.version ?? 0) + 1, layout, changeReason: reason, createdByUserId: principal.userId } });
    const updatedTemplate = await tx.billingDocumentTemplate.update({ where: { id: template.id }, data: { activeVersionId: version.id, updatedByUserId: principal.userId } });
    await tx.auditEvent.create({ data: { actorId: principal.userId, actorType: "USER", action: "billing.receipt_template.version.rollback", previousValue: null, newValue: null, reason, result: "SUCCESS", requestId: request.headers.get("x-request-id")?.slice(0, 128) ?? null, approvedChangeReference: `${source.id}:${version.id}` } });
    return { template: updatedTemplate, version, sourceVersionId: source.id };
  }, { isolationLevel: "Serializable" });
  if ("error" in result) {
    const status = result.error === "CONFLICT" ? 409 : result.error === "NOT_FOUND" ? 404 : 400;
    const message = result.error === "CONFLICT" ? "Template ถูกแก้ไขแล้ว กรุณาโหลดข้อมูลล่าสุด" : result.error === "NOT_FOUND" ? "ไม่พบ Template" : "ไม่พบเวอร์ชันต้นฉบับหรือ Layout ไม่ถูกต้อง";
    return NextResponse.json({ success: false, error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ success: true, data: result }, { headers: { "Cache-Control": "no-store" } });
}
