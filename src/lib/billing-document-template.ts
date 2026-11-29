
export const RECEIPT_TEMPLATE_KEY = "RECEIPT" as const;
export const RECEIPT_PAGE = { width: 595.28, height: 841.89 } as const;
export type ReceiptElementType = "text" | "image" | "line" | "rect" | "field";
export type ReceiptField = "issuer.legalName" | "issuer.taxId" | "issuer.branchCode" | "issuer.address" | "issuer.phone" | "issuer.email" | "buyer.type" | "buyer.name" | "buyer.taxId" | "buyer.branchCode" | "buyer.address" | "buyer.email" | "document.number" | "document.issuedAt" | "document.status" | "order.planName" | "order.amount" | "order.currency" | "order.reference" | "payment.reference" | "item.quantity" | "item.unitAmount" | "item.totalAmount" | "item.totalAmountInWords";
export type ReceiptElement = {
  id: string;
  type: ReceiptElementType;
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
export type ReceiptLayout = {
  schemaVersion: 1;
  page: { width: number; height: number; unit: "pt" };
  elements: ReceiptElement[];
};
const FIELD_KEYS = new Set<ReceiptField>(["issuer.legalName", "issuer.taxId", "issuer.branchCode", "issuer.address", "issuer.phone", "issuer.email", "buyer.type", "buyer.name", "buyer.taxId", "buyer.branchCode", "buyer.address", "buyer.email", "document.number", "document.issuedAt", "document.status", "order.planName", "order.amount", "order.currency", "order.reference", "payment.reference", "item.quantity", "item.unitAmount", "item.totalAmount", "item.totalAmountInWords"]);
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const ELEMENT_KEYS = new Set(["id", "type", "x", "y", "width", "height", "visible", "locked", "text", "field", "assetKey", "fontSize", "fontFamily", "color", "fillColor", "borderColor", "align", "strokeWidth"]);
export function validateReceiptLayout(value: unknown): ReceiptLayout | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (input.schemaVersion !== 1 || !input.page || typeof input.page !== "object" || Array.isArray(input.page) || !Array.isArray(input.elements)) return null;
  const page = input.page as Record<string, unknown>;
  if (page.width !== RECEIPT_PAGE.width || page.height !== RECEIPT_PAGE.height || page.unit !== "pt" || Object.keys(page).some((key) => !["width", "height", "unit"].includes(key))) return null;
  if (input.elements.length > 100) return null;
  const ids = new Set<string>();
  const elements: ReceiptElement[] = [];
  for (const raw of input.elements) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    if (Object.keys(item).some((key) => !ELEMENT_KEYS.has(key))) return null;
    if (typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(item.id) || ids.has(item.id)) return null;
    ids.add(item.id);
    if (!["text", "image", "line", "rect", "field"].includes(String(item.type))) return null;
    for (const key of ["x", "y", "width", "height"]) if (typeof item[key] !== "number" || !Number.isFinite(item[key])) return null;
    const x = item.x as number;
    const y = item.y as number;
    const width = item.width as number;
    const height = item.height as number;
    if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > RECEIPT_PAGE.width || y + height > RECEIPT_PAGE.height) return null;
    if (typeof item.visible !== "boolean" || typeof item.locked !== "boolean") return null;
    if (item.type === "field" && (typeof item.field !== "string" || !FIELD_KEYS.has(item.field as ReceiptField))) return null;
    if (item.type !== "field" && item.field !== undefined) return null;
    if (item.type === "image" && item.assetKey !== "logo" && item.assetKey !== "signature") return null;
    if (item.type !== "image" && item.assetKey !== undefined) return null;
    if ((item.type === "text" || item.type === "field") && item.type === "text" && (typeof item.text !== "string" || item.text.length > 500)) return null;
    if (item.text !== undefined && (typeof item.text !== "string" || item.text.length > 500)) return null;
    if (item.fontSize !== undefined && (typeof item.fontSize !== "number" || !Number.isFinite(item.fontSize) || item.fontSize < 5 || item.fontSize > 48)) return null;
    if (item.fontFamily !== undefined && item.fontFamily !== "NotoSansThai" && item.fontFamily !== "Helvetica") return null;
    if (item.color !== undefined && (typeof item.color !== "string" || !COLOR_PATTERN.test(item.color))) return null;
    if (item.fillColor !== undefined && item.fillColor !== null && (typeof item.fillColor !== "string" || !COLOR_PATTERN.test(item.fillColor))) return null;
    if (item.borderColor !== undefined && item.borderColor !== null && (typeof item.borderColor !== "string" || !COLOR_PATTERN.test(item.borderColor))) return null;
    if (item.type !== "rect" && (item.fillColor !== undefined || item.borderColor !== undefined)) return null;
    if (item.align !== undefined && !["left", "center", "right"].includes(String(item.align))) return null;
    if (item.strokeWidth !== undefined && (typeof item.strokeWidth !== "number" || !Number.isFinite(item.strokeWidth) || item.strokeWidth < 0.25 || item.strokeWidth > 8)) return null;
    elements.push(item as unknown as ReceiptElement);
  }
  return { schemaVersion: 1, page: { width: RECEIPT_PAGE.width, height: RECEIPT_PAGE.height, unit: "pt" }, elements };
}
