
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import styles from "./company-transactions.module.css";

type CompanyTransaction = {
  id: string;
  orderNumber: string;
  planName: string;
  amount: number;
  currency: string;
  productType: "SUBSCRIPTION" | "QUOTA_PACK";
  paidAt: string | null;
  buyerName: string | null;
  buyerEmail: string | null;
  paymentAvailable: boolean;
  pdfAvailable: boolean;
};

type ApiResponse = {
  success: boolean;
  data?: CompanyTransaction[];
  error?: string;
};

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(value: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function CompanyTransactions() {
  const [transactions, setTransactions] = useState<
    CompanyTransaction[]
  >([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(
    null
  );

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/billing/company-transactions",
        {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        }
      );

      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "ไม่สามารถโหลดรายการธุรกรรมได้"
        );
      }

      setTransactions(result.data ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการโหลดข้อมูล"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialTransactions() {
      try {
        const response = await fetch(
          "/api/admin/billing/company-transactions",
          {
            method: "GET",
            cache: "no-store",
            credentials: "same-origin",
          }
        );

        const result = (await response.json()) as ApiResponse;

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || "ไม่สามารถโหลดรายการธุรกรรมได้"
          );
        }

        if (active) {
          setTransactions(result.data ?? []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "เกิดข้อผิดพลาดในการโหลดข้อมูล"
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadInitialTransactions();

    return () => {
      active = false;
    };
  }, []);

  const filteredTransactions = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    if (!keyword) {
      return transactions;
    }

    return transactions.filter((item) =>
      [
        item.orderNumber,
        item.planName,
        item.buyerName ?? "",
        item.buyerEmail ?? "",
      ].some((value) => value.toLowerCase().includes(keyword))
    );
  }, [transactions, search]);

  async function downloadPdf(transaction: CompanyTransaction) {
    if (!transaction.pdfAvailable || downloadingId) {
      return;
    }

    setDownloadingId(transaction.id);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/billing/company-transactions/${encodeURIComponent(
          transaction.id
        )}/pdf`,
        {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        }
      );

      if (!response.ok) {
        let message = "ไม่สามารถดาวน์โหลด PDF ได้";

        try {
          const result = (await response.json()) as ApiResponse;
          message = result.error || message;
        } catch {
          // ใช้ข้อความเริ่มต้นเมื่อ Response ไม่ใช่ JSON
        }

        throw new Error(message);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `VEQARI-Company-Transaction-${transaction.orderNumber}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 60_000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการดาวน์โหลด PDF"
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <nav
          className={styles.breadcrumb}
          aria-label="เส้นทางนำทาง"
        >
          <Link href="/admin">Admin Console</Link>
          <span aria-hidden="true">/</span>
          <span>รายงานธุรกรรมบริษัท</span>
        </nav>

        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>COMPANY BILLING</p>

            <h1 className={styles.title}>
              รายงานธุรกรรมบริษัท
            </h1>

            <p className={styles.description}>
              ตรวจสอบรายการชำระเงินที่ผ่านการยืนยัน
              และดาวน์โหลดรายงาน PDF สำหรับบัญชีบริษัท
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadTransactions()}
            disabled={loading}
            className={styles.refreshButton}
          >
            <span aria-hidden="true">↻</span>
            {loading ? "กำลังโหลด..." : "รีเฟรชรายการ"}
          </button>
        </header>

        <section className={styles.searchPanel}>
          <label
            htmlFor="company-transaction-search"
            className={styles.searchLabel}
          >
            ค้นหารายการธุรกรรม
          </label>

          <input
            id="company-transaction-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="เลขคำสั่งซื้อ ชื่อผู้ซื้อ หรืออีเมล"
            className={styles.searchInput}
          />

          <span className={styles.searchCount}>
            {filteredTransactions.length} รายการ
          </span>
        </section>

        {error && (
          <div role="alert" className={styles.error}>
            {error}
          </div>
        )}

        <section className={styles.tablePanel}>
          <div className={styles.tableHeading}>
            <div>
              <h2>รายการธุรกรรม</h2>
              <p>
                แสดงเฉพาะรายการที่อยู่ในขอบเขตการตรวจสอบ
              </p>
            </div>

            <span className={styles.count}>
              {filteredTransactions.length}
            </span>
          </div>

          {loading ? (
            <div className={styles.emptyState}>
              <span
                className={styles.loader}
                aria-hidden="true"
              />

              <strong>กำลังโหลดข้อมูล</strong>
              <span>กรุณารอสักครู่</span>
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className={styles.emptyState}>
              <span
                className={styles.emptyIcon}
                aria-hidden="true"
              >
                —
              </span>

              <strong>
                {search.trim()
                  ? "ไม่พบรายการที่ตรงกับคำค้นหา"
                  : "ยังไม่มีธุรกรรมที่พร้อมแสดง"}
              </strong>

              <span>
                {search.trim()
                  ? "ลองตรวจสอบคำค้นหาอีกครั้ง"
                  : "เมื่อมีธุรกรรมที่ผ่านเงื่อนไข ระบบจะแสดงรายการที่นี่"}
              </span>
            </div>
          ) : (
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>เลขคำสั่งซื้อ</th>
                    <th>ผู้ซื้อ</th>
                    <th>รายการ</th>
                    <th className={styles.amountCell}>
                      ยอดชำระ
                    </th>
                    <th>วันที่ชำระ</th>
                    <th className={styles.documentCell}>
                      เอกสาร
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredTransactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td className={styles.orderNumber}>
                        {transaction.orderNumber}
                      </td>

                      <td>
                        <div className={styles.buyerName}>
                          {transaction.buyerName || "-"}
                        </div>

                        <div className={styles.buyerEmail}>
                          {transaction.buyerEmail || "-"}
                        </div>
                      </td>

                      <td>
                        <div className={styles.planName}>
                          {transaction.planName}
                        </div>

                        <div className={styles.productType}>
                          {transaction.productType === "SUBSCRIPTION"
                            ? "Subscription"
                            : "Quota Pack"}
                        </div>
                      </td>

                      <td className={styles.amountCell}>
                        {formatMoney(
                          transaction.amount,
                          transaction.currency
                        )}
                      </td>

                      <td className={styles.dateCell}>
                        {formatDate(transaction.paidAt)}
                      </td>

                      <td className={styles.documentCell}>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadPdf(transaction)
                          }
                          disabled={
                            !transaction.pdfAvailable ||
                            downloadingId !== null
                          }
                          title={
                            transaction.pdfAvailable
                              ? "ดาวน์โหลดรายงาน PDF"
                              : "ข้อมูลการชำระเงินหรือข้อมูลผู้ซื้อยังไม่ครบถ้วน"
                          }
                          className={
                            transaction.pdfAvailable
                              ? styles.downloadButton
                              : styles.unavailableButton
                          }
                        >
                          {downloadingId === transaction.id
                            ? "กำลังสร้าง..."
                            : transaction.pdfAvailable
                              ? "ดาวน์โหลด PDF"
                              : "ยังไม่พร้อม"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className={styles.footnote}>
          รายงานนี้เป็นเอกสารภายในบริษัท
          ไม่ใช่ใบกำกับภาษีหรือใบเสร็จรับเงินสำหรับลูกค้า
        </p>
      </div>
    </main>
  );
}
