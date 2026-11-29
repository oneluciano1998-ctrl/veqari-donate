export const CHECKOUT_ATTEMPT_STORAGE_KEY =
  "veqari:billing-checkout-attempt:v1";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;
const FINGERPRINT_PATTERN = /^[a-f0-9]{64}$/;

export type CheckoutDocumentInput = {
  documentType: "RECEIPT";
  buyerType: "INDIVIDUAL" | "COMPANY";
  buyerName: string;
  buyerEmail: string;
  buyerAddress: string;
  taxId: string;
  branchCode: string;
};

export type CheckoutOrderRequest = {
  planCode: string;
  document: CheckoutDocumentInput;
};

export type CheckoutAttemptState =
  | "ORDER_PENDING"
  | "PAYMENT_PENDING"
  | "PAYMENT_UNKNOWN";

export type CheckoutAttempt = {
  version: 1;
  userId: string;
  fingerprint: string;
  idempotencyKey: string;
  orderId: string | null;
  state: CheckoutAttemptState;
  // เก็บข้อมูลคำขอไว้จนกว่า Order API จะส่ง orderId กลับมา
  // เพื่อให้สามารถ Replay คำขอเดิมได้เมื่อ Response สูญหาย
  orderRequest: CheckoutOrderRequest | null;
};

export type SessionStorageLike = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

/**
 * Fallback สำหรับกรณี Session Storage ใช้งานไม่ได้
 * ข้อมูลนี้อยู่ได้เฉพาะในหน่วยความจำของ JavaScript runtime ปัจจุบัน
 */
let inMemoryCheckoutAttempt: CheckoutAttempt | null = null;

function isBoundedString(
  value: unknown,
  maxLength: number,
): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxLength
  );
}

function isCheckoutDocumentInput(
  value: unknown,
): value is CheckoutDocumentInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const document = value as Record<string, unknown>;

  return (
    document.documentType === "RECEIPT" &&
    (document.buyerType === "INDIVIDUAL" ||
      document.buyerType === "COMPANY") &&
    isBoundedString(document.buyerName, 200) &&
    isBoundedString(document.buyerEmail, 254) &&
    isBoundedString(document.buyerAddress, 300) &&
    typeof document.taxId === "string" &&
    document.taxId.length <= 13 &&
    typeof document.branchCode === "string" &&
    document.branchCode.length <= 5
  );
}

function isCheckoutOrderRequest(
  value: unknown,
): value is CheckoutOrderRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const request = value as Record<string, unknown>;

  return (
    isBoundedString(request.planCode, 50) &&
    isCheckoutDocumentInput(request.document)
  );
}

export function isCheckoutAttempt(
  value: unknown,
): value is CheckoutAttempt {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const attempt = value as Record<string, unknown>;

  const hasValidState =
    attempt.state === "ORDER_PENDING" ||
    attempt.state === "PAYMENT_PENDING" ||
    attempt.state === "PAYMENT_UNKNOWN";

  const hasValidOrderId =
    attempt.orderId === null ||
    isBoundedString(attempt.orderId, 100);

  if (
    attempt.version !== 1 ||
    !isBoundedString(attempt.userId, 200) ||
    typeof attempt.fingerprint !== "string" ||
    !FINGERPRINT_PATTERN.test(attempt.fingerprint) ||
    typeof attempt.idempotencyKey !== "string" ||
    !IDEMPOTENCY_KEY_PATTERN.test(attempt.idempotencyKey) ||
    !hasValidOrderId ||
    !hasValidState
  ) {
    return false;
  }

  if (attempt.orderId === null) {
    return isCheckoutOrderRequest(attempt.orderRequest);
  }

  return attempt.orderRequest === null;
}

/**
 * อ่าน Checkout Attempt เฉพาะของบัญชีที่กำลังใช้งาน
 *
 * หากข้อมูลเสียหายหรือเป็นของบัญชีอื่น จะล้างข้อมูลใน Storage
 * เพื่อป้องกันการนำ Order ของบัญชีอื่นกลับมาใช้งาน
 */
export function readCheckoutAttempt(
  storage: SessionStorageLike | null,
  expectedUserId: string,
): CheckoutAttempt | null {
  if (!isBoundedString(expectedUserId, 200)) {
    return null;
  }

  if (!storage) {
    return readCheckoutAttemptFromMemory(expectedUserId);
  }

  let value: string | null;

  // แยกกรณี Storage อ่านไม่ได้ ออกจากกรณีข้อมูลใน Storage เสียหาย
  try {
    value = storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
  } catch {
    return readCheckoutAttemptFromMemory(expectedUserId);
  }

  if (!value) {
    return readCheckoutAttemptFromMemory(expectedUserId);
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    // Storage อ่านได้ แต่ข้อมูลไม่ใช่ JSON ที่ถูกต้อง
    // ไม่กู้ Memory ชุดเดิมกลับมา เพราะข้อมูลที่บันทึกไว้ไม่สอดคล้องกัน
    try {
      storage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
    } catch {
      // Storage อาจถูกจำกัดการเข้าถึง
    }

    clearCheckoutAttemptMemory();
    return null;
  }

  if (!isCheckoutAttempt(parsed) || parsed.userId !== expectedUserId) {
    try {
      storage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
    } catch {
      // Storage อาจถูกจำกัดการเข้าถึง
    }

    clearCheckoutAttemptMemory();
    return null;
  }

  inMemoryCheckoutAttempt = parsed;
  return parsed;
}

export function readCheckoutAttemptFromMemory(
  expectedUserId: string,
): CheckoutAttempt | null {
  if (
    !isBoundedString(expectedUserId, 200) ||
    !inMemoryCheckoutAttempt ||
    inMemoryCheckoutAttempt.userId !== expectedUserId
  ) {
    return null;
  }

  return inMemoryCheckoutAttempt;
}

export function saveCheckoutAttempt(
  storage: SessionStorageLike | null,
  attempt: CheckoutAttempt,
): void {
  if (!isCheckoutAttempt(attempt)) {
    return;
  }

  inMemoryCheckoutAttempt = attempt;

  if (!storage) {
    return;
  }

  try {
    storage.setItem(
      CHECKOUT_ATTEMPT_STORAGE_KEY,
      JSON.stringify(attempt),
    );
  } catch {
    // กรณี Session Storage ใช้งานไม่ได้
    // จะเก็บข้อมูลไว้ได้เฉพาะในหน่วยความจำของหน้าปัจจุบัน
  }
}

export function clearCheckoutAttemptMemory(
  expectedUserId?: string,
): void {
  if (
    expectedUserId === undefined ||
    inMemoryCheckoutAttempt?.userId === expectedUserId
  ) {
    inMemoryCheckoutAttempt = null;
  }
}

export function clearCheckoutAttempt(
  storage: SessionStorageLike | null,
): void {
  clearCheckoutAttemptMemory();

  if (!storage) {
    return;
  }

  try {
    storage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
  } catch {
    // Storage อาจถูกจำกัดการเข้าถึง
  }
}

export function createCheckoutAttempt(input: {
  userId: string;
  fingerprint: string;
  idempotencyKey: string;
  orderRequest: CheckoutOrderRequest;
}): CheckoutAttempt {
  const attempt: CheckoutAttempt = {
    version: 1,
    userId: input.userId,
    fingerprint: input.fingerprint,
    idempotencyKey: input.idempotencyKey,
    orderId: null,
    state: "ORDER_PENDING",
    orderRequest: input.orderRequest,
  };

  if (!isCheckoutAttempt(attempt)) {
    throw new Error("Invalid checkout attempt input.");
  }

  return attempt;
}

export function markOrderCreated(
  attempt: CheckoutAttempt,
  orderId: string,
): CheckoutAttempt {
  if (!isBoundedString(orderId, 100)) {
    throw new Error("Invalid checkout order ID.");
  }

  return {
    ...attempt,
    orderId,
    state: "PAYMENT_PENDING",
    // ไม่ต้องเก็บข้อมูลเอกสารอีกหลังจาก Order ถูกสร้างแล้ว
    orderRequest: null,
  };
}

export function markPaymentUnknown(
  attempt: CheckoutAttempt,
): CheckoutAttempt {
  return {
    ...attempt,
    state: "PAYMENT_UNKNOWN",
  };
}

export function getCheckoutRecoveryAction(
  attempt: CheckoutAttempt,
): "REPLAY_ORDER" | "RESUME_PAYMENT" {
  return attempt.orderId === null
    ? "REPLAY_ORDER"
    : "RESUME_PAYMENT";
}
