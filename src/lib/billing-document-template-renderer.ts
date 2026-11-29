
import type { BillingDocumentSnapshot } from "@/lib/billing-documents";
import type { ReceiptElement, ReceiptField, ReceiptLayout } from "@/lib/billing-document-template";
export type ReceiptRenderCanvas = {
  text(value: string, x: number, y: number, options: { width: number; height: number; fontSize: number; fontFamily: "NotoSansThai" | "Helvetica"; color: string; align: "left" | "center" | "right" }): void;
  image(path: string, x: number, y: number, width: number, height: number): void;
  line(x1: number, y1: number, x2: number, y2: number, color: string, width: number): void;
  rect(x: number, y: number, width: number, height: number, fillColor: string | null, borderColor: string | null, strokeWidth: number): void;
};
export type ReceiptAssetPaths = { logo?: string | null; signature?: string | null };
function readThaiNumberChunk(value: number): string {
  const digits = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
  const text = String(value);
  let result = "";
  for (let index = 0; index < text.length; index += 1) {
    const digit = Number(text[index]);
    const position = text.length - index - 1;
    if (digit === 0) continue;
    if (position === 1) {
      result += digit === 1 ? "สิบ" : digit === 2 ? "ยี่สิบ" : `${digits[digit]}สิบ`;
      continue;
    }
    if (position === 0 && digit === 1 && text.length > 1) {
      result += "เอ็ด";
      continue;
    }
    result += `${digits[digit]}${positions[position] ?? ""}`;
  }
  return result;
}
function numberToThaiWords(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) return "";
  if (value === 0) return "ศูนย์";
  const groups: number[] = [];
  let remaining = value;
  while (remaining > 0) {
    groups.push(remaining % 1_000_000);
    remaining = Math.floor(remaining / 1_000_000);
  }
  let result = "";
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const group = groups[index];
    if (group === 0) continue;
    result += `${readThaiNumberChunk(group)}${"ล้าน".repeat(index)}`;
  }
  return result;
}
function formatThaiBahtAmountInWords(amount: number): string {
  if (!Number.isSafeInteger(amount) || amount < 0) return "";
  return `${numberToThaiWords(amount)}บาทถ้วน`;
}
function getFieldValue(snapshot: BillingDocumentSnapshot, field: ReceiptField): string {
  switch (field) {
    case "issuer.legalName": return snapshot.issuer.legalName;
    case "issuer.taxId": return snapshot.issuer.taxId;
    case "issuer.branchCode": return snapshot.issuer.branchCode;
    case "issuer.address": return snapshot.issuer.address;
    case "issuer.phone": return snapshot.issuer.phone ?? "";
    case "issuer.email": return snapshot.issuer.email ?? "";
    case "buyer.type": return snapshot.buyer.type === "COMPANY" ? "นิติบุคคล" : "บุคคลธรรมดา";
    case "buyer.name": return snapshot.buyer.name;
    case "buyer.taxId": return snapshot.buyer.taxId ?? "";
    case "buyer.branchCode": return snapshot.buyer.branchCode ?? "";
    case "buyer.address": return snapshot.buyer.address;
    case "buyer.email": return snapshot.buyer.email;
    case "document.number": return snapshot.document.number;
    case "document.status": return snapshot.document.status === "PAID" ? "ชำระเงินแล้ว" : snapshot.document.status;
    case "document.issuedAt": {
      const issuedAt = new Date(snapshot.document.issuedAt);
      return Number.isFinite(issuedAt.getTime())
        ? new Intl.DateTimeFormat("th-TH", { dateStyle: "long", timeZone: "Asia/Bangkok" }).format(issuedAt)
        : snapshot.document.issuedAt;
    }
    case "order.planName": return snapshot.item.description;
    case "order.amount": return new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(snapshot.item.totalAmount);
    case "order.currency": return snapshot.item.currency === "THB" ? "บาท" : snapshot.item.currency;
    case "order.reference": return snapshot.orderReference;
    case "payment.reference": return snapshot.paymentReference ?? "-";
    case "item.quantity": return String(snapshot.item.quantity);
    case "item.unitAmount": return new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(snapshot.item.unitAmount);
    case "item.totalAmount": return new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(snapshot.item.totalAmount);
    case "item.totalAmountInWords": return formatThaiBahtAmountInWords(snapshot.item.totalAmount);
  }
}
function renderElement(canvas: ReceiptRenderCanvas, element: ReceiptElement, snapshot: BillingDocumentSnapshot, assets: ReceiptAssetPaths): void {
  if (!element.visible) return;
  const color = element.color ?? "#202B3C";
  if (element.type === "text" || element.type === "field") {
    const value = element.type === "field" && element.field ? getFieldValue(snapshot, element.field) : element.text ?? "";
    canvas.text(value, element.x, element.y, { width: element.width, height: element.height, fontSize: element.fontSize ?? 9, fontFamily: element.fontFamily ?? "NotoSansThai", color, align: element.align ?? "left" });
    return;
  }
  if (element.type === "image") {
    const path = element.assetKey === "logo" ? assets.logo : assets.signature;
    if (path) canvas.image(path, element.x, element.y, element.width, element.height);
    return;
  }
  if (element.type === "line") {
    canvas.line(element.x, element.y, element.x + element.width, element.y + element.height, color, element.strokeWidth ?? 1);
    return;
  }
  const fillColor = element.fillColor ?? null;
  const borderColor = element.borderColor !== undefined ? element.borderColor : color;
  canvas.rect(element.x, element.y, element.width, element.height, fillColor, borderColor, element.strokeWidth ?? 1);
}
export function renderReceiptLayout(canvas: ReceiptRenderCanvas, layout: ReceiptLayout, snapshot: BillingDocumentSnapshot, assets: ReceiptAssetPaths = {}): void {
  for (const element of layout.elements) renderElement(canvas, element, snapshot, assets);
}
