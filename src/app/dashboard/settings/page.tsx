
"use client";

import Link from "next/link";
import { useState } from "react";
import "./settings.css";
import "./settings-account-management.css";
import LogoutButton from "../logout-button";

type SettingsTab = "account" | "security" | "notifications" | "privacy";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [siteNotifications, setSiteNotifications] = useState(true);
  const [productUpdates, setProductUpdates] = useState(false);
  const [showDemoNotice, setShowDemoNotice] = useState(false);

  const tabs: { id: SettingsTab; icon: string; label: string; description: string }[] = [
    {
      id: "account",
      icon: "◉",
      label: "ข้อมูลบัญชี",
      description: "Account information",
    },
    {
      id: "security",
      icon: "⌑",
      label: "ความปลอดภัย",
      description: "Security",
    },
    {
      id: "notifications",
      icon: "♧",
      label: "การแจ้งเตือน",
      description: "Notifications",
    },
    {
      id: "privacy",
      icon: "◇",
      label: "ความเป็นส่วนตัว",
      description: "Privacy & account",
    },
  ];

  function showNotImplementedNotice() {
    setShowDemoNotice(true);
  }

  return (
    <div className="vq-settings">
      <section className="vq-settings-heading">
        <div>
          <div className="vq-settings-eyebrow">
            <span />
            CREATOR WORKSPACE / ACCOUNT SETTINGS
          </div>
          <h1>ตั้งค่า</h1>
          <p>
            จัดการข้อมูลบัญชี ความปลอดภัย และการตั้งค่าประสบการณ์ใช้งาน VEQARI Donate
          </p>
        </div>
        <span className="vq-settings-demo-badge">
          <span />
          โครงสร้างตัวอย่าง
        </span>
      </section>

      <section className="vq-settings-notice">
        <span className="vq-settings-notice-icon">i</span>
        <div>
          <strong>หน้านี้ยังอยู่ในขั้นตอนวางโครงสร้าง</strong>
          <p>
            ตัวเลือกการแจ้งเตือนทำงานได้เฉพาะภายในหน้าจอนี้
            ยังไม่มีการบันทึกลงบัญชีหรือฐานข้อมูล และยังไม่มีการเปลี่ยนแปลงความปลอดภัยจริง
          </p>
        </div>
      </section>

      {showDemoNotice ? (
        <div className="vq-settings-feedback" role="status">
          <span>i</span>
          ฟังก์ชันนี้ยังไม่เปิดใช้งานจริง จะเชื่อมต่อในขั้นตอนพัฒนาระบบ
          <button
            type="button"
            aria-label="ปิดข้อความ"
            onClick={() => setShowDemoNotice(false)}
          >
            ×
          </button>
        </div>
      ) : null}

      <div className="vq-settings-layout">
        <aside className="vq-settings-menu" aria-label="หมวดการตั้งค่า">
          <div className="vq-settings-menu-heading">
            <span>การตั้งค่าบัญชี</span>
            <small>ACCOUNT PREFERENCES</small>
          </div>

          {tabs.map((tab) => (
            <button
              type="button"
              key={tab.id}
              className={[
                "vq-settings-menu-item",
                activeTab === tab.id ? "is-active" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-current={activeTab === tab.id ? "page" : undefined}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="vq-settings-menu-icon">{tab.icon}</span>
              <span className="vq-settings-menu-copy">
                <strong>{tab.label}</strong>
                <small>{tab.description}</small>
              </span>
              {activeTab === tab.id ? (
                <span className="vq-settings-menu-indicator" />
              ) : null}
            </button>
          ))}

          <div className="vq-settings-menu-footer">
            <span className="vq-settings-status-dot" />
            <span>VEQARI DONATE V.1</span>
          </div>
        </aside>

        <div className="vq-settings-content">
          {activeTab === "account" ? (
            <section className="vq-settings-section">
              <div className="vq-settings-section-heading">
                <div>
                  <h2>ข้อมูลบัญชี</h2>
                  <p>ข้อมูลพื้นฐานที่ใช้ระบุบัญชีของคุณในระบบ</p>
                </div>
                <span className="vq-settings-section-icon">◉</span>
              </div>

              <div className="vq-settings-profile">
                <div className="vq-settings-avatar">V</div>
                <div className="vq-settings-profile-copy">
                  <strong>ข้อมูลโปรไฟล์</strong>
                  <span>
                    สามารถดูข้อมูลบัญชีปัจจุบันได้จากหน้าโปรไฟล์ของฉัน
                  </span>
                </div>
                <Link href="/dashboard/profile" className="vq-settings-secondary-link">
                  ดูโปรไฟล์
                  <span>↗</span>
                </Link>
              </div>

              <div className="vq-settings-field-list">
                <div className="vq-settings-field">
                  <div>
                    <strong>ชื่อที่แสดง</strong>
                    <span>ชื่อที่ใช้แสดงในบัญชี VEQARI Donate</span>
                  </div>
                  <span className="vq-settings-field-value">จัดการที่หน้าโปรไฟล์</span>
                </div>
                <div className="vq-settings-field">
                  <div>
                    <strong>อีเมลบัญชี</strong>
                    <span>อีเมลที่ใช้เข้าสู่ระบบและรับการติดต่อ</span>
                  </div>
                  <span className="vq-settings-field-value">จัดการที่หน้าโปรไฟล์</span>
                </div>
                <div className="vq-settings-field">
                  <div>
                    <strong>ชื่อผู้ใช้</strong>
                    <span>ชื่อสำหรับระบุบัญชีของคุณ</span>
                  </div>
                  <span className="vq-settings-field-value">จัดการที่หน้าโปรไฟล์</span>
                </div>
              </div>

              <div className="vq-settings-inline-notice">
                <span>i</span>
                <p>
                  ข้อมูลบัญชีจริงจะอ่านจากระบบยืนยันตัวตน
                  หน้านี้ยังไม่เปิดให้แก้ไขข้อมูลโดยตรง
                </p>
              </div>
            </section>
          ) : null}

          {activeTab === "security" ? (
            <section className="vq-settings-section">
              <div className="vq-settings-section-heading">
                <div>
                  <h2>ความปลอดภัย</h2>
                  <p>การเข้าสู่ระบบและการปกป้องบัญชีของคุณ</p>
                </div>
                <span className="vq-settings-section-icon">⌑</span>
              </div>

              <div className="vq-settings-security-card">
                <span className="vq-settings-security-icon">✦</span>
                <div>
                  <strong>รหัสผ่าน</strong>
                  <p>
                    การเปลี่ยนรหัสผ่านจะต้องเชื่อมกับระบบยืนยันตัวตน
                    เพื่อให้ดำเนินการได้อย่างปลอดภัย
                  </p>
                </div>
                <button type="button" onClick={showNotImplementedNotice}>
                  ยังไม่เปิดใช้
                </button>
              </div>

              <div className="vq-settings-security-card">
                <span className="vq-settings-security-icon">◎</span>
                <div>
                  <strong>เซสชันการเข้าสู่ระบบ</strong>
                  <p>
                    พื้นที่สำหรับตรวจสอบอุปกรณ์และเซสชันที่เข้าสู่ระบบบัญชี
                  </p>
                </div>
                <button type="button" onClick={showNotImplementedNotice}>
                  เร็ว ๆ นี้
                </button>
              </div>

              <div className="vq-settings-security-card">
                <span className="vq-settings-security-icon">✓</span>
                <div>
                  <strong>การยืนยันอีเมล</strong>
                  <p>
                    ตรวจสอบสถานะการยืนยันอีเมลได้จากหน้าโปรไฟล์
                  </p>
                </div>
                <Link href="/dashboard/profile" className="vq-settings-secondary-link">
                  ดูสถานะ <span>↗</span>
                </Link>
              </div>
            </section>
          ) : null}

          {activeTab === "notifications" ? (
            <section className="vq-settings-section">
              <div className="vq-settings-section-heading">
                <div>
                  <h2>การแจ้งเตือน</h2>
                  <p>เลือกประเภทการแจ้งเตือนที่ต้องการในตัวอย่างนี้</p>
                </div>
                <span className="vq-settings-section-icon">♧</span>
              </div>

              <div className="vq-settings-preference">
                <div>
                  <strong>การแจ้งเตือนภายในเว็บไซต์</strong>
                  <p>ใช้สำหรับการแจ้งเตือนใน Notification Center</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={siteNotifications}
                  aria-label="การแจ้งเตือนภายในเว็บไซต์"
                  className={[
                    "vq-settings-switch",
                    siteNotifications ? "is-on" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setSiteNotifications((value) => !value)}
                >
                  <span />
                </button>
              </div>

              <div className="vq-settings-preference">
                <div>
                  <strong>การแจ้งเตือนทางอีเมล</strong>
                  <p>ใช้สำหรับข่าวสารหรือการแจ้งเตือนที่ส่งทางอีเมล</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={emailNotifications}
                  aria-label="การแจ้งเตือนทางอีเมล"
                  className={[
                    "vq-settings-switch",
                    emailNotifications ? "is-on" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setEmailNotifications((value) => !value)}
                >
                  <span />
                </button>
              </div>

              <div className="vq-settings-preference">
                <div>
                  <strong>ข่าวสารและการอัปเดตผลิตภัณฑ์</strong>
                  <p>รับข้อมูลเกี่ยวกับฟีเจอร์ใหม่และการปรับปรุงบริการ</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={productUpdates}
                  aria-label="ข่าวสารและการอัปเดตผลิตภัณฑ์"
                  className={[
                    "vq-settings-switch",
                    productUpdates ? "is-on" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setProductUpdates((value) => !value)}
                >
                  <span />
                </button>
              </div>

              <div className="vq-settings-inline-notice">
                <span>i</span>
                <p>
                  ตัวเลือกเหล่านี้เป็นการทดลองใช้งานในหน้านี้เท่านั้น
                  เมื่อออกจากหน้าหรือโหลดใหม่ ค่าจะไม่ถูกบันทึก
                </p>
              </div>
            </section>
          ) : null}

          {activeTab === "privacy" ? (
            <section className="vq-settings-section">
              <div className="vq-settings-section-heading">
                <div>
                  <h2>ความเป็นส่วนตัวและบัญชี</h2>
                  <p>ข้อมูลและการจัดการบัญชีของคุณ</p>
                </div>
                <span className="vq-settings-section-icon">◇</span>
              </div>

              <div className="vq-settings-privacy-card">
                <span className="vq-settings-security-icon">▤</span>
                <div>
                  <strong>นโยบายความเป็นส่วนตัว</strong>
                  <p>
                    พื้นที่สำหรับอ่านรายละเอียดการจัดเก็บและใช้งานข้อมูลส่วนบุคคล
                  </p>
                </div>
                <button type="button" onClick={showNotImplementedNotice}>
                  เร็ว ๆ นี้
                </button>
              </div>

              <div className="vq-settings-privacy-card">
                <span className="vq-settings-security-icon">⇩</span>
                <div>
                  <strong>ขอข้อมูลบัญชี</strong>
                  <p>
                    พื้นที่สำหรับขอสำเนาข้อมูลที่เกี่ยวข้องกับบัญชีของคุณ
                  </p>
                </div>
                <button type="button" onClick={showNotImplementedNotice}>
                  ยังไม่เปิดใช้
                </button>
              </div>

              <div className="vq-settings-danger-zone">
                <div>
                  <strong>การลบบัญชี</strong>
                  <p>
                    การลบบัญชีต้องมีขั้นตอนยืนยันตัวตนและตรวจสอบข้อมูลที่เกี่ยวข้องก่อน
                  </p>
                </div>
                <button type="button" onClick={showNotImplementedNotice}>
                  ยังไม่เปิดให้ลบ
                </button>
              </div>
            </section>
          ) : null}

          <section className="vq-settings-section vq-settings-account-management">
            <div className="vq-settings-section-heading">
              <div>
                <h2>การจัดการบัญชี</h2>
                <p>จัดการการเข้าใช้งานบัญชี VEQARI Donate บนอุปกรณ์นี้</p>
              </div>
              <span className="vq-settings-section-icon" aria-hidden="true">↪</span>
            </div>

            <div className="vq-settings-security-card">
              <span className="vq-settings-security-icon" aria-hidden="true">↪</span>
              <div>
                <strong>ออกจากระบบ</strong>
                <p>
                  ออกจากบัญชี VEQARI Donate บนอุปกรณ์นี้
                  คุณจะต้องเข้าสู่ระบบอีกครั้งเมื่อต้องการใช้งาน
                </p>
              </div>
              <LogoutButton />
            </div>
          </section>

          <div className="vq-settings-footer">
            <span>VEQARI DONATE V.1</span>
            <span>การตั้งค่าบางส่วนยังไม่เปิดใช้งานจริง</span>
          </div>
        </div>
      </div>
    </div>
  );
}
