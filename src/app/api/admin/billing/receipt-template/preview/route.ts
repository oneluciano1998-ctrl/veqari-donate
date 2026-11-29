import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { RECEIPT_PREVIEW_SAMPLE_DATA } from "@/lib/billing-document-preview";
import {
  generateBillingDocumentPdf,
  type BillingDocumentSnapshot,
} from "@/lib/billing-documents";
import { validateReceiptLayout } from "@/lib/billing-document-template";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_REQUEST_BYTES = 64 * 1024;
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: NO_STORE_HEADERS },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function isBoundedString(
  value: unknown,
  maxLength: number,
  allowEmpty = false,
): value is string {
  return (
    typeof value === "string" &&
    value.length <= maxLength &&
    (allowEmpty || value.trim().length > 0) &&
    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)
  );
}

function isOptionalString(value: unknown, maxLength: number): value is string | null {
  return value === null || isBoundedString(value, maxLength, true);
}

function parseSampleData(value: unknown): Omit<BillingDocumentSnapshot, "rendering"> | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    "document",
    "issuer",
    "buyer",
    "item",
    "orderReference",
    "paymentReference",
  ])) {
    return null;
  }

  const { document, issuer, buyer, item } = value;
  if (
    !isRecord(document) ||
    !hasExactKeys(document, ["number", "revision", "issuedAt"]) ||
    !isRecord(issuer) ||
    !hasExactKeys(issuer, ["legalName", "taxId", "branchCode", "address", "email", "phone"]) ||
    !isRecord(buyer) ||
    !hasExactKeys(buyer, ["type", "name", "taxId", "branchCode", "address", "email"]) ||
    !isRecord(item) ||
    !hasExactKeys(item, [
      "description",
      "revenueCategory",
      "quantity",
      "unitAmount",
      "totalAmount",
      "currency",
    ])
  ) {
    return null;
  }

  if (
    !isBoundedString(document.number, 64) ||
    document.revision !== 1 ||
    !isBoundedString(document.issuedAt, 64) ||
    !Number.isFinite(Date.parse(document.issuedAt)) ||
    !isBoundedString(issuer.legalName, 200) ||
    !isBoundedString(issuer.taxId, 20) ||
    !isBoundedString(issuer.branchCode, 5) ||
    !isBoundedString(issuer.address, 500, true) ||
    !isOptionalString(issuer.email, 254) ||
    !isOptionalString(issuer.phone, 50) ||
    (buyer.type !== "INDIVIDUAL" && buyer.type !== "COMPANY") ||
    !isBoundedString(buyer.name, 200) ||
    !isOptionalString(buyer.taxId, 20) ||
    !isOptionalString(buyer.branchCode, 5) ||
    !isBoundedString(buyer.address, 500, true) ||
    !isBoundedString(buyer.email, 254) ||
    !isBoundedString(item.description, 500) ||
    (item.revenueCategory !== "COMPANY_SUBSCRIPTION" &&
      item.revenueCategory !== "COMPANY_QUOTA_PACK") ||
    item.quantity !== 1 ||
    typeof item.unitAmount !== "number" ||
    !Number.isSafeInteger(item.unitAmount) ||
    item.unitAmount < 0 ||
    typeof item.totalAmount !== "number" ||
    !Number.isSafeInteger(item.totalAmount) ||
    item.totalAmount !== item.unitAmount ||
    item.currency !== "THB" ||
    !isBoundedString(value.orderReference, 64) ||
    !(value.paymentReference === null || isBoundedString(value.paymentReference, 128))
  ) {
    return null;
  }

  return {
    schemaVersion: 1,
    document: {
      number: document.number,
      revision: 1,
      type: "RECEIPT",
      issuedAt: document.issuedAt,
      status: "PAID",
    },
    issuer: {
      legalName: issuer.legalName,
      taxId: issuer.taxId,
      branchCode: issuer.branchCode,
      address: issuer.address,
      email: issuer.email,
      phone: issuer.phone,
    },
    buyer: {
      type: buyer.type,
      name: buyer.name,
      taxId: buyer.taxId,
      branchCode: buyer.branchCode,
      address: buyer.address,
      email: buyer.email,
    },
    item: {
      description: item.description,
      revenueCategory: item.revenueCategory,
      quantity: 1,
      unitAmount: item.unitAmount,
      totalAmount: item.totalAmount,
      currency: "THB",
    },
    orderReference: value.orderReference,
    paymentReference: value.paymentReference,
  };
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      throw new Error("INVALID_CONTENT_LENGTH");
    }
    if (Number(contentLength) > MAX_REQUEST_BYTES) {
      throw new Error("REQUEST_TOO_LARGE");
    }
  }

  const reader = request.body?.getReader();
  if (!reader) throw new Error("EMPTY_BODY");

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new Error("REQUEST_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bodyBytes));
}

export async function POST(request: Request) {
  const principal = await getBillingDocumentAdminPrincipal(
    await headers(),
    "documents.read",
  );
  if (!principal) {
    return jsonError("ไม่มีสิทธิ์ดูตัวอย่างใบเสร็จ", 403);
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return jsonError("รูปแบบคำขอไม่ถูกต้อง", 415);
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_TOO_LARGE") {
      return jsonError("ข้อมูลตัวอย่างมีขนาดใหญ่เกินกำหนด", 413);
    }
    return jsonError("ข้อมูล JSON ไม่ถูกต้อง", 400);
  }

  if (!isRecord(body) || !hasExactKeys(body, ["layout", "sampleData"])) {
    return jsonError("รูปแบบคำขอไม่ถูกต้อง", 400);
  }

  const layout = validateReceiptLayout(body.layout);
  if (!layout) {
    return jsonError("Layout ไม่ถูกต้องหรือมีองค์ประกอบที่ไม่รองรับ", 400);
  }

  const sampleData = parseSampleData(body.sampleData);
  const expectedSampleData = {
    schemaVersion: 1,
    document: {
      number: RECEIPT_PREVIEW_SAMPLE_DATA.document.number,
      revision: RECEIPT_PREVIEW_SAMPLE_DATA.document.revision,
      type: "RECEIPT",
      issuedAt: RECEIPT_PREVIEW_SAMPLE_DATA.document.issuedAt,
      status: "PAID",
    },
    issuer: RECEIPT_PREVIEW_SAMPLE_DATA.issuer,
    buyer: RECEIPT_PREVIEW_SAMPLE_DATA.buyer,
    item: RECEIPT_PREVIEW_SAMPLE_DATA.item,
    orderReference: RECEIPT_PREVIEW_SAMPLE_DATA.orderReference,
    paymentReference: RECEIPT_PREVIEW_SAMPLE_DATA.paymentReference,
  };
  if (!sampleData) {
    return jsonError("ข้อมูลตัวอย่างไม่ถูกต้อง", 400);
  }
  const normalizedSampleData = {
    ...sampleData,
    issuer: expectedSampleData.issuer,
  };
  if (JSON.stringify(normalizedSampleData) !== JSON.stringify(expectedSampleData)) {
    return jsonError("ข้อมูลตัวอย่างไม่ถูกต้อง", 400);
  }

  try {
    const company = await prisma.billingCompanyProfile.findUnique({
      where: { id: "primary" },
      select: {
        legalName: true,
        taxId: true,
        branchCode: true,
        address: true,
        email: true,
        phone: true,
      },
    });
    if (
      !company ||
      !company.legalName.trim() ||
      !company.taxId.trim() ||
      !company.branchCode.trim() ||
      !company.address.trim()
    ) {
      return jsonError("กรุณาบันทึกข้อมูลบริษัทให้ครบก่อนสร้างตัวอย่างใบเสร็จ", 409);
    }
    const pdf = await generateBillingDocumentPdf({
      ...sampleData,
      issuer: {
        legalName: company.legalName,
        taxId: company.taxId,
        branchCode: company.branchCode,
        address: company.address,
        email: company.email,
        phone: company.phone,
      },
      rendering: {
        templateVersionId: "draft-preview",
        layout,
      },
    });
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        ...NO_STORE_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="receipt-preview.pdf"',
      },
    });
  } catch (error) {
    console.error("Receipt template PDF preview rendering failed.", error);
    return jsonError("ไม่สามารถสร้างตัวอย่าง PDF ได้", 500);
  }
}
