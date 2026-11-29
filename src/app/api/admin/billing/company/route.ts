
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { isValidThaiTaxId } from "@/lib/thai-tax-id";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "company.billing.read",
  );
  if (!principal) {
    return NextResponse.json(
      { success: false, error: "ไม่มีสิทธิ์ดูข้อมูลบริษัท" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const profile = await prisma.billingCompanyProfile.findUnique({
    where: { id: "primary" },
    select: {
      legalName: true,
      taxId: true,
      branchCode: true,
      address: true,
      email: true,
      phone: true,
      receiptsEnabled: true,
      logoUrl: true,
      signatureImageUrl: true,
      updatedAt: true,
    },
  });
  return NextResponse.json(
    { success: true, data: profile },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "company.billing.update",
  );
  if (!principal || principal.role !== "OWNER") {
    return NextResponse.json(
      { success: false, error: "เฉพาะ OWNER เท่านั้นที่แก้ไขข้อมูลบริษัทได้" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  const body: unknown = await request.json().catch(() => null);
  if (!isRecord(body)) {
    return NextResponse.json(
      { success: false, error: "ข้อมูลบริษัทไม่ถูกต้อง" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const allowedFields = new Set([
    "legalName",
    "taxId",
    "branchCode",
    "address",
    "email",
    "phone",
    "receiptsEnabled",
    "logoUrl",
    "signatureImageUrl",
  ]);
  if (
    Object.keys(body).some((key) => !allowedFields.has(key)) ||
    (body.legalName !== undefined && typeof body.legalName !== "string") ||
    (body.taxId !== undefined && typeof body.taxId !== "string") ||
    (body.branchCode !== undefined && typeof body.branchCode !== "string") ||
    (body.address !== undefined && typeof body.address !== "string") ||
    (body.email !== undefined && typeof body.email !== "string") ||
    (body.phone !== undefined && typeof body.phone !== "string") ||
    (body.receiptsEnabled !== undefined &&
      typeof body.receiptsEnabled !== "boolean") ||
    (body.logoUrl !== undefined && body.logoUrl !== null && (typeof body.logoUrl !== "string" || !/^\/api\/admin\/billing\/company\/assets\/[a-f0-9-]{36}\.(png|jpg)$/.test(body.logoUrl))) ||
    (body.signatureImageUrl !== undefined && body.signatureImageUrl !== null && (typeof body.signatureImageUrl !== "string" || !/^\/api\/admin\/billing\/company\/assets\/[a-f0-9-]{36}\.(png|jpg)$/.test(body.signatureImageUrl)))
  ) {
    return NextResponse.json(
      { success: false, error: "พบข้อมูลตั้งค่าที่ไม่รองรับหรือชนิดไม่ถูกต้อง" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const current = await prisma.billingCompanyProfile.findUnique({
    where: { id: "primary" },
  });
  const legalName =
    typeof body.legalName === "string"
      ? body.legalName.trim().replace(/\s+/g, " ")
      : current?.legalName ?? "";
  const taxId =
    typeof body.taxId === "string" ? body.taxId.trim() : current?.taxId ?? "";
  const branchCode =
    typeof body.branchCode === "string"
      ? body.branchCode.trim()
      : current?.branchCode ?? "00000";
  const address =
    typeof body.address === "string"
      ? body.address.trim().replace(/[\r\n\t]+/g, " ")
      : current?.address ?? "";
  const email =
    typeof body.email === "string"
      ? body.email.trim().toLowerCase() || null
      : current?.email ?? null;
  const phone =
    typeof body.phone === "string"
      ? body.phone.trim() || null
      : current?.phone ?? null;
  const receiptsEnabled =
    typeof body.receiptsEnabled === "boolean"
      ? body.receiptsEnabled
      : current?.receiptsEnabled ?? false;
  const logoUrl = body.logoUrl === undefined ? current?.logoUrl ?? null : body.logoUrl as string | null;
  const signatureImageUrl = body.signatureImageUrl === undefined ? current?.signatureImageUrl ?? null : body.signatureImageUrl as string | null;
  if (
    !legalName ||
    legalName.length > 200 ||
    !isValidThaiTaxId(taxId) ||
    !/^\d{5}$/.test(branchCode) ||
    !address ||
    address.length > 300 ||
    (email !== null &&
      (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
    (phone !== null && phone.length > 50)
  ) {
    return NextResponse.json(
      { success: false, error: "ตรวจสอบชื่อบริษัท เลขประจำตัว ที่อยู่ และช่องทางติดต่อ" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const profile = await prisma.$transaction(async (tx) => {
    const saved = await tx.billingCompanyProfile.upsert({
      where: { id: "primary" },
      create: {
        id: "primary",
        legalName,
        taxId,
        branchCode,
        address,
        email,
        phone,
        receiptsEnabled,
        logoUrl,
        signatureImageUrl,
        updatedByUserId: principal.userId,
      },
      update: {
        legalName,
        taxId,
        branchCode,
        address,
        email,
        phone,
        receiptsEnabled,
        logoUrl,
        signatureImageUrl,
        updatedByUserId: principal.userId,
      },
      select: {
        legalName: true,
        taxId: true,
        branchCode: true,
        address: true,
        email: true,
        phone: true,
        receiptsEnabled: true,
        logoUrl: true,
        signatureImageUrl: true,
        updatedAt: true,
      },
    });
    await tx.auditEvent.create({
      data: {
        actorId: principal.userId,
        actorType: "USER",
        action: "BILLING_COMPANY_PROFILE_UPDATED",
        reason: receiptsEnabled
          ? "Updated receipt issuer profile and enabled receipt issuance."
          : "Updated receipt issuer profile.",
        result: "SUCCESS",
      },
    });
    return saved;
  });
  return NextResponse.json(
    { success: true, data: profile },
    { headers: { "Cache-Control": "no-store" } },
  );
}
