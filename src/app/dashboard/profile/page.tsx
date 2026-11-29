import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import ProfileImageEditor from "./profile-image-editor";
import ProfileCoverImageEditor from "./profile-cover-image-editor";
import "./profile.css";
import "./profile-follow-stats.css";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) return null;

  const user = session.user;

  const profileFields = [
    {
      label: "ชื่อที่แสดง",
      value: user.name || "ยังไม่ได้ตั้งชื่อ",
      description: "ชื่อที่ผู้ใช้งานและผู้สนับสนุนจะเห็นบนโปรไฟล์",
    },
    {
      label: "Username",
      value: user.username ? `@${user.username}` : "ยังไม่ได้ตั้ง Username",
      description: "ชื่อผู้ใช้สำหรับระบุตัวตนบน VEQARI",
    },
    {
      label: "ชื่อแสดงผล",
      value: user.displayUsername || "ยังไม่ได้ตั้งชื่อแสดงผล",
      description: "ชื่อที่ใช้แสดงแทน Username",
    },
  ];

  return (
    <div className="vq-profile">
      <section
        className="vq-profile-hero"
        aria-label="ตัวอย่างโปรไฟล์ครีเอเตอร์"
      >
        <ProfileCoverImageEditor
          userId={user.id}
          initialImage={null}
        />

        <div className="vq-profile-identity">
          <ProfileImageEditor
            initialImage={user.image ?? null}
            fallbackText={user.name?.trim().charAt(0).toUpperCase() || "V"}
            userId={user.id}
          />

          <div className="vq-profile-identity-info">
            <p className="vq-profile-identity-label">
              CREATOR PROFILE
            </p>

            <h2>{user.name || "ผู้ใช้งาน VEQARI"}</h2>

            <p>
              {user.displayUsername ||
                (user.username
                  ? `@${user.username}`
                  : "ยังไม่ได้ตั้งชื่อผู้ใช้")}
            </p>

            <div
              className="vq-profile-follow-stats"
              aria-label="สถิติการติดตาม"
            >
              <div className="vq-profile-follow-stat">
                <strong className="vq-profile-follow-stat-value">
                  —
                </strong>
                <span className="vq-profile-follow-stat-label">
                  ผู้ติดตาม
                </span>
              </div>

              <div className="vq-profile-follow-stat">
                <strong className="vq-profile-follow-stat-value">
                  —
                </strong>
                <span className="vq-profile-follow-stat-label">
                  กำลังติดตาม
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        className="vq-profile-section"
        aria-labelledby="vq-profile-details-title"
      >
        <div className="vq-profile-section-heading">
          <div>
            <p className="vq-profile-section-kicker">
              PUBLIC IDENTITY
            </p>

            <h2 id="vq-profile-details-title">
              ข้อมูลโปรไฟล์
            </h2>
          </div>

          <span className="vq-profile-readonly">
            อ่านอย่างเดียว
          </span>
        </div>

        <div className="vq-profile-fields">
          {profileFields.map((field) => (
            <article
              className="vq-profile-field"
              key={field.label}
            >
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

      <section className="vq-profile-notice">
        <div>
          <h3>เกี่ยวกับการบันทึกภาพ</h3>

          <p>
            เครื่องมือภาพโปรไฟล์และภาพหน้าปกที่ใช้อยู่เป็นระบบทดสอบ
            ภาพหน้าปกจัดเก็บใน Browser Storage ของอุปกรณ์และเบราว์เซอร์นี้
            ยังไม่ซิงก์ไปยังบัญชีหรืออุปกรณ์อื่น
          </p>
        </div>
      </section>
    </div>
  );
}