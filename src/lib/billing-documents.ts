import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isValidThaiTaxId } from "@/lib/thai-tax-id";
import { RECEIPT_TEMPLATE_KEY, validateReceiptLayout } from "@/lib/billing-document-template";
import { renderReceiptLayout } from "@/lib/billing-document-template-renderer";
import { getBillingReceiptAssetPath } from "@/lib/billing-receipt-assets";
import type { ReceiptLayout } from "@/lib/billing-document-template";

type TransactionClient = Prisma.TransactionClient;

export type BillingDocumentSnapshot = {
  schemaVersion: 1;
  document: {
    number: string;
    revision: number;
    type: "RECEIPT";
    issuedAt: string;
    status: "PAID";
  };
  issuer: {
    legalName: string;
    taxId: string;
    branchCode: string;
    address: string;
    email: string | null;
    phone: string | null;
  };
  buyer: {
    type: "INDIVIDUAL" | "COMPANY";
    name: string;
    taxId: string | null;
    branchCode: string | null;
    address: string;
    email: string;
  };
  item: {
    description: string;
    revenueCategory: "COMPANY_SUBSCRIPTION" | "COMPANY_QUOTA_PACK";
    quantity: 1;
    unitAmount: number;
    totalAmount: number;
    currency: "THB";
  };
  orderReference: string;
  paymentReference: string | null;
  rendering?: { templateVersionId: string; layout: ReceiptLayout };
};

const require = createRequire(`${process.cwd()}/package.json`);
const thaiFont = readFileSync(
  require.resolve(
    "@fontsource/noto-sans-thai/files/noto-sans-thai-thai-400-normal.woff",
  ),
);
const latinFont = readFileSync(
  require.resolve(
    "@fontsource/noto-sans-thai/files/noto-sans-thai-latin-400-normal.woff",
  ),
);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function parseBillingDocumentSnapshot(
  value: unknown,
): BillingDocumentSnapshot | null {
  if (!isRecord(value)) return null;

  const document = value.document;
  const issuer = value.issuer;
  const buyer = value.buyer;
  const item = value.item;
  const rendering = value.rendering;
  const renderingLayout = isRecord(rendering)
    ? validateReceiptLayout(rendering.layout)
    : null;

  if (
    value.schemaVersion !== 1 ||
    !isRecord(document) ||
    !isRecord(issuer) ||
    !isRecord(buyer) ||
    !isRecord(item) ||
    document.type !== "RECEIPT" ||
    document.status !== "PAID" ||
    !isString(document.number) ||
    typeof document.revision !== "number" ||
    !Number.isInteger(document.revision) ||
    !isString(document.issuedAt) ||
    !isString(issuer.legalName) ||
    !isString(issuer.taxId) ||
    !isString(issuer.branchCode) ||
    !isString(issuer.address) ||
    !(issuer.email === null || isString(issuer.email)) ||
    !(issuer.phone === null || isString(issuer.phone)) ||
    !(buyer.type === "INDIVIDUAL" || buyer.type === "COMPANY") ||
    !isString(buyer.name) ||
    !(buyer.taxId === null || isString(buyer.taxId)) ||
    !(buyer.branchCode === null || isString(buyer.branchCode)) ||
    !isString(buyer.address) ||
    !isString(buyer.email) ||
    !isString(item.description) ||
    !(
      item.revenueCategory === "COMPANY_SUBSCRIPTION" ||
      item.revenueCategory === "COMPANY_QUOTA_PACK"
    ) ||
    item.quantity !== 1 ||
    typeof item.unitAmount !== "number" ||
    !Number.isSafeInteger(item.unitAmount) ||
    typeof item.totalAmount !== "number" ||
    !Number.isSafeInteger(item.totalAmount) ||
    item.unitAmount !== item.totalAmount ||
    item.currency !== "THB" ||
    !isString(value.orderReference) ||
    !(value.paymentReference === null || isString(value.paymentReference)) ||
    (rendering !== undefined &&
      (!isRecord(rendering) || !isString(rendering.templateVersionId) || !renderingLayout))
  ) {
    return null;
  }

  return {
    schemaVersion: 1,
    document: {
      number: document.number,
      revision: document.revision,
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
    ...(isRecord(rendering) && renderingLayout && isString(rendering.templateVersionId)
      ? { rendering: { templateVersionId: rendering.templateVersionId, layout: renderingLayout } }
      : {}),
  };
}

function documentRevenueCategory(
  productType: "SUBSCRIPTION" | "QUOTA_PACK",
): "COMPANY_SUBSCRIPTION" | "COMPANY_QUOTA_PACK" {
  return productType === "SUBSCRIPTION"
    ? "COMPANY_SUBSCRIPTION"
    : "COMPANY_QUOTA_PACK";
}

function formatDocumentNumber(year: number, number: number): string {
  return `VQ-RCP-${year}-${String(number).padStart(6, "0")}`;
}

async function allocateDocumentNumber(
  tx: TransactionClient,
  issuedAt: Date,
): Promise<string> {
  const year = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
    }).format(issuedAt),
  );
  const rows = await tx.$queryRaw<Array<{ lastNumber: number }>>(
    Prisma.sql`
      INSERT INTO "billing_document_number_counters" ("year", "lastNumber", "updatedAt")
      VALUES (${year}, 1, ${issuedAt})
      ON CONFLICT ("year")
      DO UPDATE SET
        "lastNumber" = "billing_document_number_counters"."lastNumber" + 1,
        "updatedAt" = EXCLUDED."updatedAt"
      RETURNING "lastNumber"
    `,
  );
  const allocated = rows[0]?.lastNumber;

  if (!Number.isSafeInteger(allocated) || allocated < 1) {
    throw new Error("Unable to allocate a billing document number.");
  }

  return formatDocumentNumber(year, allocated);
}

function makeSnapshot(input: {
  documentNumber: string;
  revision: number;
  issuedAt: Date;
  company: {
    legalName: string;
    taxId: string;
    branchCode: string;
    address: string;
    email: string | null;
    phone: string | null;
  };
  request: {
    buyerType: "INDIVIDUAL" | "COMPANY";
    buyerName: string;
    buyerEmail: string;
    buyerAddress: string | null;
    taxId: string | null;
    branchCode: string | null;
  };
  order: {
    orderNumber: string;
    planName: string;
    amount: number;
    currency: string;
    productType: "SUBSCRIPTION" | "QUOTA_PACK";
  };
  paymentReference: string | null;
  rendering?: { templateVersionId: string; layout: ReceiptLayout };
}): BillingDocumentSnapshot {
  const revenueCategory = documentRevenueCategory(input.order.productType);

  return {
    schemaVersion: 1,
    document: {
      number: input.documentNumber,
      revision: input.revision,
      type: "RECEIPT",
      issuedAt: input.issuedAt.toISOString(),
      status: "PAID",
    },
    issuer: {
      legalName: input.company.legalName,
      taxId: input.company.taxId,
      branchCode: input.company.branchCode,
      address: input.company.address,
      email: input.company.email,
      phone: input.company.phone,
    },
    buyer: {
      type: input.request.buyerType,
      name: input.request.buyerName,
      taxId: input.request.taxId,
      branchCode: input.request.branchCode,
      address: input.request.buyerAddress ?? "",
      email: input.request.buyerEmail,
    },
    item: {
      description: input.order.planName,
      revenueCategory,
      quantity: 1,
      unitAmount: input.order.amount,
      totalAmount: input.order.amount,
      currency: "THB",
    },
    orderReference: input.order.orderNumber,
    paymentReference: input.paymentReference,
    ...(input.rendering ? { rendering: input.rendering } : {}),
  };
}

async function getActiveReceiptTemplateInTransaction(
  tx: TransactionClient,
): Promise<{ templateVersionId: string; layout: ReceiptLayout } | undefined> {
  const templateDelegate = (
    tx as TransactionClient & {
      billingDocumentTemplate?: { findUnique?: typeof tx.billingDocumentTemplate.findUnique };
      billingDocumentTemplateVersion?: { findFirst?: typeof tx.billingDocumentTemplateVersion.findFirst };
    }
  ).billingDocumentTemplate;
  const versionDelegate = (
    tx as TransactionClient & {
      billingDocumentTemplateVersion?: { findFirst?: typeof tx.billingDocumentTemplateVersion.findFirst };
    }
  ).billingDocumentTemplateVersion;
  if (
    !templateDelegate ||
    typeof templateDelegate.findUnique !== "function" ||
    !versionDelegate ||
    typeof versionDelegate.findFirst !== "function"
  ) {
    return undefined;
  }
  try {
    const template = await templateDelegate.findUnique({
      where: { key: RECEIPT_TEMPLATE_KEY },
      select: { id: true, activeVersionId: true },
    });
    if (!template?.activeVersionId) return undefined;
    const version = await versionDelegate.findFirst({
      where: { id: template.activeVersionId, templateId: template.id },
      select: { id: true, layout: true },
    });
    const layout = validateReceiptLayout(version?.layout);
    if (!version || !layout) {
      throw new Error("The active receipt template is missing or invalid.");
    }
    return { templateVersionId: version.id, layout };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2021"
    ) {
      return undefined;
    }
    throw error;
  }
}

export async function issueBillingDocumentInTransaction(
  tx: TransactionClient,
  documentId: string,
  issuedAt: Date,
): Promise<void> {
  const document = await tx.billingDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      orderId: true,
      userId: true,
      documentType: true,
      revision: true,
      status: true,
      documentNumber: true,
      order: {
        select: {
          orderNumber: true,
          planName: true,
          amount: true,
          currency: true,
          status: true,
          productType: true,
          billingDocumentRequest: {
            select: {
              documentType: true,
              confirmedAt: true,
              buyerType: true,
              buyerName: true,
              buyerEmail: true,
              buyerAddress: true,
              taxId: true,
              branchCode: true,
            },
          },
          payments: {
            where: { status: "PAID" },
            orderBy: { paidAt: "desc" },
            take: 1,
            select: {
              provider: true,
              providerReference: true,
              providerTransactionId: true,
              slipReference: true,
              paidAt: true,
            },
          },
        },
      },
    },
  });

  if (
    !document ||
    document.status === "CANCELLED" ||
    document.documentType !== "RECEIPT" ||
    document.order.status !== "PAID" ||
    !["SUBSCRIPTION", "QUOTA_PACK"].includes(document.order.productType)
  ) {
    throw new Error("Only paid company-product orders can receive receipts.");
  }

  if (document.status === "ISSUED" && document.documentNumber) return;

  const request = document.order.billingDocumentRequest;
  const payment = document.order.payments[0];
  if (
    !request ||
    request.documentType !== "RECEIPT" ||
    !request.confirmedAt ||
    !request.buyerType ||
    !payment ||
    !payment.paidAt
  ) {
    throw new Error("Customer confirmation is required before issuing a receipt.");
  }

  const company = await tx.billingCompanyProfile.findUnique({
    where: { id: "primary" },
    select: {
      legalName: true,
      taxId: true,
      branchCode: true,
      address: true,
      email: true,
      phone: true,
      receiptsEnabled: true,
    },
  });

  if (
    !company ||
    !company.receiptsEnabled ||
    !company.legalName.trim() ||
    !isValidThaiTaxId(company.taxId) ||
    !/^\d{5}$/.test(company.branchCode) ||
    !company.address.trim()
  ) {
    throw new Error("Company receipt settings are incomplete or disabled.");
  }

  const documentNumber = await allocateDocumentNumber(tx, issuedAt);
  const category = documentRevenueCategory(document.order.productType);
  const snapshot = makeSnapshot({
    documentNumber,
    revision: document.revision,
    issuedAt,
    company,
    request: {
      ...request,
      buyerType: request.buyerType,
      buyerAddress: request.buyerAddress,
    },
    order: {
      orderNumber: document.order.orderNumber,
      planName: document.order.planName,
      amount: document.order.amount,
      currency: document.order.currency,
      productType: document.order.productType,
    },
    paymentReference:
      payment.slipReference ??
      payment.providerTransactionId ??
      payment.providerReference,
    rendering: await getActiveReceiptTemplateInTransaction(tx),
  });
  const update = await tx.billingDocument.updateMany({
    where: {
      id: document.id,
      status: { in: ["REQUESTED", "PENDING_REVIEW", "REJECTED"] },
      documentNumber: null,
    },
    data: {
      documentType: "RECEIPT",
      revenueCategory: category,
      documentNumber,
      status: "ISSUED",
      recipientEmail: request.buyerEmail,
      issuedSnapshot: snapshot as Prisma.InputJsonValue,
      issuedAt,
    },
  });

  if (update.count !== 1) {
    throw new Error("Billing document state changed before it could be issued.");
  }

  await tx.billingDocumentRequest.update({
    where: { orderId: document.orderId },
    data: { status: "ISSUED" },
  });

  await tx.auditEvent.create({
    data: {
      actorId: "SYSTEM",
      targetUserId: document.userId,
      actorType: "SYSTEM",
      action: "BILLING_DOCUMENT_ISSUED",
      reason: "Receipt issued after confirmed payment.",
      result: "SUCCESS",
      requestId: document.id,
      createdAt: issuedAt,
    },
  });
}

export async function ensureBillingDocumentForPaidOrder(
  orderId: string,
  issuedAt = new Date(),
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          userId: true,
          status: true,
          productType: true,
          billingDocumentRequest: {
            select: { documentType: true, buyerEmail: true, confirmedAt: true },
          },
          billingDocuments: {
            orderBy: { revision: "desc" },
            take: 1,
            select: {
              id: true,
              status: true,
              documentNumber: true,
            },
          },
          payments: {
            where: { status: "PAID" },
            take: 1,
            select: { id: true },
          },
        },
      });

      if (
        !order ||
        order.status !== "PAID" ||
        order.payments.length === 0 ||
        !["SUBSCRIPTION", "QUOTA_PACK"].includes(order.productType) ||
        order.billingDocumentRequest?.documentType !== "RECEIPT" ||
        !order.billingDocumentRequest.confirmedAt
      ) {
        return null;
      }

      const existing = order.billingDocuments[0];
      if (existing) {
        if (existing.status !== "ISSUED") {
          try {
            await issueBillingDocumentInTransaction(tx, existing.id, issuedAt);
          } catch (error) {
            if (
              error instanceof Error &&
              error.message === "Company receipt settings are incomplete or disabled."
            ) {
              await tx.billingDocumentRequest.update({
                where: { orderId: order.id },
                data: { status: "PENDING_REVIEW" },
              });
            } else {
              throw error;
            }
          }
        }

        return tx.billingDocument.findUnique({
          where: { id: existing.id },
          select: {
            id: true,
            status: true,
            documentNumber: true,
          },
        });
      }

      const document = await tx.billingDocument.create({
        data: {
          orderId: order.id,
          userId: order.userId,
          documentType: "RECEIPT",
          status: "PENDING_REVIEW",
          recipientEmail: order.billingDocumentRequest.buyerEmail,
          revision: 1,
        },
        select: { id: true },
      });

      try {
        await issueBillingDocumentInTransaction(tx, document.id, issuedAt);
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "Company receipt settings are incomplete or disabled."
        ) {
          await tx.billingDocumentRequest.update({
            where: { orderId: order.id },
            data: { status: "PENDING_REVIEW" },
          });
        } else {
          throw error;
        }
      }

      return tx.billingDocument.findUnique({
        where: { id: document.id },
        select: {
          id: true,
          status: true,
          documentNumber: true,
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return prisma.billingDocument.findFirst({
        where: { orderId },
        orderBy: { revision: "desc" },
        select: { id: true, status: true, documentNumber: true },
      });
    }

    throw error;
  }
}

function getTextFontRuns(
  text: string,
  fontFamily: "NotoSansThai" | "Helvetica" = "NotoSansThai",
): Array<{ text: string; font: Buffer | string }> {
  return (text.match(/[\u0E00-\u0E7F]+|[^\u0E00-\u0E7F]+/g) ?? [text]).map(
    (run) => ({
      text: run,
      font: /[\u0E00-\u0E7F]/.test(run)
        ? thaiFont
        : fontFamily === "Helvetica"
          ? "Helvetica"
          : latinFont,
    }),
  );
}
function wrapTextLines(
  document: PDFKit.PDFDocument,
  text: string,
  fontSize: number,
  maxWidth: number,
  fontFamily: "NotoSansThai" | "Helvetica" = "NotoSansThai",
): string[] {
  const wordSegmenter = new Intl.Segmenter("th", { granularity: "word" });
  const graphemeSegmenter = new Intl.Segmenter("th", { granularity: "grapheme" });
  const measure = (value: string) =>
    getTextFontRuns(value, fontFamily).reduce((width, run) => {
      document.font(run.font).fontSize(fontSize);
      return width + document.widthOfString(run.text);
    }, 0);
  const lines: string[] = [];
  let currentLine = "";
  for (const part of wordSegmenter.segment(text)) {
    const token = part.segment;
    if (currentLine && measure(currentLine + token) > maxWidth) {
      lines.push(currentLine);
      currentLine = "";
    }
    if (measure(token) <= maxWidth) {
      currentLine += token;
      continue;
    }
    for (const grapheme of graphemeSegmenter.segment(token)) {
      if (currentLine && measure(currentLine + grapheme.segment) > maxWidth) {
        lines.push(currentLine);
        currentLine = "";
      }
      currentLine += grapheme.segment;
    }
  }
  if (currentLine || lines.length === 0) lines.push(currentLine);
  return lines;
}
function writeText(
  document: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color = "#172033",
  maxWidth = 499,
  align: "left" | "center" | "right" = "left",
  fontFamily: "NotoSansThai" | "Helvetica" = "NotoSansThai",
): number {
  const lines = wrapTextLines(document, text, fontSize, maxWidth, fontFamily);
  const lineHeight = fontSize * 1.45;
  lines.forEach((line, lineIndex) => {
    const runs = getTextFontRuns(line, fontFamily);
    const renderedLineWidth = runs.reduce((width, run) => {
      document.font(run.font).fontSize(fontSize);
      return width + document.widthOfString(run.text);
    }, 0);
    const offset =
      align === "center"
        ? Math.max(0, (maxWidth - renderedLineWidth) / 2)
        : align === "right"
          ? Math.max(0, maxWidth - renderedLineWidth)
          : 0;
    let currentX = x + offset;
    for (const run of runs) {
      document.font(run.font).fontSize(fontSize).fillColor(color);
      document.text(run.text, currentX, y + lineIndex * lineHeight, {
        lineBreak: false,
      });
      currentX += document.widthOfString(run.text);
    }
  });
  return y + lines.length * lineHeight;
}
function formatDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Billing document contains an invalid issue date.");
  }

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "long",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function measureTextHeight(
  document: PDFKit.PDFDocument,
  text: string,
  fontSize: number,
  maxWidth: number,
): number {
  return wrapTextLines(document, text, fontSize, maxWidth).length * fontSize * 1.45;
}
function drawField(
  document: PDFKit.PDFDocument,
  label: string,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  writeText(document, label, x, y, 8, "#68778B", maxWidth);
  writeText(document, value, x, y + 15, 9, "#202B3C", maxWidth);
}

function resolveReceiptAssetPath(value: string | null | undefined, fallbackName: string): string {
  const brandingDirectory = join(process.cwd(), "public", "branding", "receipts");
  const uploadedPath = getBillingReceiptAssetPath(value);
  if (uploadedPath && existsSync(uploadedPath)) return uploadedPath;
  return join(brandingDirectory, fallbackName);
}
async function getReceiptAssetPaths(): Promise<{ logoPath: string; signaturePath: string }> {
  const profile = await prisma.billingCompanyProfile.findUnique({ where: { id: "primary" }, select: { logoUrl: true, signatureImageUrl: true } });
  return {
    logoPath: resolveReceiptAssetPath(profile?.logoUrl, "lumina-logo.png"),
    signaturePath: resolveReceiptAssetPath(profile?.signatureImageUrl, "authorized-signature.png"),
  };
}
async function generateReceiptLayoutPdf(
  snapshot: BillingDocumentSnapshot,
  layout: ReceiptLayout,
): Promise<Buffer> {
  const { logoPath, signaturePath } = await getReceiptAssetPaths();
  const document = new PDFDocument({
    size: "A4",
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    compress: true,
    info: {
      Title: "ใบเสร็จรับเงิน",
      Author: snapshot.issuer.legalName,
      Subject: snapshot.document.number,
    },
  });
  const chunks: Buffer[] = [];
  document.on("data", (chunk: Buffer) => chunks.push(chunk));
  const completed = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  renderReceiptLayout(
    {
      text(value, x, y, options) {
        writeText(
          document,
          value,
          x,
          y,
          options.fontSize,
          options.color,
          options.width,
          options.align,
          options.fontFamily,
        );
      },
      image(path, x, y, width, height) {
        if (path && existsSync(path)) document.image(path, x, y, { fit: [width, height] });
      },
      line(x1, y1, x2, y2, color, width) {
        document.moveTo(x1, y1).lineTo(x2, y2).lineWidth(width).strokeColor(color).stroke();
      },
      rect(x, y, width, height, fillColor, borderColor, strokeWidth) {
        const rectangle = document.rect(x, y, width, height);
        if (fillColor && borderColor) {
          rectangle.lineWidth(strokeWidth).fillColor(fillColor).strokeColor(borderColor).fillAndStroke();
          return;
        }
        if (fillColor) {
          rectangle.fill(fillColor);
          return;
        }
        if (borderColor) {
          rectangle.lineWidth(strokeWidth).strokeColor(borderColor).stroke();
        }
      },
    },
    layout,
    snapshot,
    {
      logo: existsSync(/* turbopackIgnore: true */ logoPath) ? logoPath : null,
      signature: existsSync(/* turbopackIgnore: true */ signaturePath) ? signaturePath : null,
    },
  );
  document.end();
  return completed;
}

export async function generateBillingDocumentPdf(
  snapshotValue: unknown,
): Promise<Buffer> {
  const snapshot = parseBillingDocumentSnapshot(snapshotValue);
  if (!snapshot) {
    throw new Error("Billing document snapshot is missing or invalid.");
  }
  if (snapshot.rendering) {
    return generateReceiptLayoutPdf(snapshot, snapshot.rendering.layout);
  }
  const { logoPath, signaturePath } = await getReceiptAssetPaths();
  const hasLogo = existsSync(/* turbopackIgnore: true */ logoPath);
  const hasSignature = existsSync(/* turbopackIgnore: true */ signaturePath);
  const colors = {
    navy: "#17365D",
    navyDark: "#102743",
    blue: "#315D8A",
    ink: "#202B3C",
    muted: "#68778B",
    line: "#D9E1EA",
    pale: "#F3F6FA",
    white: "#FFFFFF",
    green: "#18794E",
    greenPale: "#EAF5EF",
  };
  const document = new PDFDocument({
    size: "A4",
    margins: { top: 42, right: 48, bottom: 48, left: 48 },
    compress: true,
    info: {
      Title: "ใบเสร็จรับเงิน",
      Author: snapshot.issuer.legalName,
      Subject: snapshot.document.number,
    },
  });
  const chunks: Buffer[] = [];
  document.on("data", (chunk: Buffer) => chunks.push(chunk));
  const completed = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  const left = 48;
  const right = 547;
  const contentWidth = right - left;
  const drawRule = (y: number, color = colors.line, width = 1) => {
    document
      .moveTo(left, y)
      .lineTo(right, y)
      .lineWidth(width)
      .strokeColor(color)
      .stroke();
  };
  const drawSectionLabel = (label: string, x: number, y: number) => {
    writeText(document, label, x, y, 10, colors.blue, 230);
  };
  // Header: corporate identity and receipt title.
  if (hasLogo) {
    document.image(logoPath, left, 38, {
      fit: [76, 76],
      valign: "center",
    });
  }
  const brandX = hasLogo ? 136 : left;
  writeText(document, snapshot.issuer.legalName, brandX, 47, 12, colors.navyDark, 245);
  writeText(document, "VEQARI DONATE", brandX, 66, 9, colors.muted, 245);
  writeText(document, "ใบเสร็จรับเงิน", 365, 43, 21, colors.navyDark, 182);
  writeText(document, "RECEIPT", 365, 70, 9, colors.blue, 182);
  document.roundedRect(365, 91, 182, 23, 5).fillColor(colors.greenPale).fill();
  writeText(document, "ชำระเงินเรียบร้อยแล้ว", 375, 97, 9, colors.green, 162);
  drawRule(130, colors.navy, 1.5);
  // Document metadata.
  drawField(document, "เลขที่เอกสาร", snapshot.document.number, left, 146, 235);
  drawField(document, "วันที่ออกเอกสาร", formatDate(snapshot.document.issuedAt), 320, 146, 227);
  // Issuer and buyer panels.
  const panelTop = 205;
  const panelGap = 14;
  const panelWidth = (contentWidth - panelGap) / 2;
  const buyerX = left + panelWidth + panelGap;
  const panelTextWidth = panelWidth - 26;
  const issuerContentHeight =
    measureTextHeight(document, snapshot.issuer.legalName, 10, panelTextWidth) + 5 +
    measureTextHeight(document, `เลขประจำตัวผู้เสียภาษี ${snapshot.issuer.taxId}`, 8, panelTextWidth) + 3 +
    measureTextHeight(
      document,
      `สาขา ${snapshot.issuer.branchCode === "00000" ? "สำนักงานใหญ่" : snapshot.issuer.branchCode}`,
      8,
      panelTextWidth,
    ) + 3 +
    measureTextHeight(document, snapshot.issuer.address, 8, panelTextWidth) + 3 +
    (snapshot.issuer.phone
      ? measureTextHeight(document, `โทร. ${snapshot.issuer.phone}`, 8, panelTextWidth) + 3
      : 0) +
    (snapshot.issuer.email
      ? measureTextHeight(document, snapshot.issuer.email, 8, panelTextWidth)
      : 0);
  const buyerContentHeight =
    measureTextHeight(document, snapshot.buyer.name, 10, panelTextWidth) + 5 +
    (snapshot.buyer.taxId
      ? measureTextHeight(document, `เลขประจำตัวผู้เสียภาษี ${snapshot.buyer.taxId}`, 8, panelTextWidth) + 3
      : 0) +
    (snapshot.buyer.branchCode
      ? measureTextHeight(
          document,
          `สาขา ${snapshot.buyer.branchCode === "00000" ? "สำนักงานใหญ่" : snapshot.buyer.branchCode}`,
          8,
          panelTextWidth,
        ) + 3
      : 0) +
    measureTextHeight(document, snapshot.buyer.address || "-", 8, panelTextWidth) + 3 +
    measureTextHeight(document, snapshot.buyer.email, 8, panelTextWidth);
  const panelHeight = Math.max(
    176,
    Math.ceil(Math.max(issuerContentHeight, buyerContentHeight) + 50),
  );
  document.roundedRect(left, panelTop, panelWidth, panelHeight, 7).fillColor(colors.pale).fill();
  document.roundedRect(buyerX, panelTop, panelWidth, panelHeight, 7).fillColor(colors.pale).fill();
  drawSectionLabel("ผู้ออกเอกสาร", left + 13, panelTop + 13);
  drawSectionLabel("ข้อมูลผู้ซื้อ", buyerX + 13, panelTop + 13);
  let issuerY = panelTop + 35;
  issuerY =
    writeText(
      document,
      snapshot.issuer.legalName,
      left + 13,
      issuerY,
      10,
      colors.navyDark,
      panelWidth - 26,
    ) + 5;
  issuerY =
    writeText(
      document,
      `เลขประจำตัวผู้เสียภาษี ${snapshot.issuer.taxId}`,
      left + 13,
      issuerY,
      8,
      colors.ink,
      panelWidth - 26,
    ) + 3;
  issuerY =
    writeText(
      document,
      `สาขา ${snapshot.issuer.branchCode === "00000" ? "สำนักงานใหญ่" : snapshot.issuer.branchCode}`,
      left + 13,
      issuerY,
      8,
      colors.ink,
      panelWidth - 26,
    ) + 3;
  issuerY =
    writeText(
      document,
      snapshot.issuer.address,
      left + 13,
      issuerY,
      8,
      colors.ink,
      panelWidth - 26,
    ) + 3;
  if (snapshot.issuer.phone) {
    issuerY =
      writeText(
        document,
        `โทร. ${snapshot.issuer.phone}`,
        left + 13,
        issuerY,
        8,
        colors.muted,
        panelWidth - 26,
      ) + 3;
  }
  if (snapshot.issuer.email) {
    writeText(document, snapshot.issuer.email, left + 13, issuerY, 8, colors.muted, panelWidth - 26);
  }
  let buyerY = panelTop + 35;
  buyerY =
    writeText(
      document,
      snapshot.buyer.name,
      buyerX + 13,
      buyerY,
      10,
      colors.navyDark,
      panelWidth - 26,
    ) + 5;
  if (snapshot.buyer.taxId) {
    buyerY =
      writeText(
        document,
        `เลขประจำตัวผู้เสียภาษี ${snapshot.buyer.taxId}`,
        buyerX + 13,
        buyerY,
        8,
        colors.ink,
        panelWidth - 26,
      ) + 3;
  }
  if (snapshot.buyer.branchCode) {
    buyerY =
      writeText(
        document,
        `สาขา ${snapshot.buyer.branchCode === "00000" ? "สำนักงานใหญ่" : snapshot.buyer.branchCode}`,
        buyerX + 13,
        buyerY,
        8,
        colors.ink,
        panelWidth - 26,
      ) + 3;
  }
  buyerY =
    writeText(
      document,
      snapshot.buyer.address || "-",
      buyerX + 13,
      buyerY,
      8,
      colors.ink,
      panelWidth - 26,
    ) + 3;
  writeText(document, snapshot.buyer.email, buyerX + 13, buyerY, 8, colors.muted, panelWidth - 26);
  // Item table.
  const tableTop = panelTop + panelHeight + 25;
  document.roundedRect(left, tableTop, contentWidth, 31, 5).fillColor(colors.navy).fill();
  writeText(document, "รายละเอียดรายการ", left + 12, tableTop + 10, 9, colors.white, 285);
  writeText(document, "จำนวน", 365, tableTop + 10, 9, colors.white, 55);
  writeText(document, "จำนวนเงิน (บาท)", 425, tableTop + 10, 9, colors.white, 110);
  const itemTop = tableTop + 45;
  const descriptionBottom = writeText(document, snapshot.item.description, left + 12, itemTop, 9, colors.ink, 285);
  writeText(document, "1", 380, itemTop, 9, colors.ink, 35);
  writeText(document, formatAmount(snapshot.item.totalAmount), 425, itemTop, 9, colors.ink, 110);
  const itemBottom = Math.max(itemTop + 24, descriptionBottom + 8);
  drawRule(itemBottom, colors.line);
  // Total summary.
  const totalsTop = itemBottom + 17;
  writeText(document, "ยอดรวมทั้งสิ้น", 340, totalsTop + 8, 10, colors.navyDark, 100);
  document.roundedRect(430, totalsTop, 117, 43, 6).fillColor(colors.pale).fill();
  writeText(document, formatAmount(snapshot.item.totalAmount), 438, totalsTop + 12, 13, colors.navyDark, 101);
  writeText(document, "สถานะการชำระเงิน: ชำระแล้ว", left, totalsTop + 58, 8, colors.green, 260);
  let referenceY = totalsTop + 78;
  referenceY =
    writeText(
      document,
      `อ้างอิงคำสั่งซื้อ  ${snapshot.orderReference}`,
      left,
      referenceY,
      8,
      colors.muted,
      contentWidth,
    ) + 3;
  if (snapshot.paymentReference) {
    referenceY =
      writeText(
        document,
        `อ้างอิงการชำระเงิน  ${snapshot.paymentReference}`,
        left,
        referenceY,
        8,
        colors.muted,
        contentWidth,
      ) + 3;
  }
  // Authorized signature area. Signature image is optional for safe local/build execution.
  const signatureTop = Math.max(650, referenceY + 24);
  if (signatureTop > 665) {
    document.addPage({ size: "A4", margins: { top: 42, right: 48, bottom: 48, left: 48 } });
  }
  const finalSignatureTop = signatureTop > 665 ? 590 : signatureTop;
  drawRule(finalSignatureTop, colors.line);
  if (hasSignature) {
    document.image(signaturePath, 390, finalSignatureTop + 8, {
      fit: [115, 48],
      align: "center",
      valign: "center",
    });
  }
  writeText(document, "ผู้มีอำนาจลงนาม", 385, finalSignatureTop + 59, 8, colors.muted, 150);
  writeText(document, snapshot.issuer.legalName, 365, finalSignatureTop + 75, 8, colors.ink, 182);
  writeText(
    document,
    "เอกสารฉบับนี้ออกโดยระบบ VEQARI DONATE",
    left,
    finalSignatureTop + 91,
    7,
    colors.muted,
    300,
  );
  writeText(
    document,
    "จัดทำเอกสารโดย บริษัท ลูมินา เทคโนโลยีส์ จำกัด",
    left,
    finalSignatureTop + 103,
    7,
    colors.muted,
    300,
  );
  writeText(
    document,
    "LUMINA TECHNOLOGIES CO., LTD.",
    left,
    finalSignatureTop + 115,
    7,
    colors.muted,
    300,
  );
  document.end();
  return completed;
}
