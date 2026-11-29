
"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useDashboardUserId } from "../dashboard-shell";
import {
  clearCheckoutAttempt,
  createCheckoutAttempt,
  getCheckoutRecoveryAction,
  markOrderCreated,
  markPaymentUnknown,
  readCheckoutAttempt,
  saveCheckoutAttempt,
  type CheckoutAttempt,
  type CheckoutDocumentInput,
  type CheckoutOrderRequest,
  type SessionStorageLike,
} from "./checkout-attempt";
import "./billing.css";

type BillingTab = "plans" | "quota-packs" | "orders" | "invoices";
type StatusFilter = "all" | "PAID" | "PENDING" | "CANCELLED" | "EXPIRED";

type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  interval: string;
  features: unknown;
  productType?: "SUBSCRIPTION" | "QUOTA_PACK";
  monthlyQuota?: number;
  quotaAmount?: number;
  durationMonths?: number;
};

type Payment = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  expiresAt: string;
  paidAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
};

type Order = {
  id: string;
  orderNumber: string;
  planName: string;
  amount: number;
  currency: string;
  status: string;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  productType?: "SUBSCRIPTION" | "QUOTA_PACK";
  estimatedCycle?: {
    startsAt: string;
    endsAt: string;
  } | null;
  payment: Payment | null;
};

type CyclePreview = {
  startsAt: string;
  endsAt: string;
  actual: boolean;
};

type PaymentCheckout = {
  paymentId: string;
  orderId: string;
  amount: number;
  currency: string;
  qrImageUrl: string;
  receiverName: string | null;
  expiresAt: string;
};

type BarcodeDetectorResult = { rawValue: string };
type BarcodeDetectorLike = {
  detect(source: ImageBitmap): Promise<BarcodeDetectorResult[]>;
};
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;

type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: string;
};

type BillingDocumentInput = CheckoutDocumentInput;

function getCheckoutStorage(): SessionStorageLike | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function loadCheckoutAttempt(userId: string): CheckoutAttempt | null {
  return readCheckoutAttempt(getCheckoutStorage(), userId);
}

function persistCheckoutAttempt(attempt: CheckoutAttempt): void {
  saveCheckoutAttempt(getCheckoutStorage(), attempt);
}

function discardCheckoutAttempt(): void {
  clearCheckoutAttempt(getCheckoutStorage());
}

async function createCheckoutFingerprint(
  payload: CheckoutOrderRequest,
): Promise<string> {
  const serializedPayload = JSON.stringify(payload);
  const digest = await window.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(serializedPayload),
  );
  const fingerprint = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return fingerprint;
}

type BillingDocument = {
  id: string;
  documentType: string;
  documentNumber: string | null;
  revision: number;
  status: string;
  recipientEmail: string;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  pdfAvailable: boolean;
  order: {
    orderNumber: string;
    planName: string;
    amount: number;
    currency: string;
    status: string;
  };
};

type BillingDocumentDetail = BillingDocument & {
  issuedSnapshot: {
    document?: { number?: string; issuedAt?: string };
    issuer?: {
      legalName?: string;
      address?: string;
      taxId?: string;
    };
    buyer?: {
      name?: string;
      address?: string;
      email?: string;
      taxId?: string | null;
    };
    item?: { description?: string; totalAmount?: number; currency?: string };
    orderReference?: string;
    paymentReference?: string | null;
  } | null;
};

function subscribeToLocationSearch(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getLocationSearch() {
  return window.location.search;
}

function getServerLocationSearch() {
  return "";
}

function formatCurrency(amount: number, currency = "THB") {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatNumberForQuota(value: number) {
  return new Intl.NumberFormat("th-TH").format(value);
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(date));
}

function getStatusClass(status: string) {
  switch (status.toUpperCase()) {
    case "PAID":
      return "paid";
    case "PENDING":
      return "pending";
    case "CANCELLED":
    case "EXPIRED":
    case "FAILED":
    case "REFUNDED":
      return "cancelled";
    default:
      return "pending";
  }
}

function getStatusLabel(status: string) {
  switch (status.toUpperCase()) {
    case "PAID":
      return "ชำระแล้ว";
    case "PENDING":
      return "รอชำระเงิน";
    case "CANCELLED":
      return "ยกเลิก";
    case "EXPIRED":
      return "หมดอายุ";
    case "FAILED":
      return "ไม่สำเร็จ";
    case "REFUNDED":
      return "คืนเงินแล้ว";
    default:
      return "ไม่ทราบสถานะ";
  }
}

function getDocumentStatusLabel(status: string) {
  switch (status.toUpperCase()) {
    case "ISSUED":
      return "ออกเอกสารแล้ว";
    case "PENDING_REVIEW":
      return "รอตรวจสอบ";
    case "REQUESTED":
      return "รอชำระเงิน";
    case "CANCELLED":
      return "ยกเลิก";
    case "REJECTED":
      return "ไม่อนุมัติ";
    default:
      return "ไม่ทราบสถานะ";
  }
}

function getDocumentTypeLabel(documentType: string) {
  return documentType === "RECEIPT"
    ? "ใบเสร็จรับเงิน"
    : "เอกสารเดิม (ปิดใช้งาน)";
}

function getDisplayOrderStatus(order: Order, now: number) {
  if (order.status.toUpperCase() === "PENDING") {
    const expiresAt = Date.parse(order.expiresAt);

    if (!Number.isFinite(expiresAt) || expiresAt <= now) {
      return "EXPIRED";
    }
  }

  return order.status.toUpperCase();
}

function isOrderExpired(expiresAtValue: string) {
  const expiresAt = Date.parse(expiresAtValue);
  return !Number.isFinite(expiresAt) || expiresAt <= Date.now();
}

function getPlanFeatures(features: unknown): string[] {
  if (Array.isArray(features)) {
    return features.filter(
      (feature): feature is string => typeof feature === "string",
    );
  }

  if (typeof features === "string") {
    try {
      const parsed: unknown = JSON.parse(features);

      if (Array.isArray(parsed)) {
        return parsed.filter(
          (feature): feature is string => typeof feature === "string",
        );
      }
    } catch {
      return features.trim() ? [features] : [];
    }
  }

  return [];
}

export default function BillingPage() {
  const userId = useDashboardUserId();
  const [manualActiveTab, setManualActiveTab] = useState<BillingTab | null>(null);
  const locationSearch = useSyncExternalStore(
    subscribeToLocationSearch,
    getLocationSearch,
    getServerLocationSearch,
  );
  const requestedTab = new URLSearchParams(locationSearch).get("tab");
  const activeTab: BillingTab =
    manualActiveTab ?? (requestedTab === "quota-packs" ? "quota-packs" : "plans");
  const setActiveTab = setManualActiveTab;
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [currentTime, setCurrentTime] = useState(0);

  const [plans, setPlans] = useState<Plan[]>([]);
  const [quotaPacks, setQuotaPacks] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [documents, setDocuments] = useState<BillingDocument[]>([]);
  const [selectedDocument, setSelectedDocument] =
    useState<BillingDocumentDetail | null>(null);
  const [orderDraftPlan, setOrderDraftPlan] = useState<Plan | null>(null);
  const [documentInput, setDocumentInput] = useState<BillingDocumentInput>({
    documentType: "RECEIPT",
    buyerType: "INDIVIDUAL",
    buyerName: "",
    buyerEmail: "",
    buyerAddress: "",
    taxId: "",
    branchCode: "00000",
  });
  const [checkout, setCheckout] = useState<PaymentCheckout | null>(null);
  const [cyclePreview, setCyclePreview] = useState<CyclePreview | null>(null);
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const [verifyingSlip, setVerifyingSlip] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");

  const [plansLoading, setPlansLoading] = useState(true);
  const [quotaPacksLoading, setQuotaPacksLoading] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentDetailLoading, setDocumentDetailLoading] = useState(false);
  const [creatingPlanCode, setCreatingPlanCode] = useState<string | null>(null);
  const [openingPaymentFor, setOpeningPaymentFor] = useState<string | null>(null);

  const [plansError, setPlansError] = useState("");
  const [quotaPacksError, setQuotaPacksError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [documentsError, setDocumentsError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [checkoutAttempt, setCheckoutAttempt] =
    useState<CheckoutAttempt | null>(() => loadCheckoutAttempt(userId));

  const rememberCheckoutAttempt = useCallback(
    (attempt: CheckoutAttempt) => {
      if (attempt.userId !== userId) {
        return;
      }

      persistCheckoutAttempt(attempt);
      setCheckoutAttempt(attempt);
    },
    [userId],
  );

  const forgetCheckoutAttempt = useCallback(() => {
    discardCheckoutAttempt();
    setCheckoutAttempt(null);
  }, []);

  const loadPlans = useCallback(async () => {
    setPlansLoading(true);
    setPlansError("");

    try {
      const response = await fetch("/api/billing/plans", {
        method: "GET",
        cache: "no-store",
      });

      const result = (await response.json()) as ApiResponse<Plan[]>;

      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "ไม่สามารถโหลดแพ็กเกจได้");
      }

      setPlans(result.data);
    } catch (error: unknown) {
      setPlansError(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะโหลดแพ็กเกจ",
      );
    } finally {
      setPlansLoading(false);
    }
  }, []);

  const loadQuotaPacks = useCallback(async () => {
    setQuotaPacksLoading(true);
    setQuotaPacksError("");

    try {
      const response = await fetch("/api/billing/quota-packs", {
        method: "GET",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResponse<Plan[]>;

      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "ไม่สามารถโหลดแพ็กเกจโควตาได้");
      }

      setQuotaPacks(result.data);
    } catch (error: unknown) {
      setQuotaPacksError(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะโหลดแพ็กเกจโควตา",
      );
    } finally {
      setQuotaPacksLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError("");

    try {
      const response = await fetch("/api/billing/orders", {
        method: "GET",
        cache: "no-store",
      });

      const result = (await response.json()) as ApiResponse<Order[]>;

      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "ไม่สามารถโหลดประวัติคำสั่งซื้อได้");
      }

      setOrders(result.data);
    } catch (error: unknown) {
      setOrdersError(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะโหลดประวัติคำสั่งซื้อ",
      );
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const loadDocuments = useCallback(async () => {
    setDocumentsLoading(true);
    setDocumentsError("");

    try {
      const response = await fetch("/api/billing/documents", {
        method: "GET",
        cache: "no-store",
      });
      const result = (await response.json()) as ApiResponse<BillingDocument[]>;

      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "ไม่สามารถโหลดประวัติเอกสารได้");
      }

      setDocuments(result.data);
    } catch (error: unknown) {
      setDocumentsError(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะโหลดประวัติเอกสาร",
      );
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  const openDocumentDetails = async (documentId: string) => {
    setDocumentDetailLoading(true);
    setDocumentsError("");

    try {
      const response = await fetch(
        `/api/billing/documents/${encodeURIComponent(documentId)}`,
        { method: "GET", cache: "no-store" },
      );
      const result =
        (await response.json()) as ApiResponse<BillingDocumentDetail>;

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "ไม่สามารถโหลดรายละเอียดเอกสารได้");
      }

      setSelectedDocument(result.data);
    } catch (error: unknown) {
      setDocumentsError(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะโหลดรายละเอียดเอกสาร",
      );
    } finally {
      setDocumentDetailLoading(false);
    }
  };

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now());
    updateCurrentTime();

    const timer = window.setInterval(updateCurrentTime, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Schedule requests outside the synchronous effect body.
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPlans();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadPlans]);

  useEffect(() => {
    if (activeTab !== "quota-packs") {
      return;
    }

    const timer = setTimeout(() => {
      void loadQuotaPacks();
    }, 0);

    return () => clearTimeout(timer);
  }, [activeTab, loadQuotaPacks]);

  useEffect(() => {
    if (activeTab !== "orders") {
      return;
    }

    const timer = setTimeout(() => {
      void loadOrders();
    }, 0);

    return () => clearTimeout(timer);
  }, [activeTab, loadOrders]);

  useEffect(() => {
    if (activeTab !== "invoices") {
      return;
    }

    const timer = setTimeout(() => {
      void loadDocuments();
    }, 0);

    return () => clearTimeout(timer);
  }, [activeTab, loadDocuments]);

  const requestPaymentForOrder = async (
    orderId: string,
    estimatedCycle: Order["estimatedCycle"],
    attempt: CheckoutAttempt | null,
  ) => {
    try {
      const response = await fetch("/api/billing/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const result = (await response.json()) as ApiResponse<PaymentCheckout>;

      if (
        !response.ok ||
        !result.success ||
        !result.data ||
        result.data.orderId !== orderId
      ) {
        throw new Error(
          result.error ||
            "สร้างคำสั่งซื้อแล้ว แต่ไม่สามารถสร้าง QR ชำระเงินได้ กรุณาเปิดรายการอีกครั้งหรือติดต่อผู้ดูแล",
        );
      }

      // A QR being returned only confirms that a payment is pending. Retain the
      // attempt so a reload can reopen the same payment instead of creating a
      // new order while the customer may still complete the payment.
      if (attempt?.orderId === orderId) {
        rememberCheckoutAttempt(markOrderCreated(attempt, orderId));
      }

      setCheckout(result.data);
      setCyclePreview(
        estimatedCycle ? { ...estimatedCycle, actual: false } : null,
      );
      setSlipFile(null);
      setPaymentError("");
      setPaymentMessage("");
    } catch (error) {
      if (attempt?.orderId === orderId) {
        rememberCheckoutAttempt(markPaymentUnknown(attempt));
      }

      await loadOrders();
      setActiveTab("orders");
      throw error;
    }
  };

  const replayOrderAttempt = async (attempt: CheckoutAttempt): Promise<Order> => {
    if (!attempt.orderRequest) {
      throw new Error("ไม่พบข้อมูลคำสั่งซื้อเดิมสำหรับกู้คืนรายการ");
    }

    const response = await fetch("/api/billing/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": attempt.idempotencyKey,
      },
      body: JSON.stringify(attempt.orderRequest),
    });
    const result = (await response.json()) as ApiResponse<Order>;

    if (!response.ok || !result.success || !result.data) {
      throw new Error(result.error || "ไม่สามารถสร้างคำสั่งซื้อได้");
    }

    rememberCheckoutAttempt(markOrderCreated(attempt, result.data.id));
    return result.data;
  };

  const resumeCheckoutAttempt = async () => {
    const attempt = loadCheckoutAttempt(userId);
    if (!attempt) {
      setActionMessage("ไม่พบรายการ Checkout ที่สามารถกู้คืนได้");
      setCheckoutAttempt(null);
      return;
    }

    setCreatingPlanCode("recovery");
    setActionMessage("");

    try {
      if (getCheckoutRecoveryAction(attempt) === "REPLAY_ORDER") {
        const order = await replayOrderAttempt(attempt);
        const paymentAttempt = markOrderCreated(attempt, order.id);
        rememberCheckoutAttempt(paymentAttempt);
        await requestPaymentForOrder(
          order.id,
          order.estimatedCycle,
          paymentAttempt,
        );
      } else if (attempt.orderId) {
        await requestPaymentForOrder(attempt.orderId, null, attempt);
      }

      setActionMessage("กู้คืนรายการ Checkout แล้ว กรุณาชำระเงินผ่าน QR Code");
      await loadOrders();
    } catch (error: unknown) {
      setActionMessage(
        error instanceof Error
          ? error.message
          : "ไม่สามารถกู้คืนรายการ Checkout ได้",
      );
    } finally {
      setCreatingPlanCode(null);
    }
  };

  const startNewPurchase = () => {
    if (!checkoutAttempt) return;

    if (
      !window.confirm(
        "มีรายการ Checkout ที่ยังดำเนินการต่อได้ ต้องการเริ่มรายการใหม่หรือไม่? รายการเดิมจะไม่ถูกยกเลิก",
      )
    ) {
      return;
    }

    forgetCheckoutAttempt();
    setActionMessage("เริ่มรายการใหม่ได้แล้ว รายการเดิมยังอยู่ในประวัติคำสั่งซื้อ");
  };

  const createOrder = async (
    plan: Plan,
    documentInputValue?: BillingDocumentInput,
  ) => {
    if (creatingPlanCode) {
      return;
    }

    if (plan.price <= 0) {
      if (plan.productType !== "SUBSCRIPTION" || plan.code !== "FREE") {
        setActionMessage("ไม่สามารถรับสิทธิ์สำหรับแพ็กเกจนี้ได้");
        return;
      }

      setCreatingPlanCode(plan.code);
      setActionMessage("");
      try {
        const response = await fetch("/api/billing/subscription", {
          method: "POST",
          cache: "no-store",
        });
        const result = (await response.json()) as ApiResponse<{
          startsAt: string;
          nextQuotaResetAt: string;
        }>;

        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.error || "ไม่สามารถรับสิทธิ์ FREE ได้");
        }

        setActionMessage(
          `รับสิทธิ์ FREE แล้ว เริ่ม ${formatDate(
            result.data.startsAt,
          )} · รอบโควตาถัดไป ${formatDate(result.data.nextQuotaResetAt)}`,
        );
      } catch (error: unknown) {
        setActionMessage(
          error instanceof Error
            ? error.message
            : "เกิดข้อผิดพลาดขณะรับสิทธิ์ FREE",
        );
      } finally {
        setCreatingPlanCode(null);
      }
      return;
    }

    if (!documentInputValue) {
      setDocumentInput({
        documentType: "RECEIPT",
        buyerType: "INDIVIDUAL",
        buyerName: "",
        buyerEmail: "",
        buyerAddress: "",
        taxId: "",
        branchCode: "00000",
      });
      setOrderDraftPlan(plan);
      return;
    }

    setCreatingPlanCode(plan.code);
    setActionMessage("");

    try {
      const orderRequestPayload: CheckoutOrderRequest = {
        planCode: plan.code,
        document: documentInputValue,
      };
      const fingerprint = await createCheckoutFingerprint(orderRequestPayload);
      const existingAttempt = loadCheckoutAttempt(userId);

      if (
        existingAttempt &&
        existingAttempt.fingerprint !== fingerprint &&
        !window.confirm(
          "มีรายการ Checkout เดิมที่ยังดำเนินการต่อได้ ต้องการเริ่มรายการใหม่หรือไม่? รายการเดิมจะไม่ถูกยกเลิก",
        )
      ) {
        return;
      }

      if (existingAttempt && existingAttempt.fingerprint !== fingerprint) {
        forgetCheckoutAttempt();
      }

      const attempt =
        existingAttempt && existingAttempt.fingerprint === fingerprint
          ? existingAttempt
          : createCheckoutAttempt({
              userId,
              fingerprint,
              idempotencyKey: window.crypto.randomUUID(),
              orderRequest: orderRequestPayload,
            });
      rememberCheckoutAttempt(attempt);

      if (attempt.orderId) {
        await requestPaymentForOrder(attempt.orderId, null, attempt);
        setOrderDraftPlan(null);
        return;
      }

      const order = await replayOrderAttempt(attempt);
      const paymentAttempt = markOrderCreated(attempt, order.id);
      rememberCheckoutAttempt(paymentAttempt);
      setOrderDraftPlan(null);

      await requestPaymentForOrder(
        order.id,
        order.estimatedCycle,
        paymentAttempt,
      );
      setActionMessage(
        `สร้างคำสั่งซื้อ ${order.orderNumber} แล้ว กรุณาชำระเงินผ่าน QR Code`,
      );

      await loadOrders();
    } catch (error: unknown) {
      setActionMessage(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะสร้างคำสั่งซื้อ",
      );
    } finally {
      setCreatingPlanCode(null);
    }
  };

  const openOrderPayment = async (order: Order) => {
    if (order.status.toUpperCase() !== "PENDING" || openingPaymentFor) return;

    if (isOrderExpired(order.expiresAt)) {
      setActionMessage("คำสั่งซื้อหมดอายุแล้ว กรุณาสร้างคำสั่งซื้อใหม่");
      return;
    }

    setOpeningPaymentFor(order.id);
    setActionMessage("");
    setPaymentError("");

    try {
      const attempt = loadCheckoutAttempt(userId);
      await requestPaymentForOrder(
        order.id,
        order.estimatedCycle,
        attempt?.orderId === order.id ? attempt : null,
      );
    } catch (error: unknown) {
      setActionMessage(
        error instanceof Error
          ? error.message
          : "ไม่สามารถเปิด QR ชำระเงินได้",
      );
    } finally {
      setOpeningPaymentFor(null);
    }
  };

  const closeCheckout = () => {
    setCheckout(null);
    setCyclePreview(null);
    setSlipFile(null);
    setPaymentError("");
    setPaymentMessage("");
  };

  const verifyUploadedSlip = async () => {
    if (!checkout || !slipFile || verifyingSlip) return;

    if (slipFile.size > 10 * 1024 * 1024) {
      setPaymentError("ไฟล์สลิปต้องมีขนาดไม่เกิน 10 MB");
      return;
    }

    const Detector = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;

    if (!Detector || typeof createImageBitmap !== "function") {
      setPaymentError(
        "เบราว์เซอร์นี้ยังไม่รองรับการอ่าน QR จากรูปภาพ กรุณาใช้ Chrome เวอร์ชันล่าสุด",
      );
      return;
    }

    setVerifyingSlip(true);
    setPaymentError("");
    setPaymentMessage("");

    let bitmap: ImageBitmap | null = null;

    try {
      bitmap = await createImageBitmap(slipFile);
      const detector = new Detector({ formats: ["qr_code"] });
      const codes = await detector.detect(bitmap);
      const qrCode = codes.find((code) => code.rawValue.trim())?.rawValue;

      if (!qrCode) {
        throw new Error(
          "ไม่พบ QR Code ในรูปสลิป กรุณาเลือกภาพสลิปที่เห็น QR Code ชัดเจน",
        );
      }

      const response = await fetch("/api/billing/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: checkout.paymentId,
          qrCode,
        }),
      });
      const result = (await response.json()) as ApiResponse<{
        status: string;
        orderStatus: string;
      }>;

      if (!response.ok || !result.success) {
        throw new Error(result.error || "ไม่สามารถยืนยันสลิปได้");
      }

      if (result.data?.status === "PAID" && result.data.orderStatus === "PAID") {
        forgetCheckoutAttempt();
      }

      let paymentMessage = "ตรวจสอบและยืนยันการชำระเงินสำเร็จแล้ว";
      if (cyclePreview) {
        try {
          const subscriptionResponse = await fetch(
            "/api/billing/subscription",
            {
              method: "GET",
              cache: "no-store",
            },
          );
          const subscriptionResult =
            (await subscriptionResponse.json()) as ApiResponse<{
              subscription: { startsAt: string; endsAt: string } | null;
            }>;
          const actualSubscription = subscriptionResult.data?.subscription;

          if (
            subscriptionResponse.ok &&
            subscriptionResult.success &&
            actualSubscription
          ) {
            setCyclePreview({
              startsAt: actualSubscription.startsAt,
              endsAt: actualSubscription.endsAt,
              actual: true,
            });
            paymentMessage = `ชำระเงินสำเร็จ · รอบจริง ${formatDate(
              actualSubscription.startsAt,
            )} ถึง ${formatDate(actualSubscription.endsAt)}`;
          } else {
            console.error(
              "Payment was verified, but the actual subscription cycle could not be loaded.",
              subscriptionResult.error,
            );
          }
        } catch (subscriptionError: unknown) {
          console.error(
            "Payment was verified, but the actual subscription cycle could not be loaded.",
            subscriptionError,
          );
        }
      }

      setPaymentMessage(paymentMessage);
      setActionMessage("ชำระเงินสำเร็จ ระบบกำลังอัปเดตสถานะคำสั่งซื้อ");
      await loadOrders();
      setActiveTab("orders");
      setTimeout(() => {
        setCheckout(null);
        setCyclePreview(null);
        setSlipFile(null);
        setPaymentMessage("");
      }, 1800);
    } catch (error: unknown) {
      setPaymentError(
        error instanceof Error
          ? error.message
          : "เกิดข้อผิดพลาดขณะตรวจสอบสลิป",
      );
    } finally {
      bitmap?.close();
      setVerifyingSlip(false);
    }
  };

  const filteredOrders = orders.filter((order) => {
    const displayStatus = getDisplayOrderStatus(order, currentTime);
    return statusFilter === "all" || displayStatus === statusFilter;
  });

  const paidTotal = orders
    .filter((order) => order.status.toUpperCase() === "PAID")
    .reduce((total, order) => total + order.amount, 0);

  const pendingTotal = orders
    .filter(
      (order) => getDisplayOrderStatus(order, currentTime) === "PENDING",
    )
    .reduce((total, order) => total + order.amount, 0);

  return (
    <div className="vq-billing">
      {orderDraftPlan ? (
        <div className="vq-billing-checkout-overlay">
          <form
            className="vq-billing-checkout vq-billing-document-form"
            aria-labelledby="vq-billing-document-form-title"
            onSubmit={(event) => {
              event.preventDefault();
              void createOrder(orderDraftPlan, documentInput);
            }}
          >
            <button
              type="button"
              className="vq-billing-checkout-close"
              aria-label="ปิดแบบฟอร์มเอกสาร"
              onClick={() => setOrderDraftPlan(null)}
              disabled={creatingPlanCode !== null}
            >
              ×
            </button>
            <div className="vq-billing-checkout-eyebrow">PURCHASE DETAILS</div>
            <h2 id="vq-billing-document-form-title">ข้อมูลสำหรับใบเสร็จรับเงิน</h2>
            <p className="vq-billing-checkout-description">
              {orderDraftPlan.name} ·{" "}
              {formatCurrency(orderDraftPlan.price, orderDraftPlan.currency)}
              <br />
              ข้อมูลนี้จะถูกบันทึกกับคำสั่งซื้อก่อนสร้าง QR
            </p>

            <label className="vq-billing-document-field">
              <span>ประเภทผู้ซื้อ</span>
              <select
                value={documentInput.buyerType}
                onChange={(event) =>
                  setDocumentInput((current) => ({
                    ...current,
                    buyerType:
                      event.target.value === "COMPANY"
                        ? "COMPANY"
                        : "INDIVIDUAL",
                    taxId: "",
                    branchCode: "00000",
                  }))
                }
              >
                <option value="INDIVIDUAL">บุคคลธรรมดา</option>
                <option value="COMPANY">นิติบุคคล</option>
              </select>
            </label>

            <label className="vq-billing-document-field">
              <span>
                {documentInput.buyerType === "COMPANY"
                  ? "ชื่อบริษัท"
                  : "ชื่อผู้ซื้อ"}
              </span>
              <input
                required
                maxLength={200}
                autoComplete="name"
                value={documentInput.buyerName}
                onChange={(event) =>
                  setDocumentInput((current) => ({
                    ...current,
                    buyerName: event.target.value,
                  }))
                }
              />
            </label>

            <label className="vq-billing-document-field">
              <span>อีเมลสำหรับรับเอกสาร</span>
              <input
                required
                type="email"
                maxLength={254}
                autoComplete="email"
                value={documentInput.buyerEmail}
                onChange={(event) =>
                  setDocumentInput((current) => ({
                    ...current,
                    buyerEmail: event.target.value,
                  }))
                }
              />
            </label>

            {documentInput.buyerType === "COMPANY" ? (
              <>
                <label className="vq-billing-document-field">
                  <span>เลขประจำตัวผู้เสียภาษี (13 หลัก)</span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={13}
                    value={documentInput.taxId}
                    onChange={(event) =>
                      setDocumentInput((current) => ({
                        ...current,
                        taxId: event.target.value.replace(/\D/g, "").slice(0, 13),
                      }))
                    }
                  />
                </label>
                <label className="vq-billing-document-field">
                  <span>รหัสสาขา (สำนักงานใหญ่ใช้ 00000)</span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={5}
                    value={documentInput.branchCode}
                    onChange={(event) =>
                      setDocumentInput((current) => ({
                        ...current,
                        branchCode: event.target.value.replace(/\D/g, "").slice(0, 5),
                      }))
                    }
                  />
                </label>
              </>
            ) : (
              <label className="vq-billing-document-field">
                <span>เลขประจำตัวผู้เสียภาษี (ถ้ามี)</span>
                <input
                  inputMode="numeric"
                  maxLength={13}
                  value={documentInput.taxId}
                  onChange={(event) =>
                    setDocumentInput((current) => ({
                      ...current,
                      taxId: event.target.value.replace(/\D/g, "").slice(0, 13),
                    }))
                  }
                />
              </label>
            )}

            <label className="vq-billing-document-field">
              <span>ที่อยู่</span>
              <textarea
                required
                maxLength={300}
                rows={3}
                autoComplete="street-address"
                value={documentInput.buyerAddress}
                onChange={(event) =>
                  setDocumentInput((current) => ({
                    ...current,
                    buyerAddress: event.target.value,
                  }))
                }
              />
            </label>

            <div className="vq-billing-document-notice">
              <strong>ประเภทเอกสาร</strong>
              <span>ใบเสร็จรับเงิน</span>
              <small>
                ปัจจุบันบริษัทไม่ได้จดทะเบียนภาษีมูลค่าเพิ่ม
                จึงยังไม่สามารถออกใบกำกับภาษีได้
              </small>
              <small>บิลเงินสดยังไม่เปิดใช้ระหว่างรอการยืนยันจากฝ่ายบัญชี</small>
            </div>

            <button
              type="submit"
              className="vq-billing-plan-button is-featured vq-billing-verify-button"
              disabled={creatingPlanCode !== null}
            >
              {creatingPlanCode
                ? "กำลังสร้างคำสั่งซื้อ..."
                : "ดำเนินการไปยัง QR ชำระเงิน"}
            </button>
          </form>
        </div>
      ) : null}
      <section className="vq-billing-heading">
        <div>
          <div className="vq-billing-eyebrow">
            <span />
            CREATOR WORKSPACE / PLANS & BILLING
          </div>

          <h1>แพ็กเกจและบิล</h1>

          <p>
            จัดการแพ็กเกจ ตรวจสอบประวัติคำสั่งซื้อ
            และดูข้อมูลเอกสารทางบัญชี
          </p>
        </div>

        <span className="vq-billing-demo-badge">
          <span />
          เชื่อมต่อ API บางส่วน
        </span>
      </section>

      <section className="vq-billing-notice">
        <span className="vq-billing-notice-icon">i</span>

        <div>
          <strong>โปรดทดสอบการชำระเงินก่อนเปิดรับเงินจริง</strong>
          <p>
            หน้านี้เชื่อมการสร้าง QR และตรวจสอบสลิปผ่าน API แล้ว
            แต่ต้องทดสอบกับการตั้งค่า Slip2Go และบัญชี PromptPay จริงก่อนเปิดใช้งานจริง
            ใบเสร็จจะแสดงเมื่อระบบยืนยันการชำระเงินและข้อมูลบริษัทพร้อมออกเอกสาร
          </p>
        </div>
      </section>

      {actionMessage ? (
        <section className="vq-billing-notice" role="status">
          <span className="vq-billing-notice-icon">i</span>

          <div>
            <strong>ผลการดำเนินการ</strong>
            <p>{actionMessage}</p>
          </div>
        </section>
      ) : null}

      <section className="vq-billing-summary">
        <article className="vq-billing-summary-card">
          <span className="vq-billing-summary-icon is-blue">◇</span>

          <div>
            <span>แพ็กเกจที่เปิดขาย</span>
            <strong>{plansLoading ? "กำลังโหลด..." : plans.length}</strong>
            <small>แพ็กเกจที่ API ส่งกลับมา</small>
          </div>
        </article>

        <article className="vq-billing-summary-card">
          <span className="vq-billing-summary-icon is-cyan">฿</span>

          <div>
            <span>ยอดคำสั่งซื้อที่ชำระแล้ว</span>
            <strong>{formatCurrency(paidTotal)}</strong>
            <small>รวมเฉพาะ Order สถานะ PAID</small>
          </div>
        </article>

        <article className="vq-billing-summary-card">
          <span className="vq-billing-summary-icon is-pink">◷</span>

          <div>
            <span>ยอดคำสั่งซื้อที่รอชำระ</span>
            <strong>{formatCurrency(pendingTotal)}</strong>
            <small>ไม่ใช่ยอดรับเงินจริง</small>
          </div>
        </article>
      </section>

      {checkout ? (
        <div
          className="vq-billing-checkout-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !verifyingSlip) {
              closeCheckout();
            }
          }}
        >
          <section
            className="vq-billing-checkout"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vq-billing-checkout-title"
          >
            <button
              type="button"
              className="vq-billing-checkout-close"
              aria-label="ปิดหน้าชำระเงิน"
              onClick={closeCheckout}
              disabled={verifyingSlip}
            >
              ×
            </button>

            <div className="vq-billing-checkout-eyebrow">SECURE CHECKOUT</div>
            <h2 id="vq-billing-checkout-title">ชำระเงินผ่าน PromptPay</h2>
            <p className="vq-billing-checkout-description">
              สแกน QR Code ด้วยแอปธนาคาร แล้วอัปโหลดรูปสลิปเพื่อให้ระบบตรวจสอบ
            </p>

            <div className="vq-billing-checkout-qr">
              <Image
                src={checkout.qrImageUrl}
                alt="QR Code สำหรับชำระเงิน"
                width={280}
                height={280}
                unoptimized
                priority
              />
            </div>

            <div className="vq-billing-checkout-details">
              <span>ยอดชำระ</span>
              <strong>{formatCurrency(checkout.amount, checkout.currency)}</strong>
              <span>บัญชีผู้รับ</span>
              <strong>{checkout.receiverName || "PromptPay"}</strong>
              <span>หมดอายุ</span>
              <strong>{formatDate(checkout.expiresAt)}</strong>
              {cyclePreview ? (
                <>
                  <span>
                    {cyclePreview.actual
                      ? "รอบที่ยืนยันแล้ว"
                      : "รอบที่คาดการณ์"}
                  </span>
                  <strong>
                    {formatDate(cyclePreview.startsAt)}
                    <br />
                    ถึง {formatDate(cyclePreview.endsAt)}
                  </strong>
                </>
              ) : null}
            </div>

            <label className="vq-billing-slip-upload">
              <span>อัปโหลดรูปสลิปหลังโอนเงิน</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  setSlipFile(event.target.files?.[0] ?? null);
                  setPaymentError("");
                  setPaymentMessage("");
                }}
                disabled={verifyingSlip}
              />
              <small>
                ระบบจะอ่าน QR จากภาพในเบราว์เซอร์ก่อนส่งข้อมูล QR ไปตรวจสอบ
                รองรับ PNG, JPG และ WEBP ขนาดไม่เกิน 10 MB
              </small>
            </label>

            {paymentError ? (
              <p className="vq-billing-checkout-error" role="alert">
                {paymentError}
              </p>
            ) : null}
            {paymentMessage ? (
              <p className="vq-billing-checkout-success" role="status">
                {paymentMessage}
              </p>
            ) : null}

            <button
              type="button"
              className="vq-billing-plan-button is-featured vq-billing-verify-button"
              onClick={() => void verifyUploadedSlip()}
              disabled={!slipFile || verifyingSlip}
            >
              {verifyingSlip ? "กำลังตรวจสอบสลิป..." : "ตรวจสอบสลิป"}
            </button>

            <small className="vq-billing-checkout-note">
              อย่าปิดหน้านี้ก่อนอัปโหลดสลิป หากรายการหมดอายุหรือมีปัญหา
              โปรดตรวจสอบประวัติคำสั่งซื้อก่อนชำระซ้ำ
            </small>
          </section>
        </div>
      ) : null}

      <section className="vq-billing-panel">
        <div
          className="vq-billing-tabs"
          role="tablist"
          aria-label="ส่วนแพ็กเกจและบิล"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "plans"}
            className={activeTab === "plans" ? "is-active" : ""}
            onClick={() => setActiveTab("plans")}
          >
            <span>◇</span>
            แพ็กเกจ
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "quota-packs"}
            className={activeTab === "quota-packs" ? "is-active" : ""}
            onClick={() => setActiveTab("quota-packs")}
          >
            <span>＋</span>
            โควตาเพิ่มเติม
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "orders"}
            className={activeTab === "orders" ? "is-active" : ""}
            onClick={() => setActiveTab("orders")}
          >
            <span>▤</span>
            ประวัติคำสั่งซื้อ
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "invoices"}
            className={activeTab === "invoices" ? "is-active" : ""}
            onClick={() => setActiveTab("invoices")}
          >
            <span>▧</span>
            เอกสารการชำระเงิน
          </button>
        </div>

        {checkoutAttempt ? (
          <div className="vq-billing-empty" role="status">
            <p>
              พบรายการ Checkout ที่ยังดำเนินการต่อได้ ระบบจะใช้คำสั่งซื้อเดิม
              เพื่อไม่สร้างรายการซ้ำ
            </p>
            <div className="vq-billing-actions">
              <button
                type="button"
                className="vq-billing-plan-button is-featured"
                onClick={() => void resumeCheckoutAttempt()}
                disabled={creatingPlanCode !== null || openingPaymentFor !== null}
              >
                {creatingPlanCode === "recovery"
                  ? "กำลังกู้คืนรายการ..."
                  : "ดำเนินการ Checkout ต่อ"}
              </button>
              <button
                type="button"
                className="vq-billing-plan-button"
                onClick={startNewPurchase}
                disabled={creatingPlanCode !== null || openingPaymentFor !== null}
              >
                เริ่มรายการใหม่
              </button>
            </div>
          </div>
        ) : null}

        {activeTab === "plans" ? (
          <div className="vq-billing-plans">
            <div className="vq-billing-section-heading">
              <div>
                <h2>เลือกแพ็กเกจที่เหมาะกับคุณ</h2>
                <p>
                  ราคาและสิทธิประโยชน์โหลดจาก API
                  โดยเซิร์ฟเวอร์เป็นผู้กำหนดราคาคำสั่งซื้อ
                </p>
              </div>
            </div>

            {plansLoading ? (
              <div className="vq-billing-empty">กำลังโหลดแพ็กเกจ...</div>
            ) : plansError ? (
              <div className="vq-billing-empty" role="alert">
                <p>{plansError}</p>

                <button
                  type="button"
                  className="vq-billing-plan-button"
                  onClick={() => void loadPlans()}
                >
                  ลองโหลดอีกครั้ง
                </button>
              </div>
            ) : plans.length === 0 ? (
              <div className="vq-billing-empty">
                ยังไม่มีแพ็กเกจที่เปิดให้บริการ
              </div>
            ) : (
              <div className="vq-billing-plan-grid">
                {plans.map((plan, index) => {
                  const features = getPlanFeatures(plan.features);
                  const featured =
                    index === plans.length - 1 && plans.length > 1;
                  const busy = creatingPlanCode === plan.code;

                  return (
                    <article
                      key={plan.id}
                      className={[
                        "vq-billing-plan-card",
                        featured ? "is-featured" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {featured ? (
                        <span className="vq-billing-plan-featured">
                          แพ็กเกจแนะนำ
                        </span>
                      ) : null}

                      <div className="vq-billing-plan-title">
                        <span className="vq-billing-plan-icon">
                          {index === 0 ? "◈" : featured ? "✧" : "✦"}
                        </span>

                        <h3>{plan.name}</h3>
                      </div>

                      <p className="vq-billing-plan-subtitle">
                        {plan.description || "แพ็กเกจสำหรับครีเอเตอร์"}
                      </p>

                      <div className="vq-billing-plan-price">
                        <strong>
                          {formatCurrency(plan.price, plan.currency)}
                        </strong>

                        <span>
                          {plan.price === 0
                            ? "ฟรี"
                            : plan.interval === "month"
                              ? "/ เดือน"
                              : plan.interval === "year"
                                ? "/ ปี"
                                : ""}
                        </span>
                      </div>

                      <div className="vq-billing-plan-divider" />

                      <p className="vq-billing-feature-heading">
                        สิทธิประโยชน์
                      </p>

                      <ul className="vq-billing-feature-list">
                        {features.length > 0 ? (
                          features.map((feature) => (
                            <li key={feature}>
                              <span>✓</span>
                              {feature}
                            </li>
                          ))
                        ) : (
                          <li>
                            <span>✓</span>
                            ดูรายละเอียดสิทธิประโยชน์ในแพ็กเกจ
                          </li>
                        )}
                      </ul>

                      <button
                        type="button"
                        className={[
                          "vq-billing-plan-button",
                          featured ? "is-featured" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        disabled={creatingPlanCode !== null}
                        onClick={() => void createOrder(plan)}
                      >
                        {busy
                          ? plan.price === 0
                            ? "กำลังรับสิทธิ์..."
                            : "กำลังสร้างคำสั่งซื้อ..."
                          : plan.price === 0
                            ? "กดรับสิทธิ์ FREE"
                            : "เลือกแพ็กเกจ"}
                      </button>

                      <small className="vq-billing-plan-footnote">
                        {plan.price === 0
                          ? "ต้องกดรับเพื่อเริ่มรอบโควตา FREE"
                          : "ก่อนสร้าง Order และ QR ระบบจะขอข้อมูลสำหรับใบเสร็จรับเงิน"}
                      </small>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "quota-packs" ? (
          <div className="vq-billing-plans">
            <div className="vq-billing-section-heading">
              <div>
                <h2>ซื้อโควตาตรวจสลิปเพิ่มเติม</h2>
                <p>
                  โควตาที่ซื้อเพิ่มจะสะสมได้ ไม่มีวันหมดอายุ และจะถูกใช้หลังโควตารายเดือน
                </p>
              </div>
            </div>

            {quotaPacksLoading ? (
              <div className="vq-billing-empty">กำลังโหลดแพ็กเกจโควตา...</div>
            ) : quotaPacksError ? (
              <div className="vq-billing-empty" role="alert">
                <p>{quotaPacksError}</p>
                <button
                  type="button"
                  className="vq-billing-plan-button"
                  onClick={() => void loadQuotaPacks()}
                >
                  ลองโหลดอีกครั้ง
                </button>
              </div>
            ) : quotaPacks.length === 0 ? (
              <div className="vq-billing-empty">
                ยังไม่มีแพ็กเกจโควตาที่เปิดให้บริการ
              </div>
            ) : (
              <div className="vq-billing-plan-grid">
                {quotaPacks.map((pack) => {
                  const busy = creatingPlanCode === pack.code;
                  const features = getPlanFeatures(pack.features);

                  return (
                    <article key={pack.id} className="vq-billing-plan-card">
                      <div className="vq-billing-plan-title">
                        <span className="vq-billing-plan-icon">＋</span>
                        <h3>{pack.name}</h3>
                      </div>

                      <p className="vq-billing-plan-subtitle">
                        {pack.description || "โควตาตรวจสลิปอัตโนมัติเพิ่มเติม"}
                      </p>

                      <div className="vq-billing-plan-price">
                        <strong>{formatCurrency(pack.price, pack.currency)}</strong>
                        <span>ซื้อครั้งเดียว</span>
                      </div>

                      <div className="vq-billing-plan-divider" />

                      <p className="vq-billing-feature-heading">
                        {formatCurrency(pack.price, pack.currency)} ต่อ {formatNumberForQuota(pack.quotaAmount ?? 0)} ครั้ง
                      </p>

                      <ul className="vq-billing-feature-list">
                        <li>
                          <span>✓</span>
                          โควตา {formatNumberForQuota(pack.quotaAmount ?? 0)} ครั้ง
                        </li>
                        <li>
                          <span>✓</span>
                          ไม่มีวันหมดอายุ
                        </li>
                        {features.map((feature) => (
                          <li key={feature}>
                            <span>✓</span>
                            {feature}
                          </li>
                        ))}
                      </ul>

                      <button
                        type="button"
                        className="vq-billing-plan-button"
                        disabled={creatingPlanCode !== null}
                        onClick={() => void createOrder(pack)}
                      >
                        {busy ? "กำลังสร้างคำสั่งซื้อ..." : "ซื้อโควตานี้"}
                      </button>

                      <small className="vq-billing-plan-footnote">
                        การเลือกแพ็กเกจจะสร้าง Order เท่านั้น
                      </small>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "orders" ? (
          <div className="vq-billing-records">
            <div className="vq-billing-section-heading vq-billing-records-heading">
              <div>
                <h2>ประวัติคำสั่งซื้อ</h2>
                <p>รายการคำสั่งซื้อจากบัญชีของคุณ</p>
              </div>

              <label className="vq-billing-status-filter">
                <span>สถานะ</span>

                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as StatusFilter)
                  }
                >
                  <option value="all">ทั้งหมด</option>
                  <option value="PAID">ชำระแล้ว</option>
                  <option value="PENDING">รอชำระเงิน</option>
                  <option value="CANCELLED">ยกเลิก</option>
                  <option value="EXPIRED">หมดอายุ</option>
                </select>
              </label>
            </div>

            {ordersLoading ? (
              <div className="vq-billing-empty">
                กำลังโหลดคำสั่งซื้อ...
              </div>
            ) : ordersError ? (
              <div className="vq-billing-empty" role="alert">
                <p>{ordersError}</p>

                <button
                  type="button"
                  className="vq-billing-plan-button"
                  onClick={() => void loadOrders()}
                >
                  ลองโหลดอีกครั้ง
                </button>
              </div>
            ) : (
              <div className="vq-billing-table-wrap">
                <table className="vq-billing-table">
                  <thead>
                    <tr>
                      <th>คำสั่งซื้อ</th>
                      <th>แพ็กเกจ</th>
                      <th>วันที่</th>
                      <th>ยอดรวม</th>
                      <th>สถานะ</th>
                      <th>จัดการ</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredOrders.map((order) => {
                      const displayStatus = getDisplayOrderStatus(order, currentTime);

                      return (
                        <tr key={order.id}>
                          <td>
                            <strong>{order.orderNumber}</strong>
                            <small>
                              {order.payment?.id || "ยังไม่มีรายการชำระเงิน"}
                            </small>
                          </td>

                          <td>{order.planName}</td>
                          <td>{formatDate(order.createdAt)}</td>

                          <td>
                            <strong className="vq-billing-table-amount">
                              {formatCurrency(order.amount, order.currency)}
                            </strong>
                          </td>

                          <td>
                            <span
                              className={`vq-billing-status is-${getStatusClass(displayStatus)}`}
                            >
                              {getStatusLabel(displayStatus)}
                            </span>
                          </td>
                          <td>
                            {displayStatus === "PENDING" ? (
                              <button
                                type="button"
                                className="vq-billing-order-action"
                                onClick={() => void openOrderPayment(order)}
                                disabled={openingPaymentFor !== null}
                              >
                                {openingPaymentFor === order.id
                                  ? "กำลังเปิด..."
                                  : "ชำระเงินต่อ"}
                              </button>
                            ) : displayStatus === "PAID" ? (
                              <span className="vq-billing-order-complete">สำเร็จ</span>
                            ) : (
                              <span className="vq-billing-order-unavailable">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {filteredOrders.length === 0 ? (
                  <div className="vq-billing-empty">
                    ไม่พบคำสั่งซื้อในสถานะนี้
                  </div>
                ) : null}

                <div className="vq-billing-section-heading">
                  <button
                    type="button"
                    className="vq-billing-plan-button"
                    onClick={() => void loadOrders()}
                    disabled={ordersLoading}
                  >
                    รีเฟรชประวัติคำสั่งซื้อ
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "invoices" ? (
          <div className="vq-billing-records">
            <div className="vq-billing-section-heading">
              <div>
                <h2>ประวัติเอกสารการชำระเงิน</h2>
                <p>
                  เอกสารจะแสดงตามคำสั่งซื้อของบัญชีนี้เท่านั้น
                </p>
              </div>
              <button
                type="button"
                className="vq-billing-plan-button"
                onClick={() => void loadDocuments()}
                disabled={documentsLoading}
              >
                {documentsLoading ? "กำลังโหลด..." : "รีเฟรชเอกสาร"}
              </button>
            </div>

            {documentsError ? (
              <div className="vq-billing-empty" role="alert">
                {documentsError}
              </div>
            ) : null}
            {documentsLoading ? (
              <div className="vq-billing-empty">กำลังโหลดประวัติเอกสาร...</div>
            ) : documents.length === 0 && !documentsError ? (
              <div className="vq-billing-empty">
                ยังไม่มีเอกสาร เอกสารจะถูกพิจารณาหลังยืนยันการชำระเงิน
              </div>
            ) : null}
            {documents.length > 0 ? (
              <div className="vq-billing-table-wrap">
                <table className="vq-billing-table">
                  <thead>
                    <tr>
                      <th>เอกสาร / Order</th>
                      <th>รายการ</th>
                      <th>จำนวนเงิน</th>
                      <th>สถานะ</th>
                      <th>วันที่ออก</th>
                      <th>การดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((document) => (
                      <tr key={document.id}>
                        <td>
                          <strong>
                            {document.documentNumber ?? "ยังไม่ออกเลขที่"}
                          </strong>
                          <small>
                            {getDocumentTypeLabel(document.documentType)} ·{" "}
                            {document.order.orderNumber} · Rev. {document.revision}
                          </small>
                        </td>
                        <td>{document.order.planName}</td>
                        <td className="vq-billing-table-amount">
                          {formatCurrency(
                            document.order.amount,
                            document.order.currency,
                          )}
                        </td>
                        <td>
                          <span
                            className={`vq-billing-status is-${getStatusClass(document.status)}`}
                          >
                            {getDocumentStatusLabel(document.status)}
                          </span>
                        </td>
                        <td>
                          {document.issuedAt
                            ? formatDate(document.issuedAt)
                            : "—"}
                        </td>
                        <td>
                          <div className="vq-billing-document-actions">
                            <button
                              type="button"
                              className="vq-billing-order-action"
                              onClick={() =>
                                void openDocumentDetails(document.id)
                              }
                              disabled={documentDetailLoading}
                            >
                              ดูรายละเอียด
                            </button>
                            {document.pdfAvailable ? (
                              <a
                                className="vq-billing-order-action"
                                href={`/api/billing/documents/${encodeURIComponent(document.id)}/pdf`}
                              >
                                ดาวน์โหลด PDF
                              </a>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="vq-billing-panel-footer">
          <span>VEQARI DONATE V.1</span>
          <span>ข้อมูลแพ็กเกจและ Order มาจาก API</span>
        </div>
      </section>

      {selectedDocument ? (
        <div className="vq-billing-checkout-overlay">
          <section
            className="vq-billing-checkout vq-billing-document-detail"
            aria-labelledby="vq-billing-document-detail-title"
          >
            <button
              type="button"
              className="vq-billing-checkout-close"
              aria-label="ปิดรายละเอียดเอกสาร"
              onClick={() => setSelectedDocument(null)}
            >
              ×
            </button>
            <div className="vq-billing-checkout-eyebrow">PAYMENT DOCUMENT</div>
            <h2 id="vq-billing-document-detail-title">
              {selectedDocument.documentNumber ?? "รายละเอียดเอกสาร"}
            </h2>
            <div className="vq-billing-checkout-details">
              <span>ประเภท</span>
              <strong>
                {getDocumentTypeLabel(selectedDocument.documentType)}
              </strong>
              <span>สถานะ</span>
              <strong>{getDocumentStatusLabel(selectedDocument.status)}</strong>
              <span>รายการ</span>
              <strong>{selectedDocument.order.planName}</strong>
              <span>จำนวนเงิน</span>
              <strong>
                {formatCurrency(
                  selectedDocument.order.amount,
                  selectedDocument.order.currency,
                )}
              </strong>
              <span>Order Reference</span>
              <strong>{selectedDocument.order.orderNumber}</strong>
              {selectedDocument.issuedSnapshot?.buyer?.name ? (
                <>
                  <span>ผู้ซื้อ</span>
                  <strong>{selectedDocument.issuedSnapshot.buyer.name}</strong>
                </>
              ) : null}
              {selectedDocument.issuedSnapshot?.buyer?.address ? (
                <>
                  <span>ที่อยู่ผู้ซื้อ</span>
                  <strong>
                    {selectedDocument.issuedSnapshot.buyer.address}
                  </strong>
                </>
              ) : null}
              {selectedDocument.issuedSnapshot?.buyer?.email ? (
                <>
                  <span>อีเมลผู้ซื้อ</span>
                  <strong>{selectedDocument.issuedSnapshot.buyer.email}</strong>
                </>
              ) : null}
              {selectedDocument.issuedSnapshot?.buyer?.taxId ? (
                <>
                  <span>เลขประจำตัวผู้เสียภาษีผู้ซื้อ</span>
                  <strong>{selectedDocument.issuedSnapshot.buyer.taxId}</strong>
                </>
              ) : null}
              {selectedDocument.issuedSnapshot?.issuer?.legalName ? (
                <>
                  <span>ผู้ออกเอกสาร</span>
                  <strong>
                    {selectedDocument.issuedSnapshot.issuer.legalName}
                  </strong>
                </>
              ) : null}
              {selectedDocument.issuedSnapshot?.paymentReference ? (
                <>
                  <span>Payment Reference</span>
                  <strong>
                    {selectedDocument.issuedSnapshot.paymentReference}
                  </strong>
                </>
              ) : null}
              {selectedDocument.issuedSnapshot?.document?.issuedAt ? (
                <>
                  <span>วันที่ออกเอกสาร</span>
                  <strong>
                    {formatDate(
                      selectedDocument.issuedSnapshot.document.issuedAt,
                    )}
                  </strong>
                </>
              ) : null}
            </div>
            {selectedDocument.pdfAvailable ? (
              <a
                className="vq-billing-plan-button is-featured vq-billing-verify-button"
                href={`/api/billing/documents/${encodeURIComponent(selectedDocument.id)}/pdf`}
              >
                ดาวน์โหลดใบเสร็จรับเงิน PDF
              </a>
            ) : selectedDocument.status === "ISSUED" &&
              selectedDocument.documentType === "RECEIPT" ? (
              <p className="vq-billing-checkout-note">
                เอกสารนี้ออกก่อนระบบจัดเก็บ Snapshot
                จึงไม่สามารถสร้าง PDF ที่ยืนยันข้อมูลได้
              </p>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
