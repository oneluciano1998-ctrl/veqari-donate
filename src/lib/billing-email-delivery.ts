
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { generateBillingDocumentPdf } from "@/lib/billing-documents";
import {
  generateCompanyTransactionReportPdf,
  type CompanyTransactionSnapshot,
} from "@/lib/billing-company-transaction";
import {
  getBillingSummary,
  generateBillingSummaryPdf,
  getPreviousBillingPeriod,
  makeBillingSummaryDeliveryKey,
  type BillingSummary,
  type BillingSummaryPeriod,
} from "@/lib/billing-summary";
import {
  BillingEmailDeliveryError,
  sendBillingPdfEmail,
} from "@/lib/email";

const MAX_ATTEMPTS = 8;
const BATCH_SIZE = 10;
const PROCESSING_TIMEOUT_MS = 5 * 60 * 1000;

// PDF email delivery is deferred for the current VEQARI Donate release.
// Keep the queue and delivery implementation intact for a future release.
const BILLING_PDF_EMAIL_DELIVERY_ENABLED = false;

type DeliveryLog = {
  id: string;
  recipientEmail: string | null;
  subject: string;
  deliveryType:
    | "TRANSACTION_RECEIPT"
    | "COMPANY_TRANSACTION_REPORT"
    | "DAILY_SUMMARY"
    | "MONTHLY_SUMMARY";
  recipientType: "CUSTOMER" | "COMPANY" | "LEGACY";
  billingDocumentId: string | null;
  metadata: Prisma.JsonValue | null;
  attemptCount: number;
};

function requiredCompanyEmail(): string {
  const email = process.env.COMPANY_BILLING_EMAIL?.trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      "COMPANY_BILLING_EMAIL is not configured with a valid email address.",
    );
  }

  return email;
}

function makeReceiptKey(
  documentId: string,
  recipientType: "CUSTOMER" | "COMPANY",
): string {
  return `billing-receipt:${documentId}:${recipientType}`;
}

export async function queueBillingDocumentEmails(
  documentId: string,
): Promise<number> {
  if (!BILLING_PDF_EMAIL_DELIVERY_ENABLED) return 0;

  const companyEmail = requiredCompanyEmail();

  const document = await prisma.billingDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      status: true,
      recipientEmail: true,
      issuedSnapshot: true,
      orderId: true,
      userId: true,
    },
  });

  if (
    !document ||
    document.status !== "ISSUED" ||
    !document.issuedSnapshot
  ) {
    return 0;
  }

  const snapshot = document.issuedSnapshot as Prisma.JsonObject;

  const buyerEmail =
    typeof snapshot.buyer === "object" &&
    snapshot.buyer !== null &&
    "email" in snapshot.buyer &&
    typeof snapshot.buyer.email === "string"
      ? snapshot.buyer.email
      : document.recipientEmail;

  const customerEmail = buyerEmail || document.recipientEmail;

  if (!customerEmail || !companyEmail) {
    throw new Error("Billing email recipients are incomplete.");
  }

  const recipients = [
    {
      recipientEmail: customerEmail,
      recipientType: "CUSTOMER" as const,
      deliveryKey: makeReceiptKey(document.id, "CUSTOMER"),
      subject: `ใบเสร็จรับเงิน ${
        typeof snapshot.document === "object" &&
        snapshot.document !== null &&
        "number" in snapshot.document
          ? String(snapshot.document.number)
          : "VEQARI Donate"
      }`,
    },
    {
      recipientEmail: companyEmail,
      recipientType: "COMPANY" as const,
      deliveryKey: makeReceiptKey(document.id, "COMPANY"),
      subject: `สำเนาใบเสร็จรับเงิน ${
        typeof snapshot.document === "object" &&
        snapshot.document !== null &&
        "number" in snapshot.document
          ? String(snapshot.document.number)
          : "VEQARI Donate"
      }`,
    },
  ];

  const result = await prisma.emailDeliveryLog.createMany({
    data: recipients.map((recipient) => ({
      userId: document.userId,
      orderId: document.orderId,
      billingDocumentId: document.id,
      recipientEmail: recipient.recipientEmail,
      recipientType: recipient.recipientType,
      deliveryType: "TRANSACTION_RECEIPT" as const,
      deliveryKey: recipient.deliveryKey,
      subject: recipient.subject,
      status: "PENDING" as const,
    })),
    skipDuplicates: true,
  });

  return result.count;
}

export async function queueAndProcessBillingDocumentEmails(
  documentId: string,
): Promise<{
  queued: number;
  sent: number;
  failed: number;
  skipped: number;
}> {
  const queued = await queueBillingDocumentEmails(documentId);

  const deliveryKeys = [
    makeReceiptKey(documentId, "CUSTOMER"),
    makeReceiptKey(documentId, "COMPANY"),
  ];

  const deliveries = await prisma.emailDeliveryLog.findMany({
    where: { deliveryKey: { in: deliveryKeys } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  const results = await Promise.all(
    deliveries.map(({ id }) => processDelivery(id, new Date())),
  );

  return {
    queued,
    sent: results.filter((result) => result === "SENT").length,
    failed: results.filter((result) => result === "FAILED").length,
    skipped: results.filter((result) => result === "SKIPPED").length,
  };
}

async function queueSummary(
  period: BillingSummaryPeriod,
  now: Date,
): Promise<number> {
  const companyEmail = requiredCompanyEmail();

  const { start, end } = getPreviousBillingPeriod(period, now);

  const deliveryKey = makeBillingSummaryDeliveryKey(
    period,
    start,
    end,
  );

  const summary = await getBillingSummary(period, start, end);

  const deliveryType =
    period === "DAILY" ? "DAILY_SUMMARY" : "MONTHLY_SUMMARY";

  const label =
    period === "DAILY"
      ? "รายงานรายได้ประจำวัน"
      : "รายงานรายได้ประจำเดือน";

  const result = await prisma.emailDeliveryLog.createMany({
    data: [
      {
        recipientEmail: companyEmail,
        recipientType: "COMPANY",
        deliveryType,
        deliveryKey,
        subject: `${label} VEQARI Donate`,
        status: "PENDING",
        metadata: {
          period,
          start: start.toISOString(),
          end: end.toISOString(),
          subscriptionCount: summary.subscriptionCount,
          subscriptionAmount: summary.subscriptionAmount,
          quotaPackCount: summary.quotaPackCount,
          quotaPackAmount: summary.quotaPackAmount,
          totalCount: summary.totalCount,
          totalAmount: summary.totalAmount,
        },
      },
    ],
    skipDuplicates: true,
  });

  return result.count;
}

export async function queuePendingPaidReceiptEmails(): Promise<number> {
  if (!BILLING_PDF_EMAIL_DELIVERY_ENABLED) return 0;

  requiredCompanyEmail();

  const documents = await prisma.billingDocument.findMany({
    where: {
      status: "ISSUED",
      issuedSnapshot: { not: Prisma.DbNull },
      OR: [
        {
          emailDeliveryLogs: {
            none: {
              deliveryType: "TRANSACTION_RECEIPT",
              recipientType: "CUSTOMER",
            },
          },
        },
        {
          emailDeliveryLogs: {
            none: {
              deliveryType: "TRANSACTION_RECEIPT",
              recipientType: "COMPANY",
            },
          },
        },
      ],
    },
    orderBy: { issuedAt: "asc" },
    take: 100,
    select: { id: true },
  });

  let queued = 0;

  for (const document of documents) {
    try {
      queued += await queueBillingDocumentEmails(document.id);
    } catch (error) {
      console.error(
        `Unable to queue receipt email for document ${document.id}:`,
        error,
      );
    }
  }

  return queued;
}

export async function queueDueBillingSummaries(
  now = new Date(),
): Promise<{
  receipts: number;
  daily: number;
  monthly: number;
}> {
  if (!BILLING_PDF_EMAIL_DELIVERY_ENABLED) {
    return { receipts: 0, daily: 0, monthly: 0 };
  }

  const receipts = await queuePendingPaidReceiptEmails();

  const bangkokDay = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
  }).format(now);

  const daily = await queueSummary("DAILY", now);

  const monthly =
    bangkokDay === "01"
      ? await queueSummary("MONTHLY", now)
      : 0;

  return { receipts, daily, monthly };
}

function retryAt(attemptCount: number, now: Date): Date {
  const delayMinutes = Math.min(
    24 * 60,
    2 ** Math.min(attemptCount, 10),
  );

  return new Date(now.getTime() + delayMinutes * 60 * 1000);
}

async function claimDelivery(
  id: string,
  now: Date,
): Promise<boolean> {
  const claimed = await prisma.emailDeliveryLog.updateMany({
    where: {
      id,
      deliveryKey: { not: null },
      recipientType: { in: ["CUSTOMER", "COMPANY"] },
      status: { in: ["PENDING", "FAILED"] },
      outcomeUnknown: false,
      attemptCount: { lt: MAX_ATTEMPTS },
      OR: [
        { nextRetryAt: null },
        { nextRetryAt: { lte: now } },
      ],
    },
    data: {
      status: "PROCESSING",
      attemptCount: { increment: 1 },
      processingAt: now,
      lastAttemptAt: now,
      lastError: null,
    },
  });

  return claimed.count === 1;
}

async function loadDelivery(
  id: string,
): Promise<DeliveryLog | null> {
  return prisma.emailDeliveryLog.findUnique({
    where: { id },
    select: {
      id: true,
      recipientEmail: true,
      subject: true,
      deliveryType: true,
      recipientType: true,
      billingDocumentId: true,
      metadata: true,
      attemptCount: true,
    },
  }) as Promise<DeliveryLog | null>;
}

async function buildAttachment(
  delivery: DeliveryLog,
): Promise<{
  pdf: Buffer;
  filename: string;
  text: string;
}> {
  if (delivery.deliveryType === "TRANSACTION_RECEIPT") {
    if (!delivery.billingDocumentId) {
      throw new Error(
        "Receipt delivery is missing its billing document reference.",
      );
    }

    const document = await prisma.billingDocument.findUnique({
      where: { id: delivery.billingDocumentId },
      select: {
        status: true,
        documentNumber: true,
        issuedSnapshot: true,
      },
    });

    if (
      !document ||
      document.status !== "ISSUED" ||
      !document.issuedSnapshot
    ) {
      throw new Error("Issued receipt snapshot is unavailable.");
    }

    return {
      pdf: await generateBillingDocumentPdf(
        document.issuedSnapshot,
      ),
      filename: `${
        document.documentNumber ?? "VEQARI-Receipt"
      }.pdf`,
      text: "แนบใบเสร็จรับเงินจาก VEQARI Donate ในรูปแบบ PDF",
    };
  }

  const metadata = delivery.metadata;

  if (delivery.deliveryType === "COMPANY_TRANSACTION_REPORT") {
    if (
      typeof metadata !== "object" ||
      metadata === null ||
      Array.isArray(metadata)
    ) {
      throw new Error("Company transaction report metadata is invalid.");
    }
    const reportMetadata = metadata as Prisma.JsonObject;

    const requiredString = (key: string): string => {
      const value = reportMetadata[key];
      if (typeof value !== "string" || !value.trim()) {
        throw new Error(`Company transaction report field ${key} is invalid.`);
      }
      return value;
    };
    const amount = reportMetadata.amount;
    const productType = reportMetadata.productType;
    const paidAt = new Date(requiredString("paidAt"));
    if (
      (productType !== "SUBSCRIPTION" && productType !== "QUOTA_PACK") ||
      typeof amount !== "number" ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      requiredString("currency") !== "THB" ||
      !Number.isFinite(paidAt.getTime())
    ) {
      throw new Error("Company transaction report snapshot is invalid.");
    }

    const snapshot: CompanyTransactionSnapshot = {
      orderNumber: requiredString("orderNumber"),
      productType,
      planName: requiredString("planName"),
      amount,
      currency: "THB",
      provider: requiredString("provider"),
      providerTransactionId: requiredString("providerTransactionId"),
      slipReference: requiredString("slipReference"),
      paidAt,
      buyer: {
        type:
          reportMetadata.buyerType === "INDIVIDUAL" ||
          reportMetadata.buyerType === "COMPANY"
            ? reportMetadata.buyerType
            : null,
        name: requiredString("buyerName"),
        email: requiredString("buyerEmail"),
        address:
          typeof reportMetadata.buyerAddress === "string"
            ? reportMetadata.buyerAddress
            : null,
        taxId:
          typeof reportMetadata.taxId === "string"
            ? reportMetadata.taxId
            : null,
        branchCode:
          typeof reportMetadata.branchCode === "string"
            ? reportMetadata.branchCode
            : null,
      },
    };

    return {
      pdf: await generateCompanyTransactionReportPdf(snapshot),
      filename: `VEQARI-Company-Transaction-${snapshot.orderNumber}.pdf`,
      text: "แนบรายงานธุรกรรมภายในบริษัท VEQARI Donate ไม่ใช่ใบเสร็จรับเงินหรือใบกำกับภาษี",
    };
  }

  if (
    typeof metadata !== "object" ||
    metadata === null ||
    !("period" in metadata) ||
    !("start" in metadata) ||
    !("end" in metadata)
  ) {
    throw new Error(
      "Billing summary period metadata is invalid.",
    );
  }

  if (
    metadata.period !== "DAILY" &&
    metadata.period !== "MONTHLY"
  ) {
    throw new Error(
      "Billing summary period metadata is invalid.",
    );
  }

  const period: BillingSummaryPeriod = metadata.period;

  const start = new Date(String(metadata.start));
  const end = new Date(String(metadata.end));

  const numericFields = [
    "subscriptionCount",
    "subscriptionAmount",
    "quotaPackCount",
    "quotaPackAmount",
    "totalCount",
    "totalAmount",
  ] as const;

  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start >= end ||
    numericFields.some(
      (field) =>
        !(field in metadata) ||
        typeof metadata[field] !== "number" ||
        !Number.isSafeInteger(metadata[field]) ||
        Number(metadata[field]) < 0,
    )
  ) {
    throw new Error("Billing summary snapshot is invalid.");
  }

  const summary: BillingSummary = {
    period,
    start,
    end,
    orders: [],
    subscriptionCount: Number(metadata.subscriptionCount),
    subscriptionAmount: Number(metadata.subscriptionAmount),
    quotaPackCount: Number(metadata.quotaPackCount),
    quotaPackAmount: Number(metadata.quotaPackAmount),
    totalCount: Number(metadata.totalCount),
    totalAmount: Number(metadata.totalAmount),
  };

  if (
    summary.subscriptionCount + summary.quotaPackCount !==
      summary.totalCount ||
    summary.subscriptionAmount + summary.quotaPackAmount !==
      summary.totalAmount
  ) {
    throw new Error(
      "Billing summary snapshot totals do not reconcile.",
    );
  }

  const pdf = await generateBillingSummaryPdf(summary);

  const dateLabel = start.toISOString().slice(0, 10);

  return {
    pdf,
    filename: `VEQARI-${period}-Billing-Summary-${dateLabel}.pdf`,
    text: "แนบรายงานสรุปรายได้ VEQARI Donate ในรูปแบบ PDF",
  };
}

async function processDelivery(
  id: string,
  now: Date,
): Promise<"SENT" | "FAILED" | "SKIPPED"> {
  if (!BILLING_PDF_EMAIL_DELIVERY_ENABLED) return "SKIPPED";

  if (!(await claimDelivery(id, now))) {
    return "SKIPPED";
  }

  const delivery = await loadDelivery(id);

  if (!delivery) {
    return "SKIPPED";
  }

  let attachment: {
    pdf: Buffer;
    filename: string;
    text: string;
  };

  try {
    attachment = await buildAttachment(delivery);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.slice(0, 4000)
        : "Unable to build billing PDF attachment.";

    await prisma.emailDeliveryLog.update({
      where: { id },
      data: {
        status: "FAILED",
        processingAt: null,
        outcomeUnknown: false,
        lastError: message,
        nextRetryAt:
          delivery.attemptCount < MAX_ATTEMPTS
            ? retryAt(delivery.attemptCount, new Date())
            : null,
      },
    });

    return "FAILED";
  }

  let recipientEmail = delivery.recipientEmail;
  if (!recipientEmail && delivery.recipientType === "COMPANY") {
    try {
      recipientEmail = requiredCompanyEmail();
      await prisma.emailDeliveryLog.update({
        where: { id },
        data: { recipientEmail },
      });
    } catch (error) {
      const message = error instanceof Error
        ? error.message.slice(0, 4000)
        : "Company billing email is not configured.";
      await prisma.emailDeliveryLog.update({
        where: { id },
        data: {
          status: "FAILED",
          processingAt: null,
          outcomeUnknown: false,
          lastError: message,
          nextRetryAt: delivery.attemptCount < MAX_ATTEMPTS
            ? retryAt(delivery.attemptCount, new Date())
            : null,
        },
      });
      return "FAILED";
    }
  }

  if (!recipientEmail) {
    await prisma.emailDeliveryLog.update({
      where: { id },
      data: {
        status: "FAILED",
        processingAt: null,
        outcomeUnknown: false,
        lastError: "Email recipient is missing.",
        nextRetryAt: null,
      },
    });
    return "FAILED";
  }

  let providerMessageId: string;

  try {
    providerMessageId = await sendBillingPdfEmail({
      to: recipientEmail,
      subject: delivery.subject,
      text: attachment.text,
      filename: attachment.filename,
      pdf: attachment.pdf,
    });
  } catch (error) {
    const outcomeUnknown =
      error instanceof BillingEmailDeliveryError &&
      error.outcomeUnknown;

    const message =
      error instanceof Error
        ? error.message.slice(0, 4000)
        : "Unknown billing email delivery error.";

    await prisma.emailDeliveryLog.update({
      where: { id },
      data: {
        status: "FAILED",
        processingAt: null,
        outcomeUnknown,
        lastError: outcomeUnknown
          ? `${message} Automatic retry is paused to avoid duplicate delivery; reconcile the provider result before retrying.`
          : message,
        nextRetryAt:
          !outcomeUnknown &&
          delivery.attemptCount < MAX_ATTEMPTS
            ? retryAt(delivery.attemptCount, new Date())
            : null,
      },
    });

    return "FAILED";
  }

  try {
    await prisma.emailDeliveryLog.update({
      where: { id },
      data: {
        status: "SENT",
        providerMessageId,
        sentAt: new Date(),
        processingAt: null,
        nextRetryAt: null,
        outcomeUnknown: false,
        lastError: null,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.slice(0, 3000)
        : "Email accepted but delivery state persistence failed.";

    try {
      await prisma.emailDeliveryLog.update({
        where: { id },
        data: {
          status: "FAILED",
          providerMessageId,
          processingAt: null,
          outcomeUnknown: true,
          nextRetryAt: null,
          lastError: `Provider accepted the email (${providerMessageId}), but the SENT state could not be persisted: ${message}. Automatic retry is paused.`,
        },
      });
    } catch (recoveryError) {
      console.error(
        "Unable to persist ambiguous billing email delivery state:",
        recoveryError,
      );
    }

    return "FAILED";
  }

  if (
    delivery.billingDocumentId &&
    delivery.recipientType === "CUSTOMER"
  ) {
    try {
      await prisma.billingDocument.updateMany({
        where: {
          id: delivery.billingDocumentId,
          status: "ISSUED",
          emailSentAt: null,
        },
        data: { emailSentAt: new Date() },
      });
    } catch (error) {
      console.error(
        "Receipt email was sent, but the legacy emailSentAt marker could not be updated:",
        error,
      );
    }
  }

  return "SENT";
}

export async function processBillingEmailOutbox(
  now = new Date(),
): Promise<{
  sent: number;
  failed: number;
  skipped: number;
}> {
  if (!BILLING_PDF_EMAIL_DELIVERY_ENABLED) {
    return { sent: 0, failed: 0, skipped: 0 };
  }

  await prisma.emailDeliveryLog.updateMany({
    where: {
      status: "PROCESSING",
      updatedAt: {
        lt: new Date(
          now.getTime() - PROCESSING_TIMEOUT_MS,
        ),
      },
    },
    data: {
      status: "FAILED",
      processingAt: null,
      outcomeUnknown: true,
      nextRetryAt: null,
      lastError:
        "Delivery worker stopped while processing. Provider outcome is unknown; automatic retry is paused to prevent duplicate email.",
    },
  });

  const candidates = await prisma.emailDeliveryLog.findMany({
    where: {
      deliveryKey: { not: null },
      recipientType: { in: ["CUSTOMER", "COMPANY"] },
      OR: [
        { status: "PENDING" },
        {
          status: "FAILED",
          nextRetryAt: { lte: now },
        },
      ],
      outcomeUnknown: false,
      attemptCount: { lt: MAX_ATTEMPTS },
    },
    orderBy: { createdAt: "asc" },
    take: BATCH_SIZE,
    select: { id: true },
  });

  const results = await Promise.all(
    candidates.map(({ id }) => processDelivery(id, now)),
  );

  return {
    sent: results.filter((result) => result === "SENT").length,
    failed: results.filter((result) => result === "FAILED").length,
    skipped: results.filter((result) => result === "SKIPPED").length,
  };
}
