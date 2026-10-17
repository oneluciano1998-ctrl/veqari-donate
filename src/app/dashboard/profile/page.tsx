
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import "./profile.css";

export const dynamic = "force-dynamic";

function formatDate(value: Date | string | undefined) {
  if (!value) {
    return "ไม่มีข้อมูล";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "ไม่มีข้อมูล";
  }

  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

export default async function ProfilePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    // Dashboard layout จะจัดการ redirect ไปหน้า Login
    return null;
  }

  const user = session.user;

  const accountFields = [
    {
      label: "ชื่อที่แสดง",
      value: user.name || "ยังไม่ได้ตั้งชื่อ",
      description: "ชื่อที่ใช้แสดงในบัญชีของคุณ",
    },
    {
      label: "อีเมล",
      value: user.email || "ไม่มีข้อมูล",
      description: "อีเมลที่ใช้เข้าสู่ระบบ",
    },
    {
      label: "Username",
      value: user.username || "ยังไม่ได้ตั้ง Username",
      description: "ชื่อผู้ใช้สำหรับระบุตัวตน",
    },
    {
      label: "ชื่อแสดงผล",
      value: user.displayUsername || "ยังไม่ได้ตั้งชื่อแสดงผล",
      description: "ชื่อแสดงผลของ Username",
    },
  ];

  return (
    <div className="vq-profile">
      <section className="vq-profile-heading">
        <div>
          <p className="vq-profile-eyebrow">ACCOUNT MANAGEMENT</p>
          <h1>โปรไฟล์ของฉัน</h1>
          <p className="vq-profile-intro">
            ตรวจสอบข้อมูลบัญชีและสถานะความปลอดภัยของคุณ
          </p>
        </div>

        <div className="vq-profile-heading-badge">
          <span className="vq-profile-heading-badge-dot" />
          ข้อมูลจากบัญชีจริง
        </div>
      </section>

      <section className="vq-profile-identity">
        <div className="vq-profile-avatar">
          {user.image ? (
            // รูปจากข้อมูลบัญชีจริง หากมี
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt="รูปโปรไฟล์" />
          ) : (
            <span>
              {user.name?.trim().charAt(0).toUpperCase() || "V"}
            </span>
          )}
        </div>

        <div className="vq-profile-identity-info">
          <p className="vq-profile-identity-label">บัญชี VEQARI</p>
          <h2>{user.name || "ผู้ใช้งาน VEQARI"}</h2>
          <p>{user.email || "ไม่มีข้อมูลอีเมล"}</p>
        </div>

        <div
          className={[
            "vq-profile-verification",
            user.emailVerified
              ? "is-verified"
              : "is-unverified",
          ].join(" ")}
        >
          <span className="vq-profile-verification-dot" />
          {user.emailVerified
            ? "ยืนยันอีเมลแล้ว"
            : "ยังไม่ได้ยืนยันอีเมล"}
        </div>
      </section>

      <section className="vq-profile-section">
        <div className="vq-profile-section-heading">
          <div>
            <p className="vq-profile-section-kicker">PERSONAL DETAILS</p>
            <h2>ข้อมูลบัญชี</h2>
          </div>
          <span className="vq-profile-readonly">อ่านอย่างเดียว</span>
        </div>

        <div className="vq-profile-fields">
          {accountFields.map((field) => (
            <article className="vq-profile-field" key={field.label}>
              <span className="vq-profile-field-label">
                {field.label}
              </span>

              <strong className="vq-profile-field-value">
                {field.value}
              </strong>

              <p className="vq-profile-field-description">
                {field.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="vq-profile-section">
        <div className="vq-profile-section-heading">
          <div>
            <p className="vq-profile-section-kicker">ACCOUNT SECURITY</p>
            <h2>ความปลอดภัยของบัญชี</h2>
          </div>
        </div>

        <div className="vq-profile-security-card">
          <div className="vq-profile-security-icon">✉</div>

          <div className="vq-profile-security-content">
            <h3>การยืนยันอีเมล</h3>
            <p>
              {user.emailVerified
                ? "อีเมลของบัญชีนี้ได้รับการยืนยันแล้ว"
                : "บัญชีนี้ยังไม่ได้รับการยืนยันอีเมล บางฟังก์ชันอาจต้องใช้การยืนยันก่อน"}
            </p>
          </div>

          <span
            className={[
              "vq-profile-security-status",
              user.emailVerified ? "is-verified" : "is-unverified",
            ].join(" ")}
          >
            {user.emailVerified ? "ยืนยันแล้ว" : "รอยืนยัน"}
          </span>
        </div>

        <div className="vq-profile-security-card">
          <div className="vq-profile-security-icon">◷</div>

          <div className="vq-profile-security-content">
            <h3>วันที่สร้างบัญชี</h3>
            <p>วันที่บัญชีนี้ถูกสร้างขึ้นในระบบ</p>
          </div>

          <strong className="vq-profile-date">
            {formatDate(user.createdAt)}
          </strong>
        </div>

        <div className="vq-profile-security-card">
          <div className="vq-profile-security-icon">↻</div>

          <div className="vq-profile-security-content">
            <h3>อัปเดตข้อมูลล่าสุด</h3>
            <p>วันที่ข้อมูลบัญชีถูกแก้ไขล่าสุดตามระบบ</p>
          </div>

          <strong className="vq-profile-date">
            {formatDate(user.updatedAt)}
          </strong>
        </div>
      </section>

      <section className="vq-profile-notice">
        <span className="vq-profile-notice-icon">i</span>
        <div>
          <h3>การแก้ไขข้อมูลบัญชี</h3>
          <p>
            หน้านี้แสดงข้อมูลจากระบบจริงในโหมดอ่านอย่างเดียว
            ฟังก์ชันแก้ไขโปรไฟล์และเปลี่ยนรหัสผ่านจะเพิ่มภายหลัง
            เมื่อกำหนดขั้นตอนการตรวจสอบสิทธิ์และการยืนยันตัวตนเรียบร้อยแล้ว
          </p>
        </div>
      </section>
    </div>
  );
}
