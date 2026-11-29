
"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  CreatorDirectory,
  useCreatorDirectory,
} from "@/components/creator-directory";
import "./home-discovery.css";

const previewFeatures = [
  {
    title: "Donation Page",
    description:
      "หน้ารับโดเนทแยกจากโปรไฟล์ พร้อมแนวทางปรับธีมในขอบเขตที่ระบบอนุญาต",
  },
  {
    title: "Creator Dashboard",
    description:
      "ภาพรวมรายการโดเนท ประวัติธุรกรรม การแจ้งเตือน และสถานะระบบ",
  },
  {
    title: "OBS Widgets",
    description:
      "วางแผน Browser Source แยก 5 รายการ พร้อมระบบทดสอบที่ไม่ปะปนกับข้อมูลจริง",
  },
];

export default function GuestHomepage() {
  const [searchQuery, setSearchQuery] = useState("");
  const directory = useCreatorDirectory(searchQuery);

  return (
    <main className="site-shell">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="VEQARI Donate home">
          <Image
            src="/images/veqari.png"
            alt="VEQARI DONATE"
            width={160}
            height={48}
            className="brand-logo"
            priority
          />
        </Link>

        <nav className="nav-links" aria-label="เมนูหลัก">
          <a href="#features">ฟีเจอร์</a>
          <a href="#about">เกี่ยวกับเรา</a>
          <Link className="nav-login" href="/login">
            เข้าสู่ระบบ
          </Link>
          <Link className="nav-cta" href="/register">
            สมัครสมาชิก
          </Link>
        </nav>
      </header>

      <section className="hero" id="about">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="status-dot" aria-hidden="true" />
            CREATOR SUPPORT PLATFORM
          </div>

          <h1>
            ทุกแรงสนับสนุน
            <br />
            <span>มีความหมาย</span>
          </h1>

          <p className="hero-description">
            พื้นที่สำหรับสตรีมเมอร์ในการรับแรงสนับสนุน จัดการโดเนท
            และเชื่อมต่อประสบการณ์บนสตรีมไว้ในระบบเดียว
          </p>

          <div className="hero-actions">
            <a className="button button-primary" href="#features">
              สำรวจแนวคิด
            </a>
            <a className="button button-secondary" href="#preview">
              ดูภาพรวมระบบ
            </a>
          </div>

          <p className="preview-note">
            เว็บไซต์ตัวอย่างระหว่างพัฒนา — ยังไม่เปิดรับชำระเงินจริง
          </p>
        </div>

        <div
          className="hero-visual"
          aria-label="ภาพตัวอย่างแดชบอร์ด VEQARI Donate"
        >
          <div className="visual-glow" />

          <div className="dashboard-card">
            <div className="mock-topline">
              <div className="mock-brand">
                <span>CREATOR OVERVIEW</span>
              </div>
              <span className="preview-chip">PREVIEW</span>
            </div>

            <div className="mock-heading">ภาพรวมช่องของคุณ</div>
            <div className="mock-subheading">
              ตัวอย่างหน้าจอ · ข้อมูลจำลอง
            </div>

            <div className="mock-metrics">
              <div className="metric-card">
                <span>ยอดโดเนทที่ยืนยันแล้ว</span>
                <strong>—</strong>
                <small>ยังไม่มีข้อมูลจริง</small>
              </div>

              <div className="metric-card">
                <span>สถานะระบบ</span>
                <strong className="metric-pending">Preview</strong>
                <small>ยังไม่ได้เชื่อมต่อบริการ</small>
              </div>
            </div>

            <div className="mock-chart">
              <div className="chart-head">
                <span>ภาพรวมกิจกรรม</span>
                <span>ตัวอย่าง UI</span>
              </div>

              <div className="chart-lines" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>

              <svg
                className="chart-svg"
                viewBox="0 0 440 100"
                role="img"
                aria-label="เส้นกราฟตัวอย่างโดยไม่มีข้อมูลรายได้จริง"
              >
                <defs>
                  <linearGradient
                    id="chartFill"
                    x1="0"
                    x2="0"
                    y1="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#E879D8" />
                    <stop
                      offset="100%"
                      stopColor="#A78BFA"
                      stopOpacity="0"
                    />
                  </linearGradient>
                </defs>

                <path
                  d="M4 78 C38 75 42 48 78 58 S124 80 155 52 S208 66 238 37 S284 55 318 29 S370 47 436 12"
                  fill="none"
                  stroke="#C8A0E8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                <path
                  d="M4 78 C38 75 42 48 78 58 S124 80 155 52 S208 66 238 37 S284 55 318 29 S370 47 436 12 L436 100 L4 100 Z"
                  fill="url(#chartFill)"
                  opacity=".3"
                />
              </svg>

              <div className="chart-labels">
                <span>จ.</span>
                <span>อ.</span>
                <span>พ.</span>
                <span>พฤ.</span>
                <span>ศ.</span>
                <span>ส.</span>
                <span>อา.</span>
              </div>
            </div>

            <div className="mock-footer">
              <span>
                <i className="footer-dot" />
                ระบบตัวอย่าง
              </span>
              <span>VEQARI DONATE V.1</span>
            </div>
          </div>

          <div className="floating-tag">
            <span>
              <strong>Designed for creators</strong>
              <small>ออกแบบเพื่อสตรีมเมอร์</small>
            </span>
          </div>
        </div>
      </section>

      <section
        className="home-discovery"
        id="discover"
        aria-labelledby="discover-title"
      >
        <div className="home-discovery-heading">
          <div>
            <p className="eyebrow">FIND YOUR CREATOR</p>
            <h2 id="discover-title">ค้นหาสตรีมเมอร์</h2>
            <p className="home-discovery-description">
              ค้นหาด้วย Username, ชื่อ Creator หรือ Slug
              จากบัญชีที่ยืนยันอีเมลและเปิดเผยต่อสาธารณะได้
            </p>
          </div>
        </div>

        <form
          className="home-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            directory.submit();
          }}
        >
          <span className="home-search-icon" aria-hidden="true">
            ⌕
          </span>

          <label className="sr-only" htmlFor="streamer-search">
            ค้นหาด้วย Username หรือ Display Name
          </label>

          <input
            id="streamer-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="ค้นหา Username, Creator หรือ Slug..."
            autoComplete="off"
            aria-controls="guest-creator-directory"
          />

          {searchQuery && (
            <button
              className="home-search-clear"
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="ล้างคำค้นหา"
            >
              ล้าง
            </button>
          )}
        </form>

        <div
          id="guest-creator-directory"
          className="home-creator-directory-shell"
        >
          <CreatorDirectory
            state={directory}
            query={searchQuery.trim()}
            variant="guest"
          />
        </div>
      </section>

      <section className="feature-section" id="features">
        <div className="section-heading">
          <div>
            <p className="eyebrow">BUILT AROUND YOUR STREAM</p>
            <h2>เครื่องมือที่ทำงานร่วมกัน</h2>
          </div>

          <p>
            เริ่มจากประสบการณ์ที่ชัดเจน
            แล้วต่อยอดสู่ระบบที่เชื่อถือได้
          </p>
        </div>

        <div className="feature-grid">
          {previewFeatures.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="preview-banner" id="preview">
        <div>
          <p className="eyebrow">IN DEVELOPMENT</p>
          <h2>เรากำลังสร้างประสบการณ์ใหม่สำหรับครีเอเตอร์</h2>
          <p>
            นี่คือโครงหน้าเริ่มต้นสำหรับตรวจสอบทิศทาง UI เท่านั้น
            ยังไม่มีระบบบัญชีหรือธุรกรรมจริง
          </p>
        </div>
      </section>

      <footer className="footer veqari-footer" id="contact">
        <div className="veqari-footer-top">
          <div className="veqari-footer-brand-block">
            <Link className="footer-brand" href="/">
              <Image
                src="/images/veqari.png"
                alt="VEQARI DONATE"
                width={150}
                height={45}
                className="footer-brand-logo"
              />
            </Link>

            <p>พื้นที่สนับสนุนครีเอเตอร์ ที่ออกแบบมาเพื่อการสตรีม</p>
          </div>

          <div className="veqari-footer-column">
            <h3>บริการและข้อมูล</h3>
            <a href="#discover">ค้นหาสตรีมเมอร์</a>
            <a href="#features">เครื่องมือสำหรับครีเอเตอร์</a>
            <a href="#preview">เกี่ยวกับ VEQARI</a>
          </div>

          <div className="veqari-footer-column">
            <h3>ติดต่อเรา</h3>
            <a
              href="https://www.facebook.com/profile.php?id=61594575855527"
              target="_blank"
              rel="noreferrer"
            >
              Facebook Page
            </a>
            <a href="mailto:luminatechnologies.th@gmail.com">
              luminatechnologies.th@gmail.com
            </a>
            <a href="tel:0988790570">098-879-0570</a>
          </div>
        </div>

        <div className="veqari-footer-bottom">
          <span>© 2026 VEQARI DONATE. All rights reserved.</span>

          <span>
            ผลิตภัณฑ์โดย{" "}
            <a
              href="https://lumina-website.vercel.app"
              target="_blank"
              rel="noreferrer"
            >
              LUMINA TECHNOLOGIES CO., LTD.
            </a>
          </span>
        </div>
      </footer>
    </main>
  );
}
