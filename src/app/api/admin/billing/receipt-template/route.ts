import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { prisma } from "@/lib/prisma";
import { RECEIPT_TEMPLATE_KEY, validateReceiptLayout } from "@/lib/billing-document-template";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status, headers: NO_STORE });
}
export async function GET() {
  const principal = await getBillingDocumentAdminPrincipal(await headers(), "documents.read");
  if (!principal) return jsonError("ไม่มีสิทธิ์ดูรูปแบบใบเสร็จ", 403);
  const template = await prisma.billingDocumentTemplate.findUnique({
    where: { key: RECEIPT_TEMPLATE_KEY },
    include: { versions: { orderBy: { version: "desc" }, take: 50 } },
  });
  if (!template) return NextResponse.json({ success: true, data: null }, { headers: NO_STORE });
  const activeVersion = template.activeVersionId
    ? template.versions.find((version) => version.id === template.activeVersionId) ??
      await prisma.billingDocumentTemplateVersion.findFirst({ where: { id: template.activeVersionId, templateId: template.id } })
    : null;
  return NextResponse.json({ success: true, data: { template: { id: template.id, key: template.key, name: template.name, activeVersionId: template.activeVersionId }, activeVersion, versions: template.versions } }, { headers: NO_STORE });
}
export async function PUT(request: Request) {
  const principal = await getBillingDocumentAdminPrincipal(await headers(), "documents.manage");
  if (!principal) return jsonError("ไม่มีสิทธิ์แก้ไขรูปแบบใบเสร็จ", 403);
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1_048_576) return jsonError("ข้อมูล Layout มีขนาดใหญ่เกินกำหนด", 413);
  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("ข้อมูล JSON ไม่ถูกต้อง", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("รูปแบบคำขอไม่ถูกต้อง", 400);
  const input = body as Record<string, unknown>;
  const layout = validateReceiptLayout(input.layout);
  if (!layout) return jsonError("Layout ไม่ถูกต้องหรือมีองค์ประกอบที่ไม่รองรับ", 400);
  const expectedActiveVersionId = input.expectedActiveVersionId === null || typeof input.expectedActiveVersionId === "string" ? input.expectedActiveVersionId : undefined;
  if (expectedActiveVersionId === undefined || (typeof expectedActiveVersionId === "string" && expectedActiveVersionId.length > 64)) return jsonError("กรุณาระบุ expectedActiveVersionId ที่ถูกต้องเพื่อป้องกันการบันทึกทับข้อมูลล่าสุด", 400);
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "บันทึกการแก้ไข Template";
  try {
    const result = await prisma.$transaction(async (tx) => {
      let template = await tx.billingDocumentTemplate.findUnique({ where: { key: RECEIPT_TEMPLATE_KEY } });
      if (!template) {
        if (expectedActiveVersionId !== null) throw new Error("TEMPLATE_CONFLICT");
        template = await tx.billingDocumentTemplate.create({ data: { key: RECEIPT_TEMPLATE_KEY, name: "Receipt", createdByUserId: principal.userId, updatedByUserId: principal.userId } });
      }
      if (template.activeVersionId !== expectedActiveVersionId) throw new Error("TEMPLATE_CONFLICT");
      const latest = await tx.billingDocumentTemplateVersion.findFirst({ where: { templateId: template.id }, orderBy: { version: "desc" }, select: { version: true } });
      const version = await tx.billingDocumentTemplateVersion.create({ data: { templateId: template.id, version: (latest?.version ?? 0) + 1, layout, changeReason: reason, createdByUserId: principal.userId } });
      const updatedTemplate = await tx.billingDocumentTemplate.update({ where: { id: template.id }, data: { activeVersionId: version.id, updatedByUserId: principal.userId } });
      await tx.auditEvent.create({ data: { actorId: principal.userId, actorType: "USER", action: "billing.receipt_template.version.create", previousValue: null, newValue: null, reason, result: "SUCCESS", requestId: request.headers.get("x-request-id")?.slice(0, 128) ?? null, approvedChangeReference: version.id } });
      return { template: updatedTemplate, version };
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ success: true, data: result }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error && error.message === "TEMPLATE_CONFLICT") return jsonError("มีผู้แก้ไข Template เวอร์ชันใหม่กว่าแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก", 409);
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") return jsonError("มีการบันทึกพร้อมกัน กรุณาโหลดข้อมูลล่าสุดแล้วลองอีกครั้ง", 409);
    throw error;
  }
}
