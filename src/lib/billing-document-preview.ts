export const RECEIPT_PREVIEW_SAMPLE_DATA = {
  document: {
    number: "PREVIEW-ONLY-0001",
    revision: 1,
    issuedAt: "2026-11-11T00:00:00.000Z",
  },
  issuer: {
    legalName: "บริษัท ตัวอย่าง จำกัด",
    taxId: "0105559999999",
    branchCode: "00000",
    address: "99 ถนนสุขุมวิท แขวงคลองตัน เขตวัฒนา กรุงเทพมหานคร 10110",
    email: "billing@example.com",
    phone: "02-000-0000",
  },
  buyer: {
    type: "INDIVIDUAL" as const,
    name: "คุณสมชาย ใจดี",
    taxId: null,
    branchCode: null,
    address: "99/1 ถนนสุขุมวิท กรุงเทพมหานคร",
    email: "customer@example.com",
  },
  item: {
    description: "แพ็กเกจ CREATOR PLUS",
    revenueCategory: "COMPANY_SUBSCRIPTION" as const,
    quantity: 1,
    unitAmount: 1290,
    totalAmount: 1290,
    currency: "THB" as const,
  },
  orderReference: "ORDER-PREVIEW-ONLY",
  paymentReference: "PAYMENT-PREVIEW-ONLY",
};
