import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import PDFDocument from "pdfkit";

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

const graphemeSegmenter = new Intl.Segmenter("th", {
  granularity: "grapheme",
});

export type CompanyTransactionSnapshot = {
  orderNumber: string;
  productType: "SUBSCRIPTION" | "QUOTA_PACK";
  planName: string;
  amount: number;
  currency: "THB";
  provider: string;
  providerTransactionId: string;
  slipReference: string;
  paidAt: Date;
  buyer: {
    type: "INDIVIDUAL" | "COMPANY" | null;
    name: string;
    email: string;
    address: string | null;
    taxId: string | null;
    branchCode: string | null;
  };
};

const PAGE_LEFT = 48;
const PAGE_RIGHT = 547;
const PAGE_WIDTH = PAGE_RIGHT - PAGE_LEFT;
const CONTENT_BOTTOM = 794;
const BUYER_VALUE_X = 205;
const BUYER_VALUE_WIDTH = 340;
const BUYER_FONT_SIZE = 11;
const BUYER_LINE_GAP = 3;


type FontName = "Thai" | "Latin";
type TextRun = { font: FontName; text: string };
type TextLine = TextRun[];

function fontForGrapheme(grapheme: string): FontName {
  return /[\u0E00-\u0E7F]/u.test(grapheme) ? "Thai" : "Latin";
}

function groupTextRuns(graphemes: string[]): TextRun[] {
  const runs: TextRun[] = [];

  for (const grapheme of graphemes) {
    const font = fontForGrapheme(grapheme);
    const previous = runs[runs.length - 1];

    if (previous?.font === font) {
      previous.text += grapheme;
    } else {
      runs.push({ font, text: grapheme });
    }
  }

  return runs;
}

function measureGrapheme(
  document: InstanceType<typeof PDFDocument>,
  grapheme: string,
  fontSize: number,
): number {
  document.font(fontForGrapheme(grapheme)).fontSize(fontSize);
  return document.widthOfString(grapheme);
}

function wrapMixedText(
  document: InstanceType<typeof PDFDocument>,
  value: string,
  width: number,
  fontSize: number,
): TextLine[] {
  const graphemes = Array.from(
    graphemeSegmenter.segment(value),
    (segment) => segment.segment,
  );
  const lines: TextLine[] = [];
  let current: string[] = [];
  let currentWidth = 0;

  const flush = () => {
    lines.push(groupTextRuns(current));
    current = [];
    currentWidth = 0;
  };

  for (const grapheme of graphemes) {
    if (grapheme === "\n") {
      flush();
      continue;
    }

    const graphemeWidth = measureGrapheme(document, grapheme, fontSize);

    if (current.length > 0 && currentWidth + graphemeWidth > width) {
      // Prefer a whitespace boundary where practical, but never split a grapheme.
      let breakIndex = -1;
      for (let index = current.length - 1; index >= 0; index -= 1) {
        if (/^\s+$/u.test(current[index])) {
          breakIndex = index;
          break;
        }
      }

      if (breakIndex >= Math.floor(current.length * 0.6)) {
        const carry = current.splice(breakIndex + 1);
        flush();
        current = carry;
        currentWidth = current.reduce(
          (sum, item) => sum + measureGrapheme(document, item, fontSize),
          0,
        );
      } else {
        flush();
      }
    }

    current.push(grapheme);
    currentWidth += graphemeWidth;
  }

  if (current.length > 0 || lines.length === 0) {
    flush();
  }

  return lines;
}

function drawMixedText(
  document: InstanceType<typeof PDFDocument>,
  value: string,
  x: number,
  y: number,
  options: {
    width: number;
    fontSize: number;
    color: string;
    lineGap?: number;
    lineHeight?: number;
  },
): number {
  const lines = wrapMixedText(document, value, options.width, options.fontSize);
  const lineHeight = options.lineHeight ?? options.fontSize * 1.45 + (options.lineGap ?? 0);

  lines.forEach((line, lineIndex) => {
    let cursorX = x;
    const lineY = y + lineIndex * lineHeight;

    for (const run of line) {
      document
        .font(run.font)
        .fontSize(options.fontSize)
        .fillColor(options.color)
        .text(run.text, cursorX, lineY, { lineBreak: false });

      cursorX += document.widthOfString(run.text);
    }
  });

  return lines.length * lineHeight;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "long",
    timeStyle: "medium",
  }).format(date);
}

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function validateSnapshot(snapshot: CompanyTransactionSnapshot): void {
  if (
    !snapshot.orderNumber?.trim() ||
    !snapshot.planName?.trim() ||
    !Number.isSafeInteger(snapshot.amount) ||
    snapshot.amount < 0 ||
    snapshot.currency !== "THB" ||
    snapshot.provider?.trim() !== "SLIP2GO" ||
    !snapshot.providerTransactionId?.trim() ||
    !snapshot.slipReference?.trim() ||
    !(snapshot.paidAt instanceof Date) ||
    !Number.isFinite(snapshot.paidAt.getTime()) ||
    !snapshot.buyer ||
    !snapshot.buyer.name?.trim() ||
    !snapshot.buyer.email?.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(snapshot.buyer.email.trim())
  ) {
    throw new Error("Company transaction report snapshot is invalid.");
  }

  if (snapshot.buyer.name.length > 500 || snapshot.buyer.email.length > 254) {
    throw new Error("Company transaction buyer information is too long.");
  }

  if (
    (snapshot.buyer.address?.length ?? 0) > 10_000 ||
    (snapshot.buyer.taxId?.length ?? 0) > 100 ||
    (snapshot.buyer.branchCode?.length ?? 0) > 100
  ) {
    throw new Error("Company transaction buyer information is too long.");
  }
}

function writeBuyerPageHeader(
  document: InstanceType<typeof PDFDocument>,
  orderNumber: string,
): number {
  drawMixedText(document, "VEQARI DONATE", PAGE_LEFT, 48, {
    width: PAGE_WIDTH,
    fontSize: 10,
    color: "#315D8A",
  });

  drawMixedText(document, "ข้อมูลผู้ซื้อ", PAGE_LEFT, 76, {
    width: PAGE_WIDTH,
    fontSize: 20,
    color: "#102743",
  });

  drawMixedText(document, `เลขที่คำสั่งซื้อ: ${orderNumber}`, PAGE_LEFT, 108, {
    width: PAGE_WIDTH,
    fontSize: 9,
    color: "#68778B",
  });

  document
    .moveTo(PAGE_LEFT, 135)
    .lineTo(PAGE_RIGHT, 135)
    .lineWidth(1)
    .strokeColor("#D9E1EA")
    .stroke();

  return 160;
}


export async function generateCompanyTransactionReportPdf(
  snapshot: CompanyTransactionSnapshot,
): Promise<Buffer> {
  validateSnapshot(snapshot);

  const document = new PDFDocument({
    size: "A4",
    margins: { top: 48, right: 48, bottom: 48, left: 48 },
    compress: true,
    info: {
      Title: "รายงานธุรกรรมภายในบริษัท",
      Author: "VEQARI Donate",
      Subject: "Company transaction report - internal use only",
    },
  });

  const chunks: Buffer[] = [];

  document.registerFont("Thai", thaiFont);
  document.registerFont("Latin", latinFont);
  document.on("data", (chunk: Buffer) => chunks.push(chunk));

  const completed = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });

  // หน้าแรก: คงตำแหน่งและรูปแบบเดิม พร้อมรองรับข้อความไทย/Latin ในบรรทัดเดียวกัน
  const write = (label: string, value: string, y: number) => {
    drawMixedText(document, label, PAGE_LEFT, y, {
      width: 150,
      fontSize: 10,
      color: "#68778B",
    });

    drawMixedText(document, value, 205, y, {
      width: 340,
      fontSize: 11,
      color: "#202B3C",
    });
  };

  drawMixedText(document, "VEQARI DONATE", PAGE_LEFT, 48, {
    width: PAGE_WIDTH,
    fontSize: 10,
    color: "#315D8A",
  });

  drawMixedText(document, "รายงานธุรกรรมภายในบริษัท", PAGE_LEFT, 76, {
    width: PAGE_WIDTH,
    fontSize: 20,
    color: "#102743",
  });

  drawMixedText(
    document,
    "เอกสารภายในเพื่อการตรวจสอบ ไม่ใช่ใบเสร็จรับเงินหรือใบกำกับภาษี",
    PAGE_LEFT,
    108,
    { width: PAGE_WIDTH, fontSize: 9, color: "#B45309" },
  );

  document
    .moveTo(PAGE_LEFT, 135)
    .lineTo(PAGE_RIGHT, 135)
    .lineWidth(1)
    .strokeColor("#D9E1EA")
    .stroke();

  write("เลขที่คำสั่งซื้อ", snapshot.orderNumber, 160);
  write("วันที่ชำระเงิน", formatDate(snapshot.paidAt), 190);

  write(
    "ประเภทสินค้า",
    snapshot.productType === "SUBSCRIPTION"
      ? "Subscription"
      : "Quota Pack",
    220,
  );

  write("แพ็กเกจ", snapshot.planName, 250);

  write(
    "จำนวนเงิน",
    formatMoney(snapshot.amount, snapshot.currency),
    280,
  );

  write("สถานะ", "PAID / VERIFIED", 310);
  write("Payment Provider", snapshot.provider, 350);
  write("Provider Transaction ID", snapshot.providerTransactionId, 380);
  write("Slip Reference", snapshot.slipReference, 410);

  document
    .moveTo(PAGE_LEFT, 455)
    .lineTo(PAGE_RIGHT, 455)
    .lineWidth(1)
    .strokeColor("#D9E1EA")
    .stroke();

  drawMixedText(
    document,
    "รายงานนี้สร้างจากข้อมูลธุรกรรมที่ระบบยืนยันการชำระเงินแล้ว และจัดทำเพื่อการตรวจสอบภายในบริษัทเท่านั้น",
    PAGE_LEFT,
    475,
    { width: PAGE_WIDTH, fontSize: 9, color: "#68778B" },
  );

  // หน้าที่สองและหน้าถัดไป: ข้อมูลผู้ซื้อ โดยคงรูปแบบเดิม
  document.addPage();
  let buyerY = writeBuyerPageHeader(document, snapshot.orderNumber);

  const writeBuyerField = (label: string, rawValue: string | null): void => {
    const safeValue = rawValue?.trim() || "ไม่พบข้อมูล";
    const lineHeight = BUYER_FONT_SIZE * 1.45 + BUYER_LINE_GAP;
    const lines = wrapMixedText(document, safeValue, BUYER_VALUE_WIDTH, BUYER_FONT_SIZE);
    let labelPending = true;

    for (const line of lines) {
      if (buyerY + lineHeight + 8 > CONTENT_BOTTOM) {
        document.addPage();
        buyerY = writeBuyerPageHeader(document, snapshot.orderNumber);
      }

      if (labelPending) {
        drawMixedText(document, label, PAGE_LEFT, buyerY, {
          width: 150,
          fontSize: 10,
          color: "#68778B",
          lineHeight,
        });
        labelPending = false;
      }

      let cursorX = BUYER_VALUE_X;
      for (const run of line) {
        document
          .font(run.font)
          .fontSize(BUYER_FONT_SIZE)
          .fillColor("#202B3C")
          .text(run.text, cursorX, buyerY, { lineBreak: false });
        cursorX += document.widthOfString(run.text);
      }

      buyerY += lineHeight;
    }

    buyerY += 8;
  };

  const buyer = snapshot.buyer;
  const buyerType =
    buyer.type === "COMPANY"
      ? "นิติบุคคล"
      : buyer.type === "INDIVIDUAL"
        ? "บุคคลธรรมดา"
        : "ไม่พบข้อมูล";

  writeBuyerField("ประเภทผู้ซื้อ", buyerType);
  writeBuyerField("ชื่อผู้ซื้อ", buyer.name);
  writeBuyerField("อีเมล", buyer.email);
  writeBuyerField("ที่อยู่", buyer.address);
  writeBuyerField("เลขประจำตัวผู้เสียภาษี", buyer.taxId);
  writeBuyerField("รหัสสาขา", buyer.branchCode);

  if (buyerY + 55 > CONTENT_BOTTOM) {
    document.addPage();
    buyerY = writeBuyerPageHeader(document, snapshot.orderNumber);
  }

  buyerY += 12;

  document
    .moveTo(PAGE_LEFT, buyerY)
    .lineTo(PAGE_RIGHT, buyerY)
    .lineWidth(1)
    .strokeColor("#D9E1EA")
    .stroke();

  buyerY += 20;

  drawMixedText(
    document,
    "ข้อมูลผู้ซื้ออ้างอิงจากข้อมูลที่บันทึกไว้กับคำสั่งซื้อในระบบ VEQARI Donate",
    PAGE_LEFT,
    buyerY,
    { width: PAGE_WIDTH, fontSize: 9, color: "#68778B" },
  );

  document.end();

  return completed;
}
