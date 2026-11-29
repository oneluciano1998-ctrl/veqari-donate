import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  isAccountStatus,
  isPlatformRole,
} from "@/lib/permissions";
import "./account.css";

export const dynamic = "force-dynamic";

function formatDate(value: Date | null | undefined) {
  if (!value) return "ไม่มีข้อมูล";
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(value);
}

const roleLabels = {
  OWNER: "เจ้าของแพลตฟอร์ม",
  ADMIN: "ผู้ดูแลระบบ",
  CREATOR: "ครีเอเตอร์",
} as const;

const statusLabels = {
  ACTIVE: "บัญชีปกติ",
  SUSPENDED: "บัญชีถูกระงับ",
} as const;

export default async function AccountPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      username: true,
      role: true,
      accountStatus: true,
      suspendedAt: true,
      suspendedByUserId: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user || !isPlatformRole(user.role) || !isAccountStatus(user.accountStatus)) {
    return (
      <div className="vq-account">
        <section className="vq-account-empty">
          <h1>ไม่สามารถแสดงข้อมูลบัญชีได้</h1>
          <p>ข้อมูลบัญชีไม่ครบถ้วนหรือไม่ตรงกับรูปแบบที่ระบบรองรับ</p>
        </section>
      </div>
    );
  }

  const accountStatusClass = user.accountStatus === "ACTIVE" ? "is-active" : "is-suspended";

  return (
    <div className="vq-account">
      <section className="vq-account-heading">
        <div>
          <p className="vq-account-eyebrow">ACCOUNT INFORMATION</p>
          <h1>ข้อมูลบัญชี</h1>
          <p className="vq-account-intro">
            ตรวจสอบข้อมูลประจำบัญชี สิทธิ์บนแพลตฟอร์ม และสถานะการใช้งาน
          </p>
        </div>
      </section>

      <section className="vq-account-summary">
        <div className="vq-account-summary-main">
          <span className="vq-account-summary-label">ACCOUNT HOLDER</span>
          <h2>{user.name || "ผู้ใช้งาน VEQARI"}</h2>
          <p>{user.email}</p>
        </div>
        <div className={`vq-account-status ${accountStatusClass}`}>
          <span className="vq-account-status-dot" />
          {statusLabels[user.accountStatus]}
        </div>
      </section>

      <section className="vq-account-section">
        <div className="vq-account-section-heading">
          <div>
            <p className="vq-account-kicker">IDENTIFICATION</p>
            <h2>ข้อมูลประจำบัญชี</h2>
          </div>
          <span className="vq-account-readonly">ข้อมูลจากระบบ</span>
        </div>
        <div className="vq-account-grid">
          <article className="vq-account-field">
            <span>Account ID</span>
            <strong className="vq-account-id">{user.id}</strong>
          </article>
          <article className="vq-account-field">
            <span>อีเมล</span>
            <strong>{user.email || "ไม่มีข้อมูล"}</strong>
          </article>
          <article className="vq-account-field">
            <span>Username</span>
            <strong>{user.username ? `@${user.username}` : "ยังไม่ได้ตั้ง Username"}</strong>
          </article>
          <article className="vq-account-field">
            <span>การยืนยันอีเมล</span>
            <strong className={user.emailVerified ? "vq-account-positive" : "vq-account-pending"}>
              {user.emailVerified ? "ยืนยันแล้ว" : "ยังไม่ได้ยืนยัน"}
            </strong>
          </article>
        </div>
      </section>

      <section className="vq-account-section">
        <div className="vq-account-section-heading">
          <div>
            <p className="vq-account-kicker">PLATFORM ACCESS</p>
            <h2>สิทธิ์และสถานะบัญชี</h2>
          </div>
        </div>
        <div className="vq-account-grid">
          <article className="vq-account-field">
            <span>Platform Role</span>
            <strong>{roleLabels[user.role]}</strong>
            <small>{user.role}</small>
          </article>
          <article className="vq-account-field">
            <span>Account Status</span>
            <strong className={accountStatusClass}>{statusLabels[user.accountStatus]}</strong>
            <small>{user.accountStatus}</small>
          </article>
          {user.accountStatus === "SUSPENDED" ? (
            <>
              <article className="vq-account-field">
                <span>วันที่ระงับบัญชี</span>
                <strong>{formatDate(user.suspendedAt)}</strong>
              </article>
              <article className="vq-account-field">
                <span>ผู้ดำเนินการระงับ</span>
                <strong className="vq-account-id">{user.suspendedByUserId || "ไม่มีข้อมูล"}</strong>
              </article>
            </>
          ) : null}
        </div>
      </section>

      <section className="vq-account-section">
        <div className="vq-account-section-heading">
          <div>
            <p className="vq-account-kicker">ACCOUNT TIMELINE</p>
            <h2>ประวัติบัญชี</h2>
          </div>
        </div>
        <div className="vq-account-grid">
          <article className="vq-account-field">
            <span>วันที่สมัครสมาชิก</span>
            <strong>{formatDate(user.createdAt)}</strong>
          </article>
          <article className="vq-account-field">
            <span>อัปเดตข้อมูลล่าสุด</span>
            <strong>{formatDate(user.updatedAt)}</strong>
          </article>
        </div>
      </section>

      <p className="vq-account-footnote">
        ข้อมูลในหน้านี้เป็นข้อมูลอ่านอย่างเดียว การเปลี่ยน Role และสถานะบัญชีต้องดำเนินการผ่านระบบจัดการที่ได้รับอนุญาต
      </p>
    </div>
  );
}
