"use client";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { usePopup } from "@/components/popup-provider";
import ReceiptTemplateDesigner from "./receipt-template-designer";
import "./billing-document-admin.css";
type AdminDocument = {
  id: string;
  documentType: string;
  revenueCategory: string | null;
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
    productType: string;
  };
};
type DocumentDetail = AdminDocument & {
  issuedSnapshot: {
    issuer?: { legalName?: string; address?: string };
    buyer?: {
      name?: string;
      address?: string;
      email?: string;
      taxId?: string | null;
    };
    paymentReference?: string | null;
  } | null;
  replacesDocumentId: string | null;
  updatedAt: string;
};
type CompanyProfile = {
  legalName: string;
  taxId: string;
  branchCode: string;
  address: string;
  email: string | null;
  phone: string | null;
  receiptsEnabled: boolean;
  logoUrl: string | null;
  signatureImageUrl: string | null;
};
type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: string;
};
type Action = "cancel" | "reissue";
const INITIAL_COMPANY: CompanyProfile = {
  legalName: "",
  taxId: "",
  branchCode: "00000",
  address: "",
  email: "",
  phone: "",
  receiptsEnabled: false,
  logoUrl: null,
  signatureImageUrl: null,
};
function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}
function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Bangkok",
      }).format(new Date(value))
    : "—";
}
function documentStatus(status: string) {
  const labels: Record<string, string> = {
    REQUESTED: "รอชำระเงิน",
    PENDING_REVIEW: "รอตรวจสอบ",
    ISSUED: "ออกแล้ว",
    REJECTED: "ไม่อนุมัติ",
    CANCELLED: "ยกเลิก",
  };
  return labels[status] ?? status;
}
function documentTypeLabel(type: string) {
  return type === "RECEIPT"
    ? "ใบเสร็จรับเงิน"
    : "เอกสารเดิม (ปิดใช้งาน)";
}
export default function BillingDocumentAdmin({
  canEditCompany,
  canManageDocuments = canEditCompany,
}: {
  canEditCompany: boolean;
  canManageDocuments?: boolean;
}) {
  const popup = usePopup();
  const [documents, setDocuments] = useState<AdminDocument[]>([]);
  const [company, setCompany] = useState<CompanyProfile>(INITIAL_COMPANY);
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [actionDocument, setActionDocument] = useState<AdminDocument | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<"logo" | "signature" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("type", typeFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (search.trim()) params.set("q", search.trim());
      const response = await fetch(
        `/api/admin/billing/documents?${params.toString()}`,
        { cache: "no-store" },
      );
      const result =
        (await response.json()) as ApiResponse<AdminDocument[]>;
      if (!response.ok || !result.success || !Array.isArray(result.data)) {
        throw new Error(result.error || "โหลดรายการเอกสารไม่สำเร็จ");
      }
      setDocuments(result.data);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "เกิดข้อผิดพลาดขณะโหลดเอกสาร",
      );
    } finally {
      setLoading(false);
    }
  }, [fromDate, search, statusFilter, toDate, typeFilter]);
  const loadCompany = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/billing/company", {
        cache: "no-store",
      });
      const result =
        (await response.json()) as ApiResponse<CompanyProfile | null>;
      if (!response.ok || !result.success) {
        throw new Error(result.error || "โหลดข้อมูลบริษัทไม่สำเร็จ");
      }
      setCompany(result.data ?? INITIAL_COMPANY);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "เกิดข้อผิดพลาดขณะโหลดข้อมูลบริษัท",
      );
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDocuments();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDocuments]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCompany();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadCompany]);
  const saveCompany = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/billing/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName: company.legalName,
          taxId: company.taxId,
          branchCode: company.branchCode,
          address: company.address,
          email: company.email,
          phone: company.phone,
          receiptsEnabled: company.receiptsEnabled,
          logoUrl: company.logoUrl,
          signatureImageUrl: company.signatureImageUrl,
        }),
      });
      const result =
        (await response.json()) as ApiResponse<CompanyProfile>;
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "บันทึกข้อมูลบริษัทไม่สำเร็จ");
      }
      setCompany(result.data);
      window.dispatchEvent(new Event("veqari-company-assets-updated"));
      popup.success("ข้อมูลบริษัทได้รับการบันทึกเรียบร้อยแล้ว", {
        title: "บันทึกข้อมูลบริษัทสำเร็จ",
      });
    } catch (saveError: unknown) {
      const message =
        saveError instanceof Error
          ? saveError.message
          : "เกิดข้อผิดพลาดขณะบันทึกข้อมูลบริษัท";
      setError(message);
      popup.error(message, { title: "บันทึกข้อมูลบริษัทไม่สำเร็จ" });
    } finally {
      setSaving(false);
    }
  };
  const uploadCompanyAsset = async (assetType: "logo" | "signature", file: File) => {
    setUploadingAsset(assetType);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.set("assetType", assetType);
      form.set("file", file);
      const response = await fetch("/api/admin/billing/company/assets", { method: "POST", body: form, cache: "no-store" });
      const result = await response.json() as ApiResponse<{ url: string }>;
      if (!response.ok || !result.success || !result.data?.url) throw new Error(result.error || "อัปโหลดภาพไม่สำเร็จ");
      setCompany((current) => ({ ...current, [assetType === "logo" ? "logoUrl" : "signatureImageUrl"]: result.data!.url }));
      setNotice(assetType === "logo" ? "อัปโหลดโลโก้แล้ว กรุณาบันทึกข้อมูลบริษัท" : "อัปโหลดลายเซ็นแล้ว กรุณาบันทึกข้อมูลบริษัท");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "อัปโหลดภาพไม่สำเร็จ");
    } finally {
      setUploadingAsset(null);
    }
  };
  const showDetails = async (documentId: string) => {
    setError("");
    try {
      const response = await fetch(
        `/api/admin/billing/documents/${encodeURIComponent(documentId)}`,
        { cache: "no-store" },
      );
      const result =
        (await response.json()) as ApiResponse<DocumentDetail>;
      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.error || "โหลดรายละเอียดเอกสารไม่สำเร็จ");
      }
      setDetail(result.data);
    } catch (detailError: unknown) {
      setError(
        detailError instanceof Error
          ? detailError.message
          : "เกิดข้อผิดพลาดขณะโหลดรายละเอียดเอกสาร",
      );
    }
  };
  const issueDocument = async (document: AdminDocument) => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/admin/billing/documents/${encodeURIComponent(document.id)}/issue`,
        { method: "POST" },
      );
      const result = (await response.json()) as ApiResponse<{
        status: string;
      }>;
      if (!response.ok || !result.success) {
        throw new Error(result.error || "ออกเอกสารไม่สำเร็จ");
      }
      setNotice("ตรวจสอบและดำเนินการออกเอกสารแล้ว");
      await loadDocuments();
    } catch (issueError: unknown) {
      setError(
        issueError instanceof Error
          ? issueError.message
          : "เกิดข้อผิดพลาดขณะออกเอกสาร",
      );
    } finally {
      setSaving(false);
    }
  };
  const submitDocumentAction = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!action || !actionDocument) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/admin/billing/documents/${encodeURIComponent(actionDocument.id)}/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        },
      );
      const result = (await response.json()) as ApiResponse<unknown>;
      if (!response.ok || !result.success) {
        throw new Error(result.error || "ดำเนินการกับเอกสารไม่สำเร็จ");
      }
      setNotice(
        action === "cancel"
          ? "ยกเลิกเอกสารแล้ว และเก็บประวัติไว้"
          : "สร้างเอกสารฉบับใหม่ตาม revision แล้ว",
      );
      setAction(null);
      setActionDocument(null);
      setReason("");
      await loadDocuments();
    } catch (actionError: unknown) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "เกิดข้อผิดพลาดขณะดำเนินการ",
      );
    } finally {
      setSaving(false);
    }
  };
  const exportUrl = (() => {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (typeFilter) params.set("type", typeFilter);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (search.trim()) params.set("q", search.trim());
    params.set("format", "csv");
    return `/api/admin/billing/documents?${params.toString()}`;
  })();
  return (
    <main className="vq-document-admin">
      <header className="vq-document-admin-header">
        <div>
          <p>VEQARI DONATE / ADMIN</p>
          <h1>เอกสารการชำระเงิน</h1>
          <span>
            สำหรับคำสั่งซื้อแพ็กเกจบริษัทและโควตาเท่านั้น ไม่รวมเงินโดเนทของ
            Creator
          </span>
        </div>
        <Link className="vq-document-admin-back" href="/admin">กลับหน้า Admin</Link>
      </header>
      {error ? (
        <div className="vq-document-admin-alert is-error">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="vq-document-admin-alert is-success">
          {notice}
        </div>
      ) : null}
      <section className="vq-document-admin-panel">
        <div className="vq-document-admin-panel-heading">
          <div>
            <h2>ออกแบบใบเสร็จรับเงิน</h2>
            <p>
              ปรับแต่งรูปแบบใบเสร็จ ตำแหน่งข้อความ
              และองค์ประกอบต่าง ๆ ของเอกสาร
            </p>
          </div>
        </div>
        <ReceiptTemplateDesigner
          canManage={canManageDocuments}
        />
      </section>
      <section className="vq-document-admin-panel">
        <div className="vq-document-admin-panel-heading">
          <div>
            <h2>รายการเอกสาร</h2>
            <p>รายการล่าสุดไม่เกิน 500 รายการตามตัวกรอง</p>
          </div>
          <a className="vq-document-admin-button" href={exportUrl}>
            ส่งออก CSV
          </a>
        </div>
        <div className="vq-document-admin-filters">
          <input
            aria-label="ค้นหา"
            placeholder="ค้นหาเลขเอกสาร, Order หรืออีเมล"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            aria-label="ประเภทเอกสาร"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="">ทุกประเภท</option>
            <option value="RECEIPT">ใบเสร็จรับเงิน</option>
          </select>
          <select
            aria-label="สถานะ"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">ทุกสถานะ</option>
            <option value="REQUESTED">รอชำระเงิน</option>
            <option value="PENDING_REVIEW">รอตรวจสอบ</option>
            <option value="ISSUED">ออกแล้ว</option>
            <option value="REJECTED">ไม่อนุมัติ</option>
            <option value="CANCELLED">ยกเลิก</option>
          </select>
          <label>
            จาก{" "}
            <input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
          <label>
            ถึง{" "}
            <input
              type="date"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => void loadDocuments()}
            disabled={loading}
          >
            {loading ? "กำลังโหลด..." : "รีเฟรช"}
          </button>
        </div>
        <div className="vq-document-admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>เลขที่ / Order</th>
                <th>รายการรายได้</th>
                <th>ประเภท</th>
                <th>ยอดเงิน</th>
                <th>สถานะ</th>
                <th>วันที่ออก</th>
                <th>การจัดการ</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((document) => (
                <tr key={document.id}>
                  <td>
                    <strong>
                      {document.documentNumber ?? "ยังไม่ออกเลข"}
                    </strong>
                    <small>
                      {document.order.orderNumber} · Rev.{" "}
                      {document.revision}
                    </small>
                  </td>
                  <td>
                    {document.order.planName}
                    <small>
                      {document.revenueCategory ??
                        "ยังไม่จัดหมวดรายได้"}
                    </small>
                  </td>
                  <td>
                    {documentTypeLabel(document.documentType)}
                  </td>
                  <td>
                    {formatAmount(
                      document.order.amount,
                      document.order.currency,
                    )}
                  </td>
                  <td>{documentStatus(document.status)}</td>
                  <td>{formatDate(document.issuedAt)}</td>
                  <td>
                    <div className="vq-document-admin-actions">
                      <button
                        type="button"
                        onClick={() => void showDetails(document.id)}
                      >
                        รายละเอียด
                      </button>
                      {document.documentType === "RECEIPT" &&
                      [
                        "REQUESTED",
                        "PENDING_REVIEW",
                        "REJECTED",
                      ].includes(document.status) ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void issueDocument(document)}
                        >
                          ตรวจสอบ/ออก
                        </button>
                      ) : null}
                      {document.status === "ISSUED" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAction("cancel");
                            setActionDocument(document);
                          }}
                        >
                          ยกเลิก
                        </button>
                      ) : null}
                      {document.status === "CANCELLED" &&
                      document.documentType === "RECEIPT" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAction("reissue");
                            setActionDocument(document);
                          }}
                        >
                          ออกใหม่
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {documents.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    {loading
                      ? "กำลังโหลดรายการ..."
                      : "ไม่พบเอกสารตามตัวกรอง"}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      <section className="vq-document-admin-panel">
        <div className="vq-document-admin-panel-heading">
          <div>
            <h2>ข้อมูลบริษัทผู้ออกใบเสร็จ</h2>
            <p>
              เปิดใช้ได้เฉพาะเมื่อข้อมูลบริษัทได้รับการยืนยันแล้ว
              การตั้งค่านี้ไม่เปิดใช้เอกสารภาษี
            </p>
          </div>
        </div>
        <form
          className="vq-document-admin-company"
          onSubmit={saveCompany}
        >
          <label>
            ชื่อนิติบุคคล
            <input
              required
              maxLength={200}
              value={company.legalName}
              disabled={!canEditCompany}
              onChange={(event) =>
                setCompany({
                  ...company,
                  legalName: event.target.value,
                })
              }
            />
          </label>
          <label>
            เลขประจำตัวผู้เสียภาษี
            <input
              required
              inputMode="numeric"
              maxLength={13}
              disabled={!canEditCompany}
              value={company.taxId}
              onChange={(event) =>
                setCompany({
                  ...company,
                  taxId: event.target.value.replace(/\D/g, "").slice(0, 13),
                })
              }
            />
          </label>
          <label>
            รหัสสาขา (สำนักงานใหญ่ 00000)
            <input
              required
              inputMode="numeric"
              maxLength={5}
              disabled={!canEditCompany}
              value={company.branchCode}
              onChange={(event) =>
                setCompany({
                  ...company,
                  branchCode: event.target.value.replace(/\D/g, "").slice(0, 5),
                })
              }
            />
          </label>
          <label>
            อีเมลติดต่อ
            <input
              type="email"
              disabled={!canEditCompany}
              value={company.email ?? ""}
              onChange={(event) =>
                setCompany({
                  ...company,
                  email: event.target.value,
                })
              }
            />
          </label>
          <label>
            เบอร์โทรศัพท์
            <input
              maxLength={50}
              disabled={!canEditCompany}
              value={company.phone ?? ""}
              onChange={(event) =>
                setCompany({
                  ...company,
                  phone: event.target.value,
                })
              }
            />
          </label>
          <label className="is-wide">
            ที่อยู่บริษัท
            <textarea
              required
              maxLength={300}
              rows={3}
              disabled={!canEditCompany}
              value={company.address}
              onChange={(event) =>
                setCompany({
                  ...company,
                  address: event.target.value,
                })
              }
            />
          </label>
          <label className="vq-document-admin-checkbox">
            <input
              type="checkbox"
              checked={company.receiptsEnabled}
              disabled={!canEditCompany}
              onChange={(event) =>
                setCompany({
                  ...company,
                  receiptsEnabled: event.target.checked,
                })
              }
            />
            <span className="vq-document-admin-checkbox-copy">
              <strong>เปิดใช้งานการออกใบเสร็จรับเงินอัตโนมัติ</strong>
              <small>ระบบจะออกใบเสร็จหลังจากยืนยันการชำระเงินสำเร็จ</small>
            </span>
          </label>
          <div className="vq-document-admin-placeholders" aria-label="ไฟล์ประกอบใบเสร็จ">
            <div className="vq-document-admin-asset-card">
              <strong>โลโก้บริษัท</strong>
              {company.logoUrl ? <img src={company.logoUrl} alt="ตัวอย่างโลโก้บริษัท" /> : <small>ยังไม่ได้อัปโหลดโลโก้</small>}
              <input id="vq-company-logo-upload" className="vq-document-admin-file-input" type="file" accept="image/png,image/jpeg" disabled={!canEditCompany || uploadingAsset !== null} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCompanyAsset("logo", file); event.currentTarget.value = ""; }} /><label className="vq-document-admin-upload" htmlFor="vq-company-logo-upload">{uploadingAsset === "logo" ? "กำลังอัปโหลด..." : "เลือกไฟล์โลโก้"}</label>
            </div>
            <div className="vq-document-admin-asset-card">
              <strong>ลายเซ็นผู้มีอำนาจ</strong>
              {company.signatureImageUrl ? <img src={company.signatureImageUrl} alt="ตัวอย่างลายเซ็นผู้มีอำนาจ" /> : <small>ยังไม่ได้อัปโหลดลายเซ็น</small>}
              <input id="vq-company-signature-upload" className="vq-document-admin-file-input" type="file" accept="image/png,image/jpeg" disabled={!canEditCompany || uploadingAsset !== null} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCompanyAsset("signature", file); event.currentTarget.value = ""; }} /><label className="vq-document-admin-upload" htmlFor="vq-company-signature-upload">{uploadingAsset === "signature" ? "กำลังอัปโหลด..." : "เลือกไฟล์ลายเซ็น"}</label>
            </div>
          </div>
          <div className="vq-document-admin-company-actions">
            {canEditCompany ? (
              <button
                className="vq-document-admin-company-save"
                type="submit"
                disabled={saving}
              >
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลบริษัท"}
              </button>
            ) : (
              <p className="vq-document-admin-readonly">
                มีเฉพาะ OWNER ที่บันทึกข้อมูลบริษัทและเปิดใช้การออกใบเสร็จได้
              </p>
            )}
          </div>
        </form>
      </section>
      {detail ? (
        <div className="vq-document-admin-overlay">
          <section className="vq-document-admin-dialog">
            <button
              type="button"
              className="vq-document-admin-close"
              onClick={() => setDetail(null)}
            >
              ปิด
            </button>
            <h2>
              รายละเอียด {detail.documentNumber ?? "เอกสาร"}
            </h2>
            <dl>
              <dt>Order</dt>
              <dd>{detail.order.orderNumber}</dd>
              <dt>รายการ</dt>
              <dd>{detail.order.planName}</dd>
              <dt>ประเภท</dt>
              <dd>{documentTypeLabel(detail.documentType)}</dd>
              <dt>สถานะ</dt>
              <dd>{documentStatus(detail.status)}</dd>
              <dt>จำนวนเงิน</dt>
              <dd>
                {formatAmount(
                  detail.order.amount,
                  detail.order.currency,
                )}
              </dd>
              <dt>อีเมลผู้รับ</dt>
              <dd>{detail.recipientEmail}</dd>
              <dt>เหตุผลยกเลิก</dt>
              <dd>{detail.cancellationReason ?? "—"}</dd>
              {detail.issuedSnapshot?.issuer?.legalName ? (
                <>
                  <dt>ผู้ออกเอกสาร</dt>
                  <dd>
                    {detail.issuedSnapshot.issuer.legalName}
                  </dd>
                </>
              ) : null}
              {detail.issuedSnapshot?.issuer?.address ? (
                <>
                  <dt>ที่อยู่ผู้ออก</dt>
                  <dd>
                    {detail.issuedSnapshot.issuer.address}
                  </dd>
                </>
              ) : null}
              {detail.issuedSnapshot?.buyer?.name ? (
                <>
                  <dt>ผู้ซื้อ</dt>
                  <dd>{detail.issuedSnapshot.buyer.name}</dd>
                </>
              ) : null}
              {detail.issuedSnapshot?.buyer?.address ? (
                <>
                  <dt>ที่อยู่ผู้ซื้อ</dt>
                  <dd>{detail.issuedSnapshot.buyer.address}</dd>
                </>
              ) : null}
              {detail.issuedSnapshot?.paymentReference ? (
                <>
                  <dt>Payment Reference</dt>
                  <dd>
                    {detail.issuedSnapshot.paymentReference}
                  </dd>
                </>
              ) : null}
            </dl>
            {detail.pdfAvailable ? (
              <a
                href={`/api/admin/billing/documents/${encodeURIComponent(detail.id)}/pdf`}
              >
                ดาวน์โหลด PDF
              </a>
            ) : detail.status === "ISSUED" &&
              detail.documentType === "RECEIPT" ? (
              <p>
                เอกสารเดิมไม่มี Snapshot ที่ยืนยันได้
                จึงไม่สามารถสร้าง PDF ได้
              </p>
            ) : null}
          </section>
        </div>
      ) : null}
      {action && actionDocument ? (
        <div className="vq-document-admin-overlay">
          <form
            className="vq-document-admin-dialog"
            onSubmit={submitDocumentAction}
          >
            <button
              type="button"
              className="vq-document-admin-close"
              onClick={() => {
                setAction(null);
                setActionDocument(null);
                setReason("");
              }}
            >
              ปิด
            </button>
            <h2>
              {action === "cancel"
                ? "ยกเลิกเอกสาร"
                : "ออกเอกสารฉบับใหม่"}
            </h2>
            <p>
              {actionDocument.documentNumber ??
                actionDocument.order.orderNumber}
            </p>
            <label>
              เหตุผล (10–1,000 ตัวอักษร)
              <textarea
                required
                minLength={10}
                maxLength={1000}
                rows={4}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <button type="submit" disabled={saving}>
              {saving ? "กำลังดำเนินการ..." : "ยืนยัน"}
            </button>
          </form>
        </div>
      ) : null}
    </main>
  );
}