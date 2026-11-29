"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { usePopup } from "@/components/popup-provider";
import { RECEIPT_PREVIEW_SAMPLE_DATA } from "@/lib/billing-document-preview";
import "./receipt-template-designer.css";

type ElementType = "text" | "image" | "line" | "rect" | "field";
type ReceiptField =
  | "issuer.legalName"
  | "issuer.taxId"
  | "issuer.branchCode"
  | "issuer.address"
  | "issuer.phone"
  | "issuer.email"
  | "buyer.type"
  | "buyer.name"
  | "buyer.taxId"
  | "buyer.branchCode"
  | "buyer.address"
  | "buyer.email"
  | "document.number"
  | "document.issuedAt"
  | "document.status"
  | "order.planName"
  | "order.amount"
  | "order.currency"
  | "order.reference"
  | "payment.reference"
  | "item.quantity"
  | "item.unitAmount"
  | "item.totalAmount"
  | "item.totalAmountInWords";

type ReceiptElement = {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  locked: boolean;
  text?: string;
  field?: ReceiptField;
  assetKey?: "logo" | "signature";
  fontSize?: number;
  fontFamily?: "NotoSansThai" | "Helvetica";
  color?: string;
  fillColor?: string | null;
  borderColor?: string | null;
  align?: "left" | "center" | "right";
  strokeWidth?: number;
};

type ReceiptLayout = {
  schemaVersion: 1;
  page: {
    width: 595.28;
    height: 841.89;
    unit: "pt";
  };
  elements: ReceiptElement[];
};

type Version = {
  id: string;
  version: number;
  changeReason: string | null;
  createdByUserId: string;
  createdAt: string;
};

type ApiResult<T> = {
  success: boolean;
  data?: T;
  error?: string;
};

type TemplateData = {
  template: {
    id: string;
    key: string;
    name: string;
    activeVersionId: string | null;
  };
  activeVersion: {
    id: string;
    version: number;
    layout: ReceiptLayout;
    changeReason: string | null;
  } | null;
  versions: Version[];
} | null;

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;

const FIELDS: { value: ReceiptField; label: string }[] = [
  { value: "document.number", label: "เลขที่ใบเสร็จ" },
  { value: "document.issuedAt", label: "วันที่ออกเอกสาร" },
  { value: "document.status", label: "สถานะเอกสาร" },
  { value: "issuer.legalName", label: "ชื่อบริษัทผู้ออก" },
  { value: "issuer.taxId", label: "เลขประจำตัวผู้เสียภาษีผู้ออก" },
  { value: "issuer.branchCode", label: "รหัสสาขาผู้ออก" },
  { value: "issuer.address", label: "ที่อยู่ผู้ออก" },
  { value: "issuer.phone", label: "โทรศัพท์ผู้ออก" },
  { value: "issuer.email", label: "อีเมลผู้ออก" },
  { value: "buyer.type", label: "ประเภทผู้ซื้อ" },
  { value: "buyer.name", label: "ชื่อผู้ซื้อ" },
  { value: "buyer.taxId", label: "เลขประจำตัวผู้เสียภาษีผู้ซื้อ" },
  { value: "buyer.branchCode", label: "รหัสสาขาผู้ซื้อ" },
  { value: "buyer.address", label: "ที่อยู่ผู้ซื้อ" },
  { value: "buyer.email", label: "อีเมลผู้ซื้อ" },
  { value: "order.planName", label: "รายการสินค้า/แพ็กเกจ" },
  { value: "order.amount", label: "ยอดชำระ" },
  { value: "order.currency", label: "สกุลเงิน" },
  { value: "order.reference", label: "เลขอ้างอิงคำสั่งซื้อ" },
  { value: "payment.reference", label: "เลขอ้างอิงการชำระเงิน" },
  { value: "item.quantity", label: "จำนวนสินค้า/บริการ" },
  { value: "item.unitAmount", label: "ราคาต่อหน่วย" },
  { value: "item.totalAmount", label: "ยอดรวมรายการ" },
  { value: "item.totalAmountInWords", label: "ยอดรวมตัวอักษร (ภาษาไทย)" },
];

const DEFAULT_LAYOUT: ReceiptLayout = {
  schemaVersion: 1,
  page: {
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    unit: "pt",
  },
  elements: [
    {
      id: "receipt-title",
      type: "text",
      x: 190,
      y: 42,
      width: 230,
      height: 34,
      visible: true,
      locked: false,
      text: "ใบเสร็จรับเงิน",
      fontSize: 22,
      fontFamily: "NotoSansThai",
      color: "#17213B",
      align: "center",
    },
    {
      id: "receipt-number-label",
      type: "text",
      x: 390,
      y: 100,
      width: 160,
      height: 20,
      visible: true,
      locked: false,
      text: "เลขที่เอกสาร",
      fontSize: 10,
      color: "#65718C",
      align: "right",
    },
    {
      id: "receipt-number",
      type: "field",
      x: 390,
      y: 120,
      width: 160,
      height: 22,
      visible: true,
      locked: false,
      field: "document.number",
      fontSize: 11,
      color: "#17213B",
      align: "right",
    },
    {
      id: "issuer-name",
      type: "field",
      x: 42,
      y: 145,
      width: 300,
      height: 26,
      visible: true,
      locked: false,
      field: "issuer.legalName",
      fontSize: 15,
      color: "#17213B",
    },
    {
      id: "issuer-address",
      type: "field",
      x: 42,
      y: 175,
      width: 360,
      height: 42,
      visible: true,
      locked: false,
      field: "issuer.address",
      fontSize: 9,
      color: "#65718C",
    },
    {
      id: "separator-top",
      type: "line",
      x: 42,
      y: 245,
      width: 511,
      height: 1,
      visible: true,
      locked: false,
      color: "#B9C4D8",
      strokeWidth: 1,
    },
    {
      id: "buyer-label",
      type: "text",
      x: 42,
      y: 270,
      width: 160,
      height: 20,
      visible: true,
      locked: false,
      text: "ได้รับเงินจาก",
      fontSize: 11,
      color: "#65718C",
    },
    {
      id: "buyer-name",
      type: "field",
      x: 42,
      y: 295,
      width: 300,
      height: 24,
      visible: true,
      locked: false,
      field: "buyer.name",
      fontSize: 13,
      color: "#17213B",
    },
    {
      id: "buyer-address",
      type: "field",
      x: 42,
      y: 325,
      width: 420,
      height: 40,
      visible: true,
      locked: false,
      field: "buyer.address",
      fontSize: 9,
      color: "#65718C",
    },
    {
      id: "item-label",
      type: "text",
      x: 42,
      y: 405,
      width: 250,
      height: 22,
      visible: true,
      locked: false,
      text: "รายการ",
      fontSize: 10,
      color: "#65718C",
    },
    {
      id: "item-name",
      type: "field",
      x: 42,
      y: 430,
      width: 330,
      height: 28,
      visible: true,
      locked: false,
      field: "order.planName",
      fontSize: 12,
      color: "#17213B",
    },
    {
      id: "amount",
      type: "field",
      x: 390,
      y: 430,
      width: 160,
      height: 28,
      visible: true,
      locked: false,
      field: "order.amount",
      fontSize: 14,
      color: "#17213B",
      align: "right",
    },
    {
      id: "separator-bottom",
      type: "line",
      x: 42,
      y: 480,
      width: 511,
      height: 1,
      visible: true,
      locked: false,
      color: "#B9C4D8",
      strokeWidth: 1,
    },
    {
      id: "footer-system",
      type: "text",
      x: 42,
      y: 760,
      width: 511,
      height: 18,
      visible: true,
      locked: false,
      text: "เอกสารฉบับนี้ออกโดยระบบ VEQARI DONATE",
      fontSize: 8,
      color: "#65718C",
      align: "center",
    },
    {
      id: "footer-company",
      type: "text",
      x: 42,
      y: 778,
      width: 511,
      height: 18,
      visible: true,
      locked: false,
      text: "จัดทำเอกสารโดย บริษัท ลูมินา เทคโนโลยีส์ จำกัด",
      fontSize: 8,
      color: "#65718C",
      align: "center",
    },
    {
      id: "footer-company-en",
      type: "text",
      x: 42,
      y: 796,
      width: 511,
      height: 18,
      visible: true,
      locked: false,
      text: "LUMINA TECHNOLOGIES CO., LTD.",
      fontSize: 8,
      fontFamily: "Helvetica",
      color: "#65718C",
      align: "center",
    },
  ],
};
const PROPOSED_LAYOUT: ReceiptLayout = {
  schemaVersion: 1,
  page: { width: PAGE_WIDTH, height: PAGE_HEIGHT, unit: "pt" },
  elements: [
    { id: "draft-header-panel", type: "rect", x: 28, y: 24, width: 539, height: 112, visible: true, locked: false, fillColor: "#F3F6FC", borderColor: "#D9E2F2", strokeWidth: 1 },
    { id: "draft-logo", type: "image", x: 44, y: 42, width: 62, height: 62, visible: true, locked: false, assetKey: "logo" },
    { id: "draft-company-name", type: "field", x: 118, y: 39, width: 285, height: 23, visible: true, locked: false, field: "issuer.legalName", fontSize: 15, fontFamily: "NotoSansThai", color: "#17213B" },
    { id: "draft-brand", type: "text", x: 118, y: 64, width: 250, height: 17, visible: true, locked: false, text: "VEQARI DONATE", fontSize: 10, fontFamily: "Helvetica", color: "#52658A" },
    { id: "draft-tax-id", type: "text", x: 118, y: 84, width: 285, height: 17, visible: true, locked: false, text: "เอกสารรับเงินจากระบบ VEQARI DONATE", fontSize: 8, color: "#65718C" },
    { id: "draft-title-th", type: "text", x: 400, y: 42, width: 150, height: 26, visible: true, locked: false, text: "ใบเสร็จรับเงิน", fontSize: 17, color: "#17213B", align: "right" },
    { id: "draft-title-en", type: "text", x: 400, y: 70, width: 150, height: 17, visible: true, locked: false, text: "RECEIPT", fontSize: 10, fontFamily: "Helvetica", color: "#65718C", align: "right" },
    { id: "draft-paid-panel", type: "rect", x: 450, y: 98, width: 100, height: 23, visible: true, locked: false, fillColor: "#E5F6EC", borderColor: "#B6E3C7", strokeWidth: 0.7 },
    { id: "draft-paid-status", type: "field", x: 453, y: 101, width: 94, height: 17, visible: true, locked: false, field: "document.status", fontSize: 8, color: "#167344", align: "center" },
    { id: "draft-doc-label", type: "text", x: 34, y: 153, width: 112, height: 17, visible: true, locked: false, text: "เลขที่เอกสาร", fontSize: 8, color: "#65718C" },
    { id: "draft-doc-number", type: "field", x: 34, y: 171, width: 245, height: 20, visible: true, locked: false, field: "document.number", fontSize: 11, color: "#17213B" },
    { id: "draft-date-label", type: "text", x: 330, y: 153, width: 100, height: 17, visible: true, locked: false, text: "วันที่ออกเอกสาร", fontSize: 8, color: "#65718C" },
    { id: "draft-date", type: "field", x: 330, y: 171, width: 230, height: 20, visible: true, locked: false, field: "document.issuedAt", fontSize: 10, color: "#17213B", align: "right" },
    { id: "draft-doc-divider", type: "line", x: 34, y: 202, width: 527, height: 1, visible: true, locked: false, color: "#D9E2F2", strokeWidth: 1 },
    { id: "draft-issuer-panel", type: "rect", x: 34, y: 220, width: 255, height: 151, visible: true, locked: false, fillColor: "#F8FAFE", borderColor: "#D9E2F2", strokeWidth: 0.8 },
    { id: "draft-buyer-panel", type: "rect", x: 306, y: 220, width: 255, height: 151, visible: true, locked: false, fillColor: "#F8FAFE", borderColor: "#D9E2F2", strokeWidth: 0.8 },
    { id: "draft-issuer-heading", type: "text", x: 47, y: 232, width: 225, height: 18, visible: true, locked: false, text: "ผู้ออกเอกสาร", fontSize: 10, color: "#31558B" },
    { id: "draft-issuer-name", type: "field", x: 47, y: 256, width: 225, height: 29, visible: true, locked: false, field: "issuer.legalName", fontSize: 10, color: "#17213B" },
    { id: "draft-issuer-tax", type: "field", x: 47, y: 288, width: 225, height: 17, visible: true, locked: false, field: "issuer.taxId", fontSize: 8, color: "#52617A" },
    { id: "draft-issuer-branch", type: "field", x: 47, y: 306, width: 225, height: 17, visible: true, locked: false, field: "issuer.branchCode", fontSize: 8, color: "#52617A" },
    { id: "draft-issuer-address", type: "field", x: 47, y: 325, width: 225, height: 28, visible: true, locked: false, field: "issuer.address", fontSize: 7, color: "#65718C" },
    { id: "draft-issuer-contact", type: "field", x: 47, y: 352, width: 225, height: 14, visible: true, locked: false, field: "issuer.phone", fontSize: 6, color: "#65718C" },
    { id: "draft-buyer-heading", type: "text", x: 319, y: 232, width: 225, height: 18, visible: true, locked: false, text: "ผู้ซื้อ / ผู้ชำระเงิน", fontSize: 10, color: "#31558B" },
    { id: "draft-buyer-name", type: "field", x: 319, y: 256, width: 225, height: 24, visible: true, locked: false, field: "buyer.name", fontSize: 10, color: "#17213B" },
    { id: "draft-buyer-type", type: "field", x: 319, y: 282, width: 225, height: 17, visible: true, locked: false, field: "buyer.type", fontSize: 8, color: "#52617A" },
    { id: "draft-buyer-tax", type: "field", x: 319, y: 301, width: 225, height: 17, visible: true, locked: false, field: "buyer.taxId", fontSize: 8, color: "#52617A" },
    { id: "draft-buyer-branch", type: "field", x: 319, y: 319, width: 225, height: 17, visible: true, locked: false, field: "buyer.branchCode", fontSize: 8, color: "#52617A" },
    { id: "draft-buyer-address", type: "field", x: 319, y: 338, width: 225, height: 25, visible: true, locked: false, field: "buyer.address", fontSize: 7, color: "#65718C" },
    { id: "draft-buyer-email", type: "field", x: 319, y: 358, width: 225, height: 10, visible: true, locked: false, field: "buyer.email", fontSize: 6, color: "#65718C" },
    { id: "draft-table-heading", type: "text", x: 34, y: 397, width: 527, height: 20, visible: true, locked: false, text: "รายละเอียดรายการ", fontSize: 11, color: "#17213B" },
    { id: "draft-table-header-bg", type: "rect", x: 34, y: 424, width: 527, height: 31, visible: true, locked: false, fillColor: "#EAF0FA", borderColor: "#D4DEEF", strokeWidth: 0.7 },
    { id: "draft-col-item", type: "text", x: 46, y: 432, width: 225, height: 16, visible: true, locked: false, text: "รายการ", fontSize: 8, color: "#31558B" },
    { id: "draft-col-qty", type: "text", x: 320, y: 432, width: 55, height: 16, visible: true, locked: false, text: "จำนวน", fontSize: 8, color: "#31558B", align: "right" },
    { id: "draft-col-unit", type: "text", x: 385, y: 432, width: 78, height: 16, visible: true, locked: false, text: "ราคาต่อหน่วย", fontSize: 8, color: "#31558B", align: "right" },
    { id: "draft-col-total", type: "text", x: 468, y: 432, width: 80, height: 16, visible: true, locked: false, text: "จำนวนเงิน", fontSize: 8, color: "#31558B", align: "right" },
    { id: "draft-item-name", type: "field", x: 46, y: 467, width: 255, height: 29, visible: true, locked: false, field: "order.planName", fontSize: 9, color: "#17213B" },
    { id: "draft-item-qty", type: "field", x: 320, y: 467, width: 55, height: 20, visible: true, locked: false, field: "item.quantity", fontSize: 9, color: "#17213B", align: "right" },
    { id: "draft-item-unit", type: "field", x: 385, y: 467, width: 78, height: 20, visible: true, locked: false, field: "item.unitAmount", fontSize: 9, color: "#17213B", align: "right" },
    { id: "draft-item-total", type: "field", x: 468, y: 467, width: 80, height: 20, visible: true, locked: false, field: "item.totalAmount", fontSize: 9, color: "#17213B", align: "right" },
    { id: "draft-table-divider", type: "line", x: 34, y: 506, width: 527, height: 1, visible: true, locked: false, color: "#D9E2F2", strokeWidth: 1 },
    { id: "draft-total-panel", type: "rect", x: 330, y: 525, width: 231, height: 72, visible: true, locked: false, fillColor: "#F3F6FC", borderColor: "#C9D6EA", strokeWidth: 0.8 },
    { id: "draft-total-label", type: "text", x: 344, y: 539, width: 100, height: 19, visible: true, locked: false, text: "ยอดรวมทั้งสิ้น", fontSize: 9, color: "#52617A" },
    { id: "draft-total-value", type: "field", x: 445, y: 536, width: 101, height: 24, visible: true, locked: false, field: "order.amount", fontSize: 14, color: "#17213B", align: "right" },
    { id: "draft-currency", type: "field", x: 344, y: 566, width: 202, height: 16, visible: true, locked: false, field: "order.currency", fontSize: 8, color: "#65718C", align: "right" },
    { id: "draft-payment-heading", type: "text", x: 34, y: 535, width: 260, height: 18, visible: true, locked: false, text: "ข้อมูลการชำระเงิน", fontSize: 10, color: "#31558B" },
    { id: "draft-order-ref-label", type: "text", x: 34, y: 562, width: 105, height: 15, visible: true, locked: false, text: "เลขที่คำสั่งซื้อ", fontSize: 7, color: "#65718C" },
    { id: "draft-order-ref", type: "field", x: 140, y: 560, width: 175, height: 18, visible: true, locked: false, field: "order.reference", fontSize: 7, color: "#17213B" },
    { id: "draft-payment-ref-label", type: "text", x: 34, y: 583, width: 105, height: 15, visible: true, locked: false, text: "เลขอ้างอิงชำระเงิน", fontSize: 7, color: "#65718C" },
    { id: "draft-payment-ref", type: "field", x: 140, y: 581, width: 175, height: 18, visible: true, locked: false, field: "payment.reference", fontSize: 7, color: "#17213B" },
    { id: "draft-sign-divider", type: "line", x: 34, y: 650, width: 527, height: 1, visible: true, locked: false, color: "#D9E2F2", strokeWidth: 1 },
    { id: "draft-buyer-sign-line", type: "line", x: 65, y: 713, width: 165, height: 1, visible: true, locked: false, color: "#8796B0", strokeWidth: 0.8 },
    { id: "draft-buyer-sign-title", type: "text", x: 65, y: 720, width: 165, height: 17, visible: true, locked: false, text: "ลายมือชื่อผู้ซื้อ / ผู้รับบริการ", fontSize: 8, color: "#52617A", align: "center" },
    { id: "draft-signature", type: "image", x: 392, y: 662, width: 110, height: 45, visible: true, locked: false, assetKey: "signature" },
    { id: "draft-sign-line", type: "line", x: 365, y: 713, width: 165, height: 1, visible: true, locked: false, color: "#8796B0", strokeWidth: 0.8 },
    { id: "draft-sign-title", type: "text", x: 365, y: 720, width: 165, height: 17, visible: true, locked: false, text: "ผู้มีอำนาจลงนาม", fontSize: 8, color: "#52617A", align: "center" },
    { id: "draft-sign-company", type: "field", x: 365, y: 739, width: 165, height: 17, visible: true, locked: false, field: "issuer.legalName", fontSize: 7, color: "#65718C", align: "center" },
    { id: "draft-footer-rule", type: "line", x: 34, y: 785, width: 527, height: 1, visible: true, locked: false, color: "#D9E2F2", strokeWidth: 0.8 },
    { id: "draft-footer-system", type: "text", x: 34, y: 795, width: 527, height: 14, visible: true, locked: false, text: "เอกสารฉบับนี้ออกโดยระบบ VEQARI DONATE", fontSize: 7, color: "#65718C", align: "center" },
    { id: "draft-footer-company", type: "text", x: 34, y: 811, width: 527, height: 14, visible: true, locked: false, text: "บริษัท ลูมินา เทคโนโลยีส์ จำกัด | LUMINA TECHNOLOGIES CO., LTD.", fontSize: 7, color: "#65718C", align: "center" },
  ],
};
const FIELD_SAMPLE: Record<ReceiptField, string> = {
  "issuer.legalName": "บริษัท ตัวอย่าง จำกัด",
  "issuer.taxId": "0105559999999",
  "issuer.branchCode": "00000",
  "issuer.address":
    "99 ถนนสุขุมวิท แขวงคลองตัน เขตวัฒนา กรุงเทพมหานคร 10110",
  "issuer.phone": "02-000-0000",
  "issuer.email": "billing@example.com",
  "buyer.type": "บุคคลธรรมดา",
  "buyer.name": "คุณสมชาย ใจดี",
  "buyer.taxId": "",
  "buyer.branchCode": "",
  "buyer.address": "99/1 ถนนสุขุมวิท กรุงเทพมหานคร",
  "buyer.email": "customer@example.com",
  "document.number": "PREVIEW-ONLY-0001",
  "document.issuedAt": "11 พฤศจิกายน 2569",
  "document.status": "ชำระเงินแล้ว",
  "order.planName": "แพ็กเกจ CREATOR PLUS",
  "order.amount": "1,290.00",
  "order.currency": "บาท",
  "order.reference": "ORD-PREVIEW-0001",
  "payment.reference": "PAY-PREVIEW-0001",
  "item.quantity": "1",
  "item.unitAmount": "1,290.00",
  "item.totalAmount": "1,290.00",
  "item.totalAmountInWords": "หนึ่งพันสองร้อยเก้าสิบบาทถ้วน",
};
function makeId() {
  return `el-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
function cloneLayout(layout: ReceiptLayout): ReceiptLayout {
  return JSON.parse(JSON.stringify(layout)) as ReceiptLayout;
}
export default function ReceiptTemplateDesigner({
  canManage,
}: {
  canManage: boolean;
}) {
  const popup = usePopup();
  const [layout, setLayout] = useState<ReceiptLayout>(() =>
    cloneLayout(DEFAULT_LAYOUT),
  );
  const [draftMode, setDraftMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [templateExists, setTemplateExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("ปรับรูปแบบใบเสร็จ");
  const [showGrid, setShowGrid] = useState(true);
  const [history, setHistory] = useState<ReceiptLayout[]>([]);
  const [future, setFuture] = useState<ReceiptLayout[]>([]);
  const [previewResult, setPreviewResult] = useState<{
    layout: ReceiptLayout;
    url: string | null;
    error: string | null;
  } | null>(null);
  const [companyAssets, setCompanyAssets] = useState<{ logoUrl: string | null; signatureImageUrl: string | null }>({ logoUrl: null, signatureImageUrl: null });
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    elementX: number;
    elementY: number;
    scale: number;
    originalLayout: ReceiptLayout;
  } | null>(null);
  const selected = useMemo(
    () =>
      layout.elements.find((item) => item.id === selectedId) ?? null,
    [layout.elements, selectedId],
  );
  const currentPreview =
    previewResult?.layout === layout ? previewResult : null;
  const previewUrl = currentPreview?.url ?? null;
  const previewLoading = currentPreview === null;
  const previewError = currentPreview?.error ?? "";
  useEffect(() => {
    const controller = new AbortController();
    const loadCompanyAssets = async () => {
      try {
        const response = await fetch("/api/admin/billing/company", { cache: "no-store", signal: controller.signal });
        const result = await response.json() as ApiResult<{ logoUrl: string | null; signatureImageUrl: string | null } | null>;
        if (response.ok && result.success) setCompanyAssets({ logoUrl: result.data?.logoUrl ?? null, signatureImageUrl: result.data?.signatureImageUrl ?? null });
      } catch {
        if (!controller.signal.aborted) setCompanyAssets({ logoUrl: null, signatureImageUrl: null });
      }
    };
    const handleCompanyAssetsUpdated = () => void loadCompanyAssets();
    void loadCompanyAssets();
    window.addEventListener("veqari-company-assets-updated", handleCompanyAssetsUpdated);
    return () => {
      controller.abort();
      window.removeEventListener("veqari-company-assets-updated", handleCompanyAssetsUpdated);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    const timeout = setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(
            "/api/admin/billing/receipt-template/preview",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                layout,
                sampleData: RECEIPT_PREVIEW_SAMPLE_DATA,
              }),
              cache: "no-store",
              signal: controller.signal,
            },
          );
          if (!response.ok) {
            const result: unknown = await response.json().catch(() => null);
            const message =
              result &&
              typeof result === "object" &&
              "error" in result &&
              typeof result.error === "string"
                ? result.error
                : "ไม่สามารถสร้างตัวอย่าง PDF ได้";
            throw new Error(message);
          }
          if (!response.headers.get("content-type")?.includes("application/pdf")) {
            throw new Error("รูปแบบ PDF Preview จากเซิร์ฟเวอร์ไม่ถูกต้อง");
          }
          const pdf = await response.blob();
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(pdf);
          setPreviewResult({ layout, url: objectUrl, error: null });
        } catch (previewRequestError) {
          if (!controller.signal.aborted) {
            setPreviewResult({
              layout,
              url: null,
              error:
                previewRequestError instanceof Error
                  ? previewRequestError.message
                  : "ไม่สามารถสร้างตัวอย่าง PDF ได้",
            });
          }
        }
      })();
    }, 500);
    return () => {
      clearTimeout(timeout);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [layout, companyAssets]);
  const updateLayout = useCallback(
    (updater: (current: ReceiptLayout) => ReceiptLayout) => {
      const next = updater(layout);
      if (next !== layout) {
        setHistory((items) => [
          ...items.slice(-39),
          cloneLayout(layout),
        ]);
        setFuture([]);
        setLayout(next);
        setDraftMode(true);
      }
    },
    [layout],
  );
  const loadTemplateData = useCallback(async () => {
    const [templateResponse, versionsResponse] = await Promise.all([
      fetch("/api/admin/billing/receipt-template", {
        cache: "no-store",
      }),
      fetch("/api/admin/billing/receipt-template/versions", {
        cache: "no-store",
      }),
    ]);
    const templateResult =
      (await templateResponse.json()) as ApiResult<TemplateData>;
    const versionsResult =
      (await versionsResponse.json()) as ApiResult<Version[]>;
    if (!templateResponse.ok || !templateResult.success) {
      throw new Error(
        templateResult.error || "โหลด Template ไม่สำเร็จ",
      );
    }
    if (!versionsResponse.ok || !versionsResult.success) {
      throw new Error(
        versionsResult.error || "โหลดประวัติเวอร์ชันไม่สำเร็จ",
      );
    }
    return {
      data: templateResult.data,
      versions: versionsResult.data ?? [],
    };
  }, []);
  const applyTemplateData = useCallback(
    (data: TemplateData | undefined, versions: Version[]) => {
      setTemplateExists(Boolean(data?.template));
      setActiveVersionId(
        data?.template?.activeVersionId ?? null,
      );
      setLayout(
        data?.activeVersion?.layout
          ? cloneLayout(data.activeVersion.layout)
          : cloneLayout(DEFAULT_LAYOUT),
      );
      setDraftMode(false);
      setVersions(versions);
      setHistory([]);
      setFuture([]);
      setSelectedId(null);
    },
    [],
  );
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await loadTemplateData();
      applyTemplateData(result.data, result.versions);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "โหลดข้อมูลไม่สำเร็จ",
      );
    } finally {
      setLoading(false);
    }
  }, [loadTemplateData, applyTemplateData]);
  useEffect(() => {
    let cancelled = false;
    void loadTemplateData()
      .then((result) => {
        if (!cancelled) {
          applyTemplateData(result.data, result.versions);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "โหลดข้อมูลไม่สำเร็จ",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadTemplateData, applyTemplateData]);
  const loadProposedLayout = () => {
    setHistory((items) => [...items.slice(-39), cloneLayout(layout)]);
    setFuture([]);
    setLayout(cloneLayout(PROPOSED_LAYOUT));
    setSelectedId(null);
    setDraftMode(true);
    setNotice("โหลด Layout ฉบับร่างแล้ว — เป็นการ Preview เท่านั้น ยังไม่บันทึกและไม่เปลี่ยน Active Version");
    setError("");
  };
  const addElement = (
    type: ElementType,
    field?: ReceiptField,
    assetKey?: "logo" | "signature",
  ) => {
    const id = makeId();
    const item: ReceiptElement = {
      id,
      type,
      x: 70,
      y: 520,
      width:
        type === "line"
          ? 450
          : type === "image"
            ? 110
            : 220,
      height:
        type === "line"
          ? 1
          : type === "image"
            ? 60
            : 28,
      visible: true,
      locked: false,
      color: "#17213B",
      fontSize: 11,
      fontFamily: "NotoSansThai",
      align: "left",
      ...(type === "text" ? { text: "ข้อความใหม่" } : {}),
      ...(type === "field" && field ? { field } : {}),
      ...(type === "image" && assetKey ? { assetKey } : {}),
    };
    updateLayout((current) => ({
      ...current,
      elements: [...current.elements, item],
    }));
    setSelectedId(id);
  };
  const updateSelected = (patch: Partial<ReceiptElement>) => {
    if (!selectedId) return;
    updateLayout((current) => ({
      ...current,
      elements: current.elements.map((item) =>
        item.id === selectedId
          ? { ...item, ...patch }
          : item,
      ),
    }));
  };
  const handlePointerDown = (
    event: PointerEvent<HTMLDivElement>,
    item: ReceiptElement,
  ) => {
    if (item.locked || !canManage || !canvasRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(item.id);
    const bounds = canvasRef.current.getBoundingClientRect();
    const scale = bounds.width / PAGE_WIDTH;
    dragRef.current = {
      id: item.id,
      startX: event.clientX,
      startY: event.clientY,
      elementX: item.x,
      elementY: item.y,
      scale,
      originalLayout: cloneLayout(layout),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (
    event: PointerEvent<HTMLDivElement>,
  ) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.startX) / drag.scale;
    const dy = (event.clientY - drag.startY) / drag.scale;
    const nextX = clamp(
      Math.round((drag.elementX + dx) / 4) * 4,
      0,
      PAGE_WIDTH - 8,
    );
    const nextY = clamp(
      Math.round((drag.elementY + dy) / 4) * 4,
      0,
      PAGE_HEIGHT - 8,
    );
    setLayout((current) => ({
      ...current,
      elements: current.elements.map((item) =>
        item.id === drag.id
          ? { ...item, x: nextX, y: nextY }
          : item,
      ),
    }));
  };
  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setHistory((items) => [
        ...items.slice(-39),
        drag.originalLayout,
        ]);
        setFuture([]);
    };
  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setFuture((items) => [
      ...items,
      cloneLayout(layout),
    ]);
    setLayout(previous);
    setHistory((items) => items.slice(0, -1));
  };
  const redo = () => {
    const next = future[future.length - 1];
    if (!next) return;
    setHistory((items) => [
      ...items,
      cloneLayout(layout),
    ]);
    setLayout(next);
    setFuture((items) => items.slice(0, -1));
  };
  const save = async () => {
    if (!canManage) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        "/api/admin/billing/receipt-template",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            layout,
            expectedActiveVersionId: activeVersionId,
            reason:
              reason.trim() || "บันทึกการแก้ไข Template",
          }),
        },
      );
      const result =
        (await response.json()) as ApiResult<{
          template: {
            activeVersionId: string;
          };
          version: {
            id: string;
            version: number;
          };
        }>;
      if (!response.ok || !result.success || !result.data) {
        throw new Error(
          result.error || "บันทึก Template ไม่สำเร็จ",
        );
      }
      const successMessage = `บันทึกเป็นเวอร์ชันใหม่เรียบร้อยแล้ว${
        result.data.version?.version
          ? ` (Version ${result.data.version.version})`
          : ""
      }`;
      setNotice(successMessage);
      popup.success(successMessage, {
        title: "บันทึกเวอร์ชันใหม่สำเร็จ",
      });
      await refresh();
    } catch (saveError) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "บันทึกไม่สำเร็จ";
      setError(message);
      popup.error(message, {
        title: "บันทึกเวอร์ชันใหม่ไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  };
  const rollback = async (versionId: string) => {
    if (!canManage || !activeVersionId) return;

    const confirmed = window.confirm(
      "ยืนยันสร้างเวอร์ชันใหม่จาก Layout ที่เลือกหรือไม่? ประวัติเดิมจะไม่ถูกเขียนทับ",
    );
    if (!confirmed) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        "/api/admin/billing/receipt-template/rollback",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            versionId,
            expectedActiveVersionId: activeVersionId,
            reason: "Rollback จาก Receipt Designer",
          }),
        },
      );
      const result =
        (await response.json()) as ApiResult<unknown>;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Rollback ไม่สำเร็จ",
        );
      }
      const successMessage = "สร้างเวอร์ชันใหม่จาก Layout ที่เลือกแล้ว";
      setNotice(successMessage);
      popup.success(successMessage, {
        title: "สร้างเวอร์ชันใหม่สำเร็จ",
      });
      await refresh();
    } catch (rollbackError) {
      const message =
        rollbackError instanceof Error
          ? rollbackError.message
          : "Rollback ไม่สำเร็จ";
      setError(message);
      popup.error(message, {
        title: "สร้างเวอร์ชันใหม่ไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  };
  const deleteSelected = () => {
    if (!selectedId) return;

    updateLayout((current) => ({
      ...current,
      elements: current.elements.filter(
        (item) => item.id !== selectedId,
      ),
    }));
    setSelectedId(null);
  };
  const sampleValue = (item: ReceiptElement) => {
    if (item.type === "field" && item.field) {
      return FIELD_SAMPLE[item.field];
    }
    return item.text ?? "";
  };
  return (
    <section className="vq-receipt-designer">
      <header className="vq-receipt-designer-header">
        <div>
          <p>VEQARI DONATE / DOCUMENT DESIGNER</p>
          <h2>ออกแบบใบเสร็จรับเงิน</h2>
          <span>
            ปรับตำแหน่งและรูปแบบเอกสาร A4
            พร้อมจัดเก็บประวัติเวอร์ชัน
          </span>
        </div>

        <div className="vq-receipt-designer-version">
          {activeVersionId
            ? `กำลังใช้งาน Version ${
                versions.find(
                  (item) => item.id === activeVersionId,
                )?.version ?? "—"
              }`
            : "ยังไม่มี Template ที่บันทึก"}
        </div>
        <div className="vq-receipt-designer-draft-actions">
          {draftMode ? <span className="vq-receipt-designer-version">ฉบับร่าง — ยังไม่บันทึก</span> : null}
          <button type="button" className="is-secondary" onClick={loadProposedLayout} disabled={loading || saving}>
            โหลด Layout ฉบับร่าง (ยังไม่บันทึก)
          </button>
        </div>
      </header>

      {error ? (
        <div className="vq-receipt-designer-alert is-error">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="vq-receipt-designer-alert is-success">
          {notice}
        </div>
      ) : null}

      <div className="vq-receipt-designer-workspace">
        <aside className="vq-receipt-tools">
          <h3>องค์ประกอบ</h3>
          <p>เพิ่มองค์ประกอบลงในเอกสาร</p>

          <button
            type="button"
            disabled={!canManage}
            onClick={() => addElement("text")}
          >
            เพิ่มข้อความ
          </button>

          <label className="vq-receipt-field-picker">
            <span>เพิ่มข้อมูลจากระบบ</span>
            <select
              disabled={!canManage}
              defaultValue=""
              onChange={(event) => {
                if (event.target.value) {
                  addElement(
                    "field",
                    event.target.value as ReceiptField,
                  );
                }

                event.currentTarget.value = "";
              }}
            >
              <option value="">เลือกข้อมูล</option>
              {FIELDS.map((field) => (
                <option
                  key={field.value}
                  value={field.value}
                >
                  {field.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={!canManage}
            onClick={() => addElement("line")}
          >
            เพิ่มเส้นคั่น
          </button>

          <button
            type="button"
            disabled={!canManage}
            onClick={() => addElement("rect")}
          >
            เพิ่มกรอบ
          </button>

          <button
            type="button"
            disabled={!canManage}
            onClick={() =>
              addElement("image", undefined, "logo")
            }
          >
            เพิ่มตำแหน่งโลโก้
          </button>

          <button
            type="button"
            disabled={!canManage}
            onClick={() =>
              addElement("image", undefined, "signature")
            }
          >
            เพิ่มตำแหน่งลายเซ็น
          </button>

          <div className="vq-receipt-tool-divider" />

          <h3>ประวัติการแก้ไข</h3>

          <div className="vq-receipt-history-actions">
            <button
              type="button"
              disabled={!history.length}
              onClick={undo}
            >
              Undo
            </button>

            <button
              type="button"
              disabled={!future.length}
              onClick={redo}
            >
              Redo
            </button>
          </div>

          <label className="vq-receipt-grid-toggle">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(event) =>
                setShowGrid(event.target.checked)
              }
            />
            แสดง Grid
          </label>

          <p className="vq-receipt-hint">
            ลากองค์ประกอบบนกระดาษเพื่อย้ายตำแหน่ง
            ระบบจะ Snap ตาม Grid 4 pt
          </p>
        </aside>

        <div className="vq-receipt-canvas-column">
          <div className="vq-receipt-canvas-toolbar">
            <strong>กระดาษ A4 · 595 × 842 pt</strong>
            <span>ตัวอย่างข้อมูลจำลอง</span>
          </div>

          <div className="vq-receipt-canvas-scroll">
            <div
              ref={canvasRef}
              className={`vq-receipt-canvas${
                showGrid ? " has-grid" : ""
              }`}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) {
                  setSelectedId(null);
                }
              }}
            >
              {layout.elements
                .filter((item) => item.visible)
                .map((item) => (
                  <div
                    key={item.id}
                    className={[
                      "vq-receipt-canvas-element",
                      `is-${item.type}`,
                      selectedId === item.id
                        ? "is-selected"
                        : "",
                      item.locked ? "is-locked" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    style={{
                      left: `${
                        (item.x / PAGE_WIDTH) * 100
                      }%`,
                      top: `${
                        (item.y / PAGE_HEIGHT) * 100
                      }%`,
                      width: `${
                        (item.width / PAGE_WIDTH) * 100
                      }%`,
                      height: `${
                        (item.height / PAGE_HEIGHT) * 100
                      }%`,
                      color: item.color ?? "#17213B",
                      fontSize: `${item.fontSize ?? 11}px`,
                      fontFamily:
                        item.fontFamily === "Helvetica"
                          ? "Arial, sans-serif"
                          : "inherit",
                      textAlign: item.align ?? "left",
                      borderColor:
                        item.type === "rect"
                          ? item.borderColor === undefined
                            ? item.color ?? "#17213B"
                            : item.borderColor ?? "transparent"
                          : undefined,
                      borderWidth:
                        item.type === "rect"
                          ? item.borderColor === null
                            ? 0
                            : `${item.strokeWidth ?? 1}px`
                          : undefined,
                      backgroundColor:
                        item.type === "rect"
                          ? item.fillColor ?? "transparent"
                          : undefined,
                    }}
                    onPointerDown={(event) =>
                      handlePointerDown(event, item)
                    }
                    onClick={() => setSelectedId(item.id)}
                  >
                    {item.type === "line" ? (
                      <span />
                    ) : item.type === "rect" ? null : item.type ===
                      "image" ? (
                      (item.assetKey === "logo" ? companyAssets.logoUrl : companyAssets.signatureImageUrl) ? (
                        <img className="vq-receipt-canvas-image" src={(item.assetKey === "logo" ? companyAssets.logoUrl : companyAssets.signatureImageUrl) ?? undefined} alt={item.assetKey === "signature" ? "ลายเซ็นบริษัท" : "โลโก้บริษัท"} draggable={false} />
                      ) : (
                        <span className="vq-receipt-image-placeholder">{item.assetKey === "signature" ? "ยังไม่มีภาพลายเซ็น" : "ยังไม่มีภาพโลโก้"}</span>
                      )
                    ) : (
                      sampleValue(item)
                    )}
                  </div>
                ))}
            </div>
          </div>

          <p className="vq-receipt-canvas-note">
            Canvas ใช้แก้ไข Layout ส่วน PDF Preview ด้านล่างสร้างจาก Renderer จริง
            ด้วยข้อมูลตัวอย่างที่ไม่ถูกบันทึก
          </p>
          <section className="vq-receipt-pdf-preview" aria-label="PDF Preview">
            <div className="vq-receipt-canvas-toolbar">
              <strong>PDF Preview จาก Renderer จริง</strong>
              <span>ข้อมูลตัวอย่างเท่านั้น</span>
            </div>
            {previewLoading ? (
              <p className="vq-receipt-preview-status" role="status">
                กำลังสร้าง PDF Preview...
              </p>
            ) : previewError ? (
              <p className="vq-receipt-preview-status is-error" role="alert">
                {previewError}
              </p>
            ) : previewUrl ? (
              <iframe
                className="vq-receipt-pdf-frame"
                src={previewUrl}
                title="ตัวอย่างใบเสร็จ PDF"
              />
            ) : (
              <p className="vq-receipt-preview-status" role="status">
                ยังไม่มี PDF Preview
              </p>
            )}
          </section>
        </div>

        <aside className="vq-receipt-properties">
          <h3>คุณสมบัติ</h3>

          {selected ? (
            <>
              <p className="vq-receipt-selected-type">
                {selected.type === "field"
                  ? "ข้อมูลจากระบบ"
                  : selected.type === "text"
                    ? "ข้อความ"
                    : selected.type === "image"
                      ? "รูปภาพ"
                      : selected.type === "line"
                        ? "เส้น"
                        : "กรอบ"}
              </p>

              <label>
                ตำแหน่ง X (pt)
                <input
                  type="number"
                  min="0"
                  max={PAGE_WIDTH}
                  value={selected.x}
                  disabled={!canManage || selected.locked}
                  onChange={(event) =>
                    updateSelected({
                      x: clamp(
                        Number(event.target.value),
                        0,
                        PAGE_WIDTH - selected.width,
                      ),
                    })
                  }
                />
              </label>

              <label>
                ตำแหน่ง Y (pt)
                <input
                  type="number"
                  min="0"
                  max={PAGE_HEIGHT}
                  value={selected.y}
                  disabled={!canManage || selected.locked}
                  onChange={(event) =>
                    updateSelected({
                      y: clamp(
                        Number(event.target.value),
                        0,
                        PAGE_HEIGHT - selected.height,
                      ),
                    })
                  }
                />
              </label>

              <label>
                ความกว้าง (pt)
                <input
                  type="number"
                  min="1"
                  max={PAGE_WIDTH}
                  value={selected.width}
                  disabled={!canManage || selected.locked}
                  onChange={(event) =>
                    updateSelected({
                      width: clamp(
                        Number(event.target.value),
                        1,
                        PAGE_WIDTH - selected.x,
                      ),
                    })
                  }
                />
              </label>

              <label>
                ความสูง (pt)
                <input
                  type="number"
                  min="1"
                  max={PAGE_HEIGHT}
                  value={selected.height}
                  disabled={!canManage || selected.locked}
                  onChange={(event) =>
                    updateSelected({
                      height: clamp(
                        Number(event.target.value),
                        1,
                        PAGE_HEIGHT - selected.y,
                      ),
                    })
                  }
                />
              </label>

              {selected.type === "text" ? (
                <label>
                  ข้อความ
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={selected.text ?? ""}
                    disabled={!canManage || selected.locked}
                    onChange={(event) =>
                      updateSelected({
                        text: event.target.value,
                      })
                    }
                  />
                </label>
              ) : null}

              {selected.type === "field" ? (
                <label>
                  ข้อมูลที่เชื่อมโยง
                  <select
                    value={
                      selected.field ?? "document.number"
                    }
                    disabled={!canManage || selected.locked}
                    onChange={(event) =>
                      updateSelected({
                        field: event.target.value as ReceiptField,
                      })
                    }
                  >
                    {FIELDS.map((field) => (
                      <option
                        key={field.value}
                        value={field.value}
                      >
                        {field.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {selected.type === "text" ||
              selected.type === "field" ? (
                <>
                  <label>
                    ขนาดตัวอักษร
                    <input
                      type="number"
                      min="5"
                      max="48"
                      value={selected.fontSize ?? 11}
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          fontSize: clamp(
                            Number(event.target.value),
                            5,
                            48,
                          ),
                        })
                      }
                    />
                  </label>

                  <label>
                    แบบอักษร
                    <select
                      value={
                        selected.fontFamily ?? "NotoSansThai"
                      }
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          fontFamily: event.target.value as
                            | "NotoSansThai"
                            | "Helvetica",
                        })
                      }
                    >
                      <option value="NotoSansThai">
                        Noto Sans Thai
                      </option>
                      <option value="Helvetica">
                        Helvetica
                      </option>
                    </select>
                  </label>

                  <label>
                    การจัดแนว
                    <select
                      value={selected.align ?? "left"}
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          align: event.target.value as
                            | "left"
                            | "center"
                            | "right",
                        })
                      }
                    >
                      <option value="left">ชิดซ้าย</option>
                      <option value="center">กึ่งกลาง</option>
                      <option value="right">ชิดขวา</option>
                    </select>
                  </label>
                </>
              ) : null}

              {selected.type === "rect" ? (
                <>
                  <label>
                    สีพื้นหลัง
                    <input
                      type="color"
                      value={selected.fillColor ?? "#FFFFFF"}
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          fillColor: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    สีเส้นขอบ
                    <input
                      type="color"
                      value={selected.borderColor ?? selected.color ?? "#17213B"}
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          borderColor: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="vq-receipt-check">
                    <input
                      type="checkbox"
                      checked={selected.fillColor == null}
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          fillColor: event.target.checked ? null : "#FFFFFF",
                        })
                      }
                    />
                    ไม่มีสีพื้นหลัง
                  </label>
                  <label className="vq-receipt-check">
                    <input
                      type="checkbox"
                      checked={selected.borderColor === null}
                      disabled={!canManage || selected.locked}
                      onChange={(event) =>
                        updateSelected({
                          borderColor: event.target.checked ? null : selected.color ?? "#17213B",
                        })
                      }
                    />
                    ไม่มีเส้นขอบ
                  </label>
                </>
              ) : (
                <label>
                  สี
                  <input
                    type="color"
                    value={selected.color ?? "#17213B"}
                    disabled={!canManage || selected.locked}
                    onChange={(event) =>
                      updateSelected({
                        color: event.target.value,
                      })
                    }
                  />
                </label>
              )}

              <label className="vq-receipt-check">
                <input
                  type="checkbox"
                  checked={selected.visible}
                  disabled={!canManage}
                  onChange={(event) =>
                    updateSelected({
                      visible: event.target.checked,
                    })
                  }
                />
                แสดงองค์ประกอบ
              </label>

              <label className="vq-receipt-check">
                <input
                  type="checkbox"
                  checked={selected.locked}
                  disabled={!canManage}
                  onChange={(event) =>
                    updateSelected({
                      locked: event.target.checked,
                    })
                  }
                />
                ล็อกตำแหน่ง
              </label>

              <button
                className="is-danger"
                type="button"
                disabled={!canManage || selected.locked}
                onClick={deleteSelected}
              >
                ลบองค์ประกอบ
              </button>
            </>
          ) : (
            <p className="vq-receipt-empty-selection">
              เลือกองค์ประกอบบนกระดาษเพื่อแก้ไขตำแหน่ง
              ขนาด และรูปแบบ
            </p>
          )}
        </aside>
      </div>

      <footer className="vq-receipt-designer-footer">
        <div className="vq-receipt-version-editor">
          <div className="vq-receipt-version-editor-heading">
            <label htmlFor="vq-receipt-version-reason">
              หมายเหตุเวอร์ชัน
            </label>
            <span>ใช้บันทึกเหตุผลหรือรายละเอียดของการเปลี่ยนแปลง</span>
          </div>
          <textarea
            id="vq-receipt-version-reason"
            value={reason}
            maxLength={500}
            rows={3}
            placeholder="เช่น ปรับรูปแบบใบเสร็จ เพิ่มโลโก้บริษัท หรือแก้ไขตำแหน่งองค์ประกอบ"
            disabled={!canManage}
            onChange={(event) =>
              setReason(event.target.value)
            }
          />
          <div className="vq-receipt-version-editor-meta">
            <span>บันทึกเป็นประวัติเวอร์ชันใหม่ โดยไม่แก้ไขเวอร์ชันเดิม</span>
            <span>{reason.length}/500</span>
          </div>
        </div>
        <div className="vq-receipt-designer-footer-actions">
          <button
            type="button"
            className="is-secondary"
            onClick={() => void refresh()}
            disabled={loading || saving}
          >
            โหลดข้อมูลล่าสุด
          </button>
          <button
            type="button"
            className="is-primary"
            onClick={() => void save()}
            disabled={!canManage || loading || saving}
          >
            {saving
              ? "กำลังบันทึก..."
              : "บันทึกเป็นเวอร์ชันใหม่"}
          </button>
        </div>
      </footer>

      <section className="vq-receipt-version-panel">
        <div>
          <h3>ประวัติเวอร์ชัน</h3>
          <p>
            การย้อนกลับจะสร้างเวอร์ชันใหม่
            ไม่แก้ไขประวัติเดิม
          </p>
        </div>

        {loading ? (
          <p>กำลังโหลด...</p>
        ) : versions.length ? (
          <div className="vq-receipt-version-list">
            {versions.map((version) => (
              <article key={version.id}>
                <div>
                  <strong>
                    Version {version.version}
                  </strong>

                  <span>
                    {new Date(
                      version.createdAt,
                    ).toLocaleString("th-TH", {
                      timeZone: "Asia/Bangkok",
                    })}
                  </span>

                  <small>
                    {version.changeReason || "ไม่มีหมายเหตุ"}
                  </small>
                </div>

                <div>
                  {version.id === activeVersionId ? (
                    <span className="is-current">
                      กำลังใช้งาน
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        !canManage ||
                        saving ||
                        !activeVersionId
                      }
                      onClick={() =>
                        void rollback(version.id)
                      }
                    >
                      ใช้เวอร์ชันนี้
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p>
            {templateExists
              ? "ยังไม่มีประวัติเวอร์ชัน"
              : "ยังไม่มี Template ที่บันทึก"}
          </p>
        )}
      </section>

      {!canManage ? (
        <p className="vq-receipt-readonly-note">
          บัญชีนี้ดูตัวอย่างและประวัติได้
          แต่ไม่มีสิทธิ์แก้ไขหรือบันทึก Template
        </p>
      ) : null}
    </section>
  );
}