import { isValidThaiTaxId } from "@/lib/thai-tax-id";

export type BillingDocumentInput = {
  documentType: "RECEIPT";
  buyerType: "INDIVIDUAL" | "COMPANY";
  buyerName: string;
  buyerEmail: string;
  buyerAddress: string;
  taxId: string | null;
  branchCode: string | null;
};

export function parseBillingDocumentInput(
  value: unknown,
):
  | { success: true; data: BillingDocumentInput }
  | { success: false; message: string } {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return { success: false, message: "กรุณากรอกข้อมูลสำหรับใบเสร็จรับเงิน" };
  }

  const input = value as Record<string, unknown>;
  const buyerType = input.buyerType;
  const buyerName =
    typeof input.buyerName === "string"
      ? input.buyerName.trim().replace(/\s+/g, " ")
      : "";
  const buyerEmail =
    typeof input.buyerEmail === "string"
      ? input.buyerEmail.trim().toLowerCase()
      : "";
  const buyerAddress =
    typeof input.buyerAddress === "string"
      ? input.buyerAddress.trim().replace(/[\r\n\t]+/g, " ")
      : "";
  const rawTaxId =
    typeof input.taxId === "string" ? input.taxId.trim() : "";
  const rawBranchCode =
    typeof input.branchCode === "string" ? input.branchCode.trim() : "";

  if (input.documentType !== "RECEIPT") {
    return {
      success: false,
      message: "ระบบยังไม่เปิดให้ออกเอกสารประเภทนี้",
    };
  }

  if (buyerType !== "INDIVIDUAL" && buyerType !== "COMPANY") {
    return { success: false, message: "ประเภทผู้ซื้อไม่ถูกต้อง" };
  }

  if (!buyerName || buyerName.length > 200) {
    return { success: false, message: "ชื่อผู้ซื้อต้องมีความยาว 1–200 ตัวอักษร" };
  }

  if (
    buyerEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)
  ) {
    return { success: false, message: "อีเมลสำหรับรับเอกสารไม่ถูกต้อง" };
  }

  if (!buyerAddress || buyerAddress.length > 300) {
    return { success: false, message: "กรุณาระบุที่อยู่ไม่เกิน 300 ตัวอักษร" };
  }

  if (rawTaxId && !isValidThaiTaxId(rawTaxId)) {
    return {
      success: false,
      message: "เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง",
    };
  }

  if (buyerType === "COMPANY" && !rawTaxId) {
    return {
      success: false,
      message: "กรุณาระบุเลขประจำตัวผู้เสียภาษีของนิติบุคคล",
    };
  }

  if (
    buyerType === "COMPANY" &&
    rawBranchCode !== "00000" &&
    !/^\d{5}$/.test(rawBranchCode)
  ) {
    return {
      success: false,
      message: "รหัสสาขาต้องเป็นตัวเลข 5 หลัก หรือ 00000 สำหรับสำนักงานใหญ่",
    };
  }

  return {
    success: true,
    data: {
      documentType: "RECEIPT",
      buyerType,
      buyerName,
      buyerEmail,
      buyerAddress,
      taxId: rawTaxId || null,
      branchCode: buyerType === "COMPANY" ? rawBranchCode : null,
    },
  };
}
