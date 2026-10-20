"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import "./quota.css";

type QuotaSummary = {
  totalRemaining: number;
  monthly: {
    granted: number;
    used: number;
    remaining: number;
    resetsAt: string | null;
  };
  purchased: {
    granted: number;
    used: number;
    remaining: number;
  };
};

type SubscriptionInfo = {
  isFree: boolean;
  freeClaimRequired?: boolean;
  subscription: {
    startsAt: string;
    endsAt: string;
    plan: { code: string; name: string; monthlyQuota: number };
  } | null;
  plan?: { code: string; name: string; monthlyQuota: number };
};

type QuotaHistoryEntry = {
  id: string;
  type: string;
  operationType: string;
  bucketType: "MONTHLY" | "PURCHASED";
  periodKey: string | null;
  amount: number;
  balanceAfter: number;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
};

type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: string;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("th-TH").format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

function getEntryLabel(entry: QuotaHistoryEntry) {
  if (entry.type === "GRANT") return "ได้รับโควตา";
  if (entry.type === "CONSUME") return "ใช้โควตา";
  if (entry.type === "REFUND") return "คืนโควตา";
  if (entry.type === "EXPIRE") return "โควตาหมดอายุ";
  return "ปรับยอดโควตา";
}

export default function QuotaPage() {
  const [summary, setSummary] = useState<QuotaSummary | null>(null);
  const [subscriptionInfo, setSubscriptionInfo] = useState<SubscriptionInfo | null>(null);
  const [history, setHistory] = useState<QuotaHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadQuota = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      // Load quota first because this endpoint lazily ensures the current monthly bucket.
      // Fetch history after it commits so the initial grant appears in the same page load.
      const summaryResponse = await fetch("/api/billing/quota", {
        method: "GET",
        cache: "no-store",
      });
      const summaryResult =
        (await summaryResponse.json()) as ApiResponse<QuotaSummary>;

      if (!summaryResponse.ok || !summaryResult.success || !summaryResult.data) {
        throw new Error(summaryResult.error || "ไม่สามารถโหลดข้อมูลโควตาได้");
      }

      const [historyResponse, subscriptionResponse] = await Promise.all([
        fetch("/api/billing/quota/history", {
          method: "GET",
          cache: "no-store",
        }),
        fetch("/api/billing/subscription", {
          method: "GET",
          cache: "no-store",
        }),
      ]);

      const historyResult =
        (await historyResponse.json()) as ApiResponse<QuotaHistoryEntry[]>;
      const subscriptionResult =
        (await subscriptionResponse.json()) as ApiResponse<SubscriptionInfo>;

      if (!historyResponse.ok || !historyResult.success || !historyResult.data) {
        throw new Error(historyResult.error || "ไม่สามารถโหลดประวัติโควตาได้");
      }

      setSummary(summaryResult.data);
      setHistory(historyResult.data);
      if (subscriptionResponse.ok && subscriptionResult.success && subscriptionResult.data) {
        setSubscriptionInfo(subscriptionResult.data);
      }
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "เกิดข้อผิดพลาดขณะโหลดข้อมูลโควตา",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadQuota();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadQuota]);

  const monthlyPercent =
    summary && summary.monthly.granted > 0
      ? Math.min(
          100,
          Math.max(0, (summary.monthly.used / summary.monthly.granted) * 100),
        )
      : 0;

  return (
    <div className="vq-quota">
      <header className="vq-quota-heading">
        <div>
          <div className="vq-quota-eyebrow">
            <span />
            QUOTA MANAGEMENT
          </div>
          <h1>โควตาของฉัน</h1>
          <p>
            ตรวจสอบโควตาตรวจสลิปอัตโนมัติที่เหลือ แยกตามแพ็กเกจรายเดือนและโควตาที่ซื้อเพิ่ม
          </p>
        </div>
        <div className="vq-quota-heading-actions">
          <button
            type="button"
            className="vq-quota-refresh"
            onClick={() => void loadQuota(true)}
            disabled={loading || refreshing}
          >
            {refreshing ? "กำลังโหลด..." : "↻ รีเฟรช"}
          </button>
          <Link href="/dashboard/billing?tab=quota-packs" className="vq-quota-buy">
            ซื้อโควตาเพิ่ม
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>

      {error ? (
        <div className="vq-quota-error" role="alert">
          <strong>ไม่สามารถโหลดข้อมูลได้</strong>
          <p>{error}</p>
          <button type="button" onClick={() => void loadQuota()}>
            ลองอีกครั้ง
          </button>
        </div>
      ) : null}

      {loading && !summary ? (
        <div className="vq-quota-loading" aria-live="polite">
          กำลังโหลดข้อมูลโควตาของคุณ...
        </div>
      ) : null}

      {subscriptionInfo ? (
        <section className="vq-quota-plan">
          <div>
            <span>แพ็กเกจปัจจุบัน</span>
            <strong>
              {subscriptionInfo.subscription?.plan.name ??
                subscriptionInfo.plan?.name ??
                "ไม่พบข้อมูลแพ็กเกจ"}
            </strong>
          </div>
          <div className="vq-quota-plan-status">
            {subscriptionInfo.freeClaimRequired ? (
              <>
                ต้องกดรับแพ็กเกจ FREE ก่อนใช้โควตารายเดือน{" "}
                <Link href="/dashboard/billing">ไปหน้ารับสิทธิ์</Link>
              </>
            ) : subscriptionInfo.isFree
              ? "แพ็กเกจ FREE · ใช้งานได้"
              : subscriptionInfo.subscription
                ? `ใช้งานถึง ${formatDate(subscriptionInfo.subscription.endsAt)}`
                : "ตรวจสอบสถานะสมาชิก"}
          </div>
        </section>
      ) : null}

      {summary ? (
        <>
          <section className="vq-quota-total-card" aria-labelledby="vq-quota-total-title">
            <div className="vq-quota-total-copy">
              <span id="vq-quota-total-title">โควตาที่ใช้ได้ทั้งหมด</span>
              <strong>{formatNumber(summary.totalRemaining)} <small>ครั้ง</small></strong>
              <p>
                รวมโควตารายเดือนและโควตาที่ซื้อเพิ่ม ซึ่งยังไม่หมดอายุ
              </p>
            </div>
            <div className="vq-quota-total-mark" aria-hidden="true">Q</div>
          </section>

          <section className="vq-quota-cards" aria-label="สรุปโควตา">
            <article className="vq-quota-card is-monthly">
              <div className="vq-quota-card-top">
                <span className="vq-quota-card-icon" aria-hidden="true">◷</span>
                <span className="vq-quota-card-label">โควตารายเดือน</span>
              </div>
              <strong className="vq-quota-card-remaining">
                {formatNumber(summary.monthly.remaining)}
                <small>ครั้งคงเหลือ</small>
              </strong>
              <div className="vq-quota-progress" aria-label={`ใช้โควตารายเดือนไปแล้ว ${Math.round(monthlyPercent)} เปอร์เซ็นต์`}>
                <span style={{ width: `${monthlyPercent}%` }} />
              </div>
              <div className="vq-quota-card-stats">
                <span>ได้รับ {formatNumber(summary.monthly.granted)}</span>
                <span>ใช้ไป {formatNumber(summary.monthly.used)}</span>
              </div>
              <div className="vq-quota-card-foot">
                รีเซ็ตรอบถัดไป
                <strong>
                  {summary.monthly.granted > 0
                    ? summary.monthly.resetsAt
                      ? formatDate(summary.monthly.resetsAt)
                      : "ไม่ระบุวันรีเซ็ต"
                    : "ยังไม่มีรอบที่ใช้งาน"}
                </strong>
              </div>
            </article>

            <article className="vq-quota-card is-purchased">
              <div className="vq-quota-card-top">
                <span className="vq-quota-card-icon" aria-hidden="true">＋</span>
                <span className="vq-quota-card-label">โควตาซื้อเพิ่ม</span>
              </div>
              <strong className="vq-quota-card-remaining">
                {formatNumber(summary.purchased.remaining)}
                <small>ครั้งคงเหลือ</small>
              </strong>
              <div className="vq-quota-card-stats">
                <span>ได้รับสะสม {formatNumber(summary.purchased.granted)}</span>
                <span>ใช้ไป {formatNumber(summary.purchased.used)}</span>
              </div>
              <div className="vq-quota-card-foot">
                <strong>ไม่มีวันหมดอายุ</strong>
                <span>เก็บไว้ได้แม้เปลี่ยนแพ็กเกจ</span>
              </div>
            </article>
          </section>
        </>
      ) : null}

      <section className="vq-quota-history">
        <div className="vq-quota-history-heading">
          <div>
            <h2>ประวัติโควตา</h2>
            <p>แสดงรายการล่าสุดไม่เกิน 100 รายการ</p>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="vq-quota-empty">
            {loading ? "กำลังโหลดประวัติ..." : "ยังไม่มีประวัติการเปลี่ยนแปลงโควตา"}
          </div>
        ) : (
          <div className="vq-quota-table-wrap">
            <table className="vq-quota-table">
              <thead>
                <tr>
                  <th>รายการ</th>
                  <th>ประเภทโควตา</th>
                  <th>จำนวน</th>
                  <th>คงเหลือหลังรายการ</th>
                  <th>วันที่</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <strong>{getEntryLabel(entry)}</strong>
                      <small>{entry.referenceType || "รายการโควตา"}</small>
                    </td>
                    <td>
                      {entry.bucketType === "MONTHLY" ? "รายเดือน" : "ซื้อเพิ่ม"}
                      {entry.periodKey ? <small>{entry.periodKey}</small> : null}
                    </td>
                    <td className={entry.amount < 0 ? "is-negative" : "is-positive"}>
                      {entry.amount > 0 ? "+" : ""}
                      {formatNumber(entry.amount)}
                    </td>
                    <td>{formatNumber(entry.balanceAfter)}</td>
                    <td>{formatDate(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
