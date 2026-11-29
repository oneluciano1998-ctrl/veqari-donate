/**
 * Shared eligibility rules for internal Company Transaction PDF reports.
 * Read-only: this module has no Prisma, network, or payment side effects.
 */

export const COMPANY_TRANSACTION_ALLOWED_PROVIDERS = ["SLIP2GO"] as const;

export type CompanyTransactionPaymentEvidence = {
  status: string;
  provider: string;
  amount: number;
  currency: string;
  providerReference: string | null;
  providerTransactionId: string | null;
  slipReference: string | null;
  verifiedAmount: number | null;
  verificationResponse: unknown;
  verificationError: string | null;
  verifiedAt: Date | null;
};

export type CompanyTransactionOrderEvidence = {
  orderNumber: string;
  status: string;
  productType: string;
  amount: number;
  currency: string;
};

export type CompanyTransactionBuyerEvidence = {
  buyerName: string;
  buyerEmail: string;
} | null;

export type CompanyTransactionEligibility = {
  paymentEligible: boolean;
  pdfEligible: boolean;
  reason:
    | "ORDER_NOT_PAID"
    | "UNSUPPORTED_PRODUCT"
    | "AUDIT_OR_SYNTHETIC_ORDER"
    | "ORDER_CURRENCY_UNSUPPORTED"
    | "PAYMENT_NOT_PAID"
    | "PROVIDER_NOT_ALLOWED"
    | "PAYMENT_AMOUNT_MISMATCH"
    | "PAYMENT_CURRENCY_MISMATCH"
    | "VERIFICATION_MISSING"
    | "VERIFICATION_ERROR_PRESENT"
    | "TRANSACTION_REFERENCE_MISSING"
    | "SLIP_REFERENCE_MISSING"
    | "VERIFIED_AMOUNT_MISMATCH"
    | "VERIFICATION_EVIDENCE_INVALID"
    | "BUYER_INFORMATION_MISSING"
    | "ELIGIBLE";
};

function isNonBlank(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isAuditOrSyntheticOrder(orderNumber: string): boolean {
  return /^(?:AUDIT|SYNTHETIC|TEST)(?:[-_]|$)/i.test(orderNumber.trim());
}

function isValidSlip2GoEvidence(
  response: unknown,
  providerTransactionId: string,
  slipReference: string,
  verifiedAmount: number,
): boolean {
  if (typeof response !== "object" || response === null || Array.isArray(response)) {
    return false;
  }

  const root = response as {
    code?: unknown;
    data?: unknown;
  };
  if (typeof root.data !== "object" || root.data === null || Array.isArray(root.data)) {
    return false;
  }

  const data = root.data as {
    transRef?: unknown;
    referenceId?: unknown;
    amount?: unknown;
  };

  return (
    root.code === "200000" &&
    data.transRef === providerTransactionId &&
    data.referenceId === slipReference &&
    data.amount === verifiedAmount
  );
}

export function evaluateCompanyTransactionEligibility(input: {
  order: CompanyTransactionOrderEvidence;
  payment: CompanyTransactionPaymentEvidence | null;
  buyer: CompanyTransactionBuyerEvidence;
}): CompanyTransactionEligibility {
  const { order, payment, buyer } = input;

  const reject = (
    reason: Exclude<CompanyTransactionEligibility["reason"], "ELIGIBLE">,
  ): CompanyTransactionEligibility => ({
    paymentEligible: false,
    pdfEligible: false,
    reason,
  });

  if (order.status !== "PAID") return reject("ORDER_NOT_PAID");
  if (!["SUBSCRIPTION", "QUOTA_PACK"].includes(order.productType)) {
    return reject("UNSUPPORTED_PRODUCT");
  }
  if (isAuditOrSyntheticOrder(order.orderNumber)) {
    return reject("AUDIT_OR_SYNTHETIC_ORDER");
  }
  if (order.currency !== "THB") return reject("ORDER_CURRENCY_UNSUPPORTED");
  if (!payment || payment.status !== "PAID") return reject("PAYMENT_NOT_PAID");
  if (!(COMPANY_TRANSACTION_ALLOWED_PROVIDERS as readonly string[]).includes(payment.provider)) {
    return reject("PROVIDER_NOT_ALLOWED");
  }
  if (payment.amount !== order.amount) return reject("PAYMENT_AMOUNT_MISMATCH");
  if (payment.currency !== order.currency) return reject("PAYMENT_CURRENCY_MISMATCH");
  if (!payment.verifiedAt || !Number.isFinite(payment.verifiedAt.getTime())) {
    return reject("VERIFICATION_MISSING");
  }
  if (payment.verificationError !== null) return reject("VERIFICATION_ERROR_PRESENT");
  if (!isNonBlank(payment.providerTransactionId)) {
    return reject("TRANSACTION_REFERENCE_MISSING");
  }
  if (!isNonBlank(payment.slipReference)) return reject("SLIP_REFERENCE_MISSING");
  if (payment.verifiedAmount === null || payment.verifiedAmount !== order.amount) {
    return reject("VERIFIED_AMOUNT_MISMATCH");
  }
  if (!isValidSlip2GoEvidence(
    payment.verificationResponse,
    payment.providerTransactionId,
    payment.slipReference,
    payment.verifiedAmount,
  )) {
    return reject("VERIFICATION_EVIDENCE_INVALID");
  }

  const buyerEligible = Boolean(
    buyer && isNonBlank(buyer.buyerName) && isNonBlank(buyer.buyerEmail),
  );

  return {
    paymentEligible: true,
    pdfEligible: buyerEligible,
    reason: buyerEligible ? "ELIGIBLE" : "BUYER_INFORMATION_MISSING",
  };
}
