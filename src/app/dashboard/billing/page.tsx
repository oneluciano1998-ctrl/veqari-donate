
"use client";

import { useCallback, useEffect, useState } from "react";
import "./billing.css";

type BillingTab = "plans" | "orders" | "invoices";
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
  payment: Payment | null;
};

type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: string;
};

function formatCurrency(amount: number, currency = "THB") {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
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
  const [activeTab, setActiveTab] = useState<BillingTab>("plans");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [plans, setPlans] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [plansLoading, setPlansLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [creatingPlanCode, setCreatingPlanCode] = useState<string | null>(null);

  const [plansError, setPlansError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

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

  // Schedule requests outside the synchronous effect body.
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPlans();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadPlans]);

  useEffect(() => {
    if (activeTab !== "orders") {
      return;
    }

    const timer = setTimeout(() => {
      void loadOrders();
    }, 0);

    return () => clearTimeout(timer);
  }, [activeTab, loadOrders]);

  const createOrder = async (plan: Plan) => {
    if (creatingPlanCode) {
      return;
    }

    if (plan.price <= 0) {
      setActionMessage(
        "แพ็กเกจนี้ไม่มีค่าใช้จ่าย ไม่จำเป็นต้องสร้างคำสั่งซื้อ",
      );
      return;
    }

    const confirmed = window.confirm(
      `ยืนยันสร้างคำสั่งซื้อแพ็กเกจ ${plan.name} ราคา ${formatCurrency(
        plan.price,
        plan.currency,
      )} หรือไม่?`,
    );

    if (!confirmed) {
      return;
    }

    setCreatingPlanCode(plan.code);
    setActionMessage("");

    try {
      const response = await fetch("/api/billing/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          planCode: plan.code,
        }),
      });

      const result = (await response.json()) as ApiResponse<Order>;

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "ไม่สามารถสร้างคำสั่งซื้อได้");
      }

      setActionMessage(
        `สร้างคำสั่งซื้อ ${result.data.orderNumber} แล้ว กรุณาตรวจสอบรายการในประวัติคำสั่งซื้อ`,
      );

      await loadOrders();
      setActiveTab("orders");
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

  const filteredOrders = orders.filter(
    (order) =>
      statusFilter === "all" ||
      order.status.toUpperCase() === statusFilter,
  );

  const paidTotal = orders
    .filter((order) => order.status.toUpperCase() === "PAID")
    .reduce((total, order) => total + order.amount, 0);

  const pendingTotal = orders
    .filter((order) => order.status.toUpperCase() === "PENDING")
    .reduce((total, order) => total + order.amount, 0);

  return (
    <div className="vq-billing">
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
          <strong>ระบบชำระเงินยังอยู่ระหว่างพัฒนา</strong>
          <p>
            หน้านี้โหลดแพ็กเกจและประวัติคำสั่งซื้อจาก API
            แล้ว แต่การชำระเงิน การตรวจสลิป
            และเอกสารทางบัญชียังไม่พร้อมใช้งานจริง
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
            ใบแจ้งหนี้
          </button>
        </div>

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
                          ? "กำลังสร้างคำสั่งซื้อ..."
                          : plan.price === 0
                            ? "แพ็กเกจฟรี"
                            : "เลือกแพ็กเกจ"}
                      </button>

                      <small className="vq-billing-plan-footnote">
                        {plan.price === 0
                          ? "ยังไม่มีการสมัครแพ็กเกจฟรีอัตโนมัติ"
                          : "การเลือกแพ็กเกจจะสร้าง Order เท่านั้น ยังไม่เรียกเก็บเงิน"}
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
                    </tr>
                  </thead>

                  <tbody>
                    {filteredOrders.map((order) => (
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
                            className={`vq-billing-status is-${getStatusClass(order.status)}`}
                          >
                            {getStatusLabel(order.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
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
                <h2>ใบแจ้งหนี้และเอกสารทางบัญชี</h2>
                <p>
                  ระบบเอกสารทางบัญชียังไม่ได้เชื่อมต่อกับ API
                  จึงยังไม่แสดงเอกสารจริง
                </p>
              </div>
            </div>

            <div className="vq-billing-empty">
              เอกสารทางบัญชีจะพร้อมใช้งานหลังพัฒนา API
              สำหรับคำขอเอกสารและการออกเอกสารเสร็จสมบูรณ์
            </div>
          </div>
        ) : null}

        <div className="vq-billing-panel-footer">
          <span>VEQARI DONATE V.1</span>
          <span>ข้อมูลแพ็กเกจและ Order มาจาก API</span>
        </div>
      </section>
    </div>
  );
}
