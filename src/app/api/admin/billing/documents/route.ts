import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getBillingDocumentAdminPrincipal } from "@/lib/billing-document-admin";
import { parseBillingDocumentSnapshot } from "@/lib/billing-documents";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const DOCUMENT_STATUSES = [
  "REQUESTED",
  "PENDING_REVIEW",
  "ISSUED",
  "REJECTED",
  "CANCELLED",
] as const;
const DOCUMENT_TYPES = [
  "NONE",
  "RECEIPT",
  "CASH_BILL",
  "TAX_INVOICE",
  "WITHHOLDING_TAX",
] as const;

function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function parseFilterDate(value: string | null, endOfDay: boolean): Date | null {
  if (!value) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const normalized = dateOnly
    ? `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+07:00`
    : value;
  return new Date(normalized);
}

export async function GET(request: Request) {
  const requestHeaders = await headers();
  const principal = await getBillingDocumentAdminPrincipal(
    requestHeaders,
    "documents.read",
  );
  if (!principal) {
    const authenticated = await getBillingDocumentAdminPrincipal(
      requestHeaders,
      "documents.export",
    );
    if (!authenticated) {
      return NextResponse.json(
        { success: false, error: "ไม่มีสิทธิ์เข้าถึงเอกสาร" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const documentType = url.searchParams.get("type");
  const search = url.searchParams.get("q")?.trim().slice(0, 120);
  const fromValue = url.searchParams.get("from");
  const toValue = url.searchParams.get("to");
  const isCsv = url.searchParams.get("format") === "csv";
  if (
    (status && !DOCUMENT_STATUSES.includes(status as (typeof DOCUMENT_STATUSES)[number])) ||
    (documentType &&
      !DOCUMENT_TYPES.includes(documentType as (typeof DOCUMENT_TYPES)[number]))
  ) {
    return NextResponse.json(
      { success: false, error: "ตัวกรองเอกสารไม่ถูกต้อง" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const from = parseFilterDate(fromValue, false);
  const to = parseFilterDate(toValue, true);
  if (
    (from && !Number.isFinite(from.getTime())) ||
    (to && !Number.isFinite(to.getTime())) ||
    (from && to && from > to)
  ) {
    return NextResponse.json(
      { success: false, error: "ช่วงวันที่ไม่ถูกต้อง" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (isCsv) {
    const exportPrincipal = await getBillingDocumentAdminPrincipal(
      requestHeaders,
      "documents.export",
    );
    if (!exportPrincipal) {
      return NextResponse.json(
        { success: false, error: "ไม่มีสิทธิ์ส่งออกเอกสาร" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const documents = await prisma.billingDocument.findMany({
    where: {
      ...(status ? { status: status as (typeof DOCUMENT_STATUSES)[number] } : {}),
      ...(documentType
        ? { documentType: documentType as (typeof DOCUMENT_TYPES)[number] }
        : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { documentNumber: { contains: search, mode: "insensitive" } },
              { recipientEmail: { contains: search, mode: "insensitive" } },
              { order: { orderNumber: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { revision: "desc" }],
    take: 500,
    select: {
      id: true,
      documentType: true,
      revenueCategory: true,
      documentNumber: true,
      revision: true,
      status: true,
      recipientEmail: true,
      issuedAt: true,
      cancelledAt: true,
      cancellationReason: true,
      createdAt: true,
      issuedSnapshot: true,
      order: {
        select: {
          orderNumber: true,
          planName: true,
          amount: true,
          currency: true,
          status: true,
          productType: true,
        },
      },
    },
  });

  if (isCsv) {
    const lines = [
      [
        "document_number",
        "revision",
        "type",
        "status",
        "order_reference",
        "item",
        "amount",
        "currency",
        "issued_at",
      ].join(","),
      ...documents.map((document) =>
        [
          document.documentNumber,
          document.revision,
          document.documentType,
          document.status,
          document.order.orderNumber,
          document.order.planName,
          document.order.amount,
          document.order.currency,
          document.issuedAt?.toISOString() ?? null,
        ]
          .map(csvCell)
          .join(","),
      ),
    ];

    return new NextResponse(`\uFEFF${lines.join("\r\n")}`, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="billing-documents.csv"',
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return NextResponse.json(
    {
      success: true,
      data: documents.map(({ issuedSnapshot, ...document }) => ({
        ...document,
        pdfAvailable:
          document.documentType === "RECEIPT" &&
          document.status === "ISSUED" &&
          Boolean(parseBillingDocumentSnapshot(issuedSnapshot)),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
