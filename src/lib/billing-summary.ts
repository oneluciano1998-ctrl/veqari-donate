
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import PDFDocument from "pdfkit";

const require = createRequire(`${process.cwd()}/package.json`);

const thaiFont = readFileSync(
  require.resolve(
    "@fontsource/noto-sans-thai/files/noto-sans-thai-thai-400-normal.woff",
  ),
);

export type BillingSummaryPeriod = "DAILY" | "MONTHLY";

export type BillingSummary = {
  period: BillingSummaryPeriod;
  start: Date;
  end: Date;
  orders: Array<{
    orderNumber: string;
    productType: "SUBSCRIPTION" | "QUOTA_PACK";
    amount: number;
    paidAt: Date;
  }>;
  subscriptionCount: number;
  subscriptionAmount: number;
  quotaPackCount: number;
  quotaPackAmount: number;
  totalCount: number;
  totalAmount: number;
};

function bangkokDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

function bangkokMidnight(
  year: number,
  month: number,
  day: number,
): Date {
  return new Date(
    Date.UTC(year, month - 1, day) - 7 * 60 * 60 * 1000,
  );
}

export function getPreviousBillingPeriod(
  period: BillingSummaryPeriod,
  now = new Date(),
) {
  const { year, month, day } = bangkokDateParts(now);

  if (period === "DAILY") {
    const end = bangkokMidnight(year, month, day);

    const previous = new Date(
      Date.UTC(year, month - 1, day - 1),
    );

    return {
      start: bangkokMidnight(
        previous.getUTCFullYear(),
        previous.getUTCMonth() + 1,
        previous.getUTCDate(),
      ),
      end,
    };
  }

  const end = bangkokMidnight(year, month, 1);

  const previousMonth = new Date(
    Date.UTC(year, month - 2, 1),
  );

  return {
    start: bangkokMidnight(
      previousMonth.getUTCFullYear(),
      previousMonth.getUTCMonth() + 1,
      1,
    ),
    end,
  };
}

export async function getBillingSummary(
  period: BillingSummaryPeriod,
  start: Date,
  end: Date,
): Promise<BillingSummary> {
  // Load Prisma only when database access is actually required.
  // This keeps date calculation and other pure functions independent
  // from DATABASE_URL.
  const { prisma } = await import("@/lib/prisma");

  const orders = await prisma.order.findMany({
    where: {
      status: "PAID",
      paidAt: {
        gte: start,
        lt: end,
      },
      productType: {
        in: ["SUBSCRIPTION", "QUOTA_PACK"],
      },
      payments: {
        some: {
          status: "PAID",
        },
      },
    },
    select: {
      orderNumber: true,
      productType: true,
      amount: true,
      paidAt: true,
    },
    orderBy: [
      { paidAt: "asc" },
      { orderNumber: "asc" },
    ],
  });

  const validOrders = orders.filter(
    (
      order,
    ): order is typeof order & { paidAt: Date } =>
      order.paidAt instanceof Date &&
      Number.isSafeInteger(order.amount) &&
      order.amount >= 0,
  );

  const subscriptionOrders = validOrders.filter(
    (order) => order.productType === "SUBSCRIPTION",
  );

  const quotaPackOrders = validOrders.filter(
    (order) => order.productType === "QUOTA_PACK",
  );

  const sum = (items: typeof validOrders) =>
    items.reduce((total, order) => total + order.amount, 0);

  return {
    period,
    start,
    end,
    orders: validOrders,
    subscriptionCount: subscriptionOrders.length,
    subscriptionAmount: sum(subscriptionOrders),
    quotaPackCount: quotaPackOrders.length,
    quotaPackAmount: sum(quotaPackOrders),
    totalCount: validOrders.length,
    totalAmount: sum(validOrders),
  };
}

function formatThaiDate(date: Date): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
  }).format(date);
}

function formatMoney(amount: number): string {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
  }).format(amount);
}

export async function generateBillingSummaryPdf(
  summary: BillingSummary,
): Promise<Buffer> {
  const document = new PDFDocument({
    size: "A4",
    margins: {
      top: 48,
      right: 48,
      bottom: 48,
      left: 48,
    },
    compress: true,
    info: {
      Title:
        summary.period === "DAILY"
          ? "รายงานรายได้ประจำวัน"
          : "รายงานรายได้ประจำเดือน",
      Author: "VEQARI Donate",
    },
  });

  const chunks: Buffer[] = [];

  document.registerFont("Thai", thaiFont);

  document.on("data", (chunk: Buffer) => {
    chunks.push(chunk);
  });

  const completed = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => {
      resolve(Buffer.concat(chunks));
    });

    document.on("error", reject);
  });

  const write = (
    value: string,
    x: number,
    y: number,
    size = 11,
    color = "#202B3C",
  ) =>
    document
      .font("Thai")
      .fontSize(size)
      .fillColor(color)
      .text(value, x, y, { width: 500 });

  write("VEQARI DONATE", 48, 48, 10, "#315D8A");

  write(
    summary.period === "DAILY"
      ? "รายงานสรุปรายได้ประจำวัน"
      : "รายงานสรุปรายได้ประจำเดือน",
    48,
    76,
    20,
    "#102743",
  );

  write(
    `ช่วงเวลา: ${formatThaiDate(summary.start)} ถึง ${formatThaiDate(
      new Date(summary.end.getTime() - 1),
    )}`,
    48,
    112,
    10,
    "#68778B",
  );

  document
    .moveTo(48, 145)
    .lineTo(547, 145)
    .lineWidth(1)
    .strokeColor("#D9E1EA")
    .stroke();

  const rows = [
    [
      "Subscription",
      summary.subscriptionCount,
      summary.subscriptionAmount,
    ],
    [
      "Quota Pack",
      summary.quotaPackCount,
      summary.quotaPackAmount,
    ],
    [
      "รวมทั้งหมด",
      summary.totalCount,
      summary.totalAmount,
    ],
  ] as const;

  let y = 172;

  write("ประเภทรายการ", 48, y, 10, "#68778B");
  write("จำนวน", 330, y, 10, "#68778B");
  write("ยอดรวม", 410, y, 10, "#68778B");

  y += 30;

  for (const [label, count, amount] of rows) {
    write(
      label,
      48,
      y,
      12,
      label === "รวมทั้งหมด" ? "#102743" : "#202B3C",
    );

    write(String(count), 330, y, 12);
    write(formatMoney(amount), 410, y, 12);

    y += 34;
  }

  document
    .moveTo(48, y - 12)
    .lineTo(547, y - 12)
    .lineWidth(1)
    .strokeColor("#D9E1EA")
    .stroke();

  write(
    `จำนวนธุรกรรมที่ยืนยันแล้ว: ${summary.totalCount} รายการ`,
    48,
    y + 12,
    10,
    "#68778B",
  );

  write(
    "รายงานนี้รวมเฉพาะคำสั่งซื้อที่มีสถานะ PAID และมีรายการชำระเงิน PAID เท่านั้น",
    48,
    y + 34,
    9,
    "#68778B",
  );

  document.end();

  return completed;
}

export function makeBillingSummaryDeliveryKey(
  period: BillingSummaryPeriod,
  start: Date,
  end: Date,
): string {
  return `billing-summary:${period}:${start.toISOString()}:${end.toISOString()}`;
}
