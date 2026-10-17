
"use client";

import { useMemo, useState } from "react";
import "./donors.css";

type Donor = {
  id: string;
  name: string;
  amount: number;
  donationCount: number;
  message: string;
  date: string;
  anonymous: boolean;
};

type DonorFilter = "all" | "returning" | "new" | "anonymous";

const demoDonors: Donor[] = [
  {
    id: "DNR-0006",
    name: "PixelNova",
    amount: 1000,
    donationCount: 8,
    message: "เป็นกำลังใจให้เสมอครับ",
    date: "2026-10-15T20:45:00+07:00",
    anonymous: false,
  },
  {
    id: "DNR-0005",
    name: "Lumi Supporter",
    amount: 500,
    donationCount: 4,
    message: "สู้ ๆ กับการสตรีมนะ",
    date: "2026-10-15T19:30:00+07:00",
    anonymous: false,
  },
  {
    id: "DNR-0004",
    name: "Anonymous",
    amount: 300,
    donationCount: 1,
    message: "ขอบคุณสำหรับความสนุกครับ",
    date: "2026-10-15T18:10:00+07:00",
    anonymous: true,
  },
  {
    id: "DNR-0003",
    name: "BlueWhale",
    amount: 200,
    donationCount: 3,
    message: "ติดตามมานานแล้ว",
    date: "2026-10-14T21:20:00+07:00",
    anonymous: false,
  },
  {
    id: "DNR-0002",
    name: "NekoStream",
    amount: 150,
    donationCount: 1,
    message: "โดเนทเล็ก ๆ น้อย ๆ ครับ",
    date: "2026-10-14T20:05:00+07:00",
    anonymous: false,
  },
  {
    id: "DNR-0001",
    name: "Mild Creator Fan",
    amount: 450,
    donationCount: 2,
    message: "ขอให้วันนี้เป็นวันที่ดี",
    date: "2026-10-13T19:15:00+07:00",
    anonymous: false,
  },
];

const filterOptions: { value: DonorFilter; label: string }[] = [
  { value: "all", label: "ผู้สนับสนุนทั้งหมด" },
  { value: "returning", label: "สนับสนุนซ้ำ" },
  { value: "new", label: "สนับสนุนครั้งแรก" },
  { value: "anonymous", label: "ไม่เปิดเผยชื่อ" },
];

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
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

export default function DonorsPage() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DonorFilter>("all");

  const filteredDonors = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return demoDonors.filter((donor) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        donor.name.toLowerCase().includes(normalizedSearch) ||
        donor.id.toLowerCase().includes(normalizedSearch) ||
        donor.message.toLowerCase().includes(normalizedSearch);

      let matchesFilter = true;

      if (filter === "returning") {
        matchesFilter = donor.donationCount > 1 && !donor.anonymous;
      } else if (filter === "new") {
        matchesFilter = donor.donationCount === 1 && !donor.anonymous;
      } else if (filter === "anonymous") {
        matchesFilter = donor.anonymous;
      }

      return matchesSearch && matchesFilter;
    });
  }, [search, filter]);

  const totalAmount = demoDonors.reduce(
    (total, donor) => total + donor.amount,
    0,
  );

  const returningDonors = demoDonors.filter(
    (donor) => donor.donationCount > 1 && !donor.anonymous,
  ).length;

  const anonymousDonors = demoDonors.filter(
    (donor) => donor.anonymous,
  ).length;

  return (
    <div className="vq-donors">
      <section className="vq-donors-heading">
        <div>
          <div className="vq-donors-eyebrow">
            <span className="vq-donors-eyebrow-dot" />
            CREATOR TOOLS / DONOR RECORDS
          </div>

          <h1>ผู้สนับสนุน</h1>

          <p>
            ดูรายชื่อผู้สนับสนุน ยอดโดเนท และข้อความที่ส่งมาพร้อมการสนับสนุน
          </p>
        </div>

        <span className="vq-donors-demo-badge">
          <span />
          ข้อมูลตัวอย่าง
        </span>
      </section>

      <section className="vq-donors-notice" aria-label="คำชี้แจงข้อมูล">
        <span className="vq-donors-notice-icon">i</span>
        <div>
          <strong>โหมดแสดงตัวอย่าง</strong>
          <p>
            รายการทั้งหมดในหน้านี้เป็นข้อมูลจำลองสำหรับทดสอบหน้าจอ
            ยังไม่ได้ดึงจากธุรกรรมจริงหรือฐานข้อมูล
          </p>
        </div>
      </section>

      <section className="vq-donors-stats" aria-label="สรุปข้อมูลตัวอย่าง">
        <article className="vq-donors-stat-card">
          <div className="vq-donors-stat-top">
            <span className="vq-donors-stat-icon is-blue">◎</span>
            <span className="vq-donors-stat-label">รายการตัวอย่าง</span>
          </div>
          <strong className="vq-donors-stat-value">
            {demoDonors.length}
          </strong>
          <span className="vq-donors-stat-detail">
            รายการในหน้าทดลอง
          </span>
        </article>

        <article className="vq-donors-stat-card">
          <div className="vq-donors-stat-top">
            <span className="vq-donors-stat-icon is-cyan">฿</span>
            <span className="vq-donors-stat-label">ยอดรวมตัวอย่าง</span>
          </div>
          <strong className="vq-donors-stat-value">
            {formatCurrency(totalAmount)}
          </strong>
          <span className="vq-donors-stat-detail">
            รวมยอดของรายการจำลองเท่านั้น
          </span>
        </article>

        <article className="vq-donors-stat-card">
          <div className="vq-donors-stat-top">
            <span className="vq-donors-stat-icon is-purple">↻</span>
            <span className="vq-donors-stat-label">ผู้สนับสนุนซ้ำ</span>
          </div>
          <strong className="vq-donors-stat-value">
            {returningDonors}
          </strong>
          <span className="vq-donors-stat-detail">
            จากข้อมูลตัวอย่าง
          </span>
        </article>

        <article className="vq-donors-stat-card">
          <div className="vq-donors-stat-top">
            <span className="vq-donors-stat-icon is-pink">◌</span>
            <span className="vq-donors-stat-label">ไม่เปิดเผยชื่อ</span>
          </div>
          <strong className="vq-donors-stat-value">
            {anonymousDonors}
          </strong>
          <span className="vq-donors-stat-detail">
            จากข้อมูลตัวอย่าง
          </span>
        </article>
      </section>

      <section className="vq-donors-records">
        <div className="vq-donors-records-heading">
          <div>
            <h2>ประวัติผู้สนับสนุน</h2>
            <p>ค้นหาและกรองรายการตัวอย่างได้จากด้านล่าง</p>
          </div>

          <span className="vq-donors-record-count">
            {filteredDonors.length} รายการ
          </span>
        </div>

        <div className="vq-donors-toolbar">
          <label className="vq-donors-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ค้นหาชื่อ รหัส หรือข้อความ..."
              aria-label="ค้นหาผู้สนับสนุน"
            />
            {search ? (
              <button
                type="button"
                className="vq-donors-clear-search"
                onClick={() => setSearch("")}
                aria-label="ล้างคำค้นหา"
              >
                ×
              </button>
            ) : null}
          </label>

          <label className="vq-donors-filter">
            <span>ตัวกรอง</span>
            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as DonorFilter)
              }
              aria-label="กรองประเภทผู้สนับสนุน"
            >
              {filterOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="vq-donors-table-wrap">
          <table className="vq-donors-table">
            <thead>
              <tr>
                <th>ผู้สนับสนุน</th>
                <th>ยอดโดเนทล่าสุด</th>
                <th>จำนวนครั้ง</th>
                <th>ข้อความ</th>
                <th>วันที่และเวลา</th>
              </tr>
            </thead>
            <tbody>
              {filteredDonors.map((donor) => (
                <tr key={donor.id}>
                  <td>
                    <div className="vq-donors-person">
                      <span
                        className={[
                          "vq-donors-avatar",
                          donor.anonymous ? "is-anonymous" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {donor.anonymous
                          ? "?"
                          : donor.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="vq-donors-person-copy">
                        <strong>{donor.name}</strong>
                        <small>{donor.id}</small>
                        {donor.anonymous ? (
                          <span className="vq-donors-tag is-anonymous">
                            ไม่เปิดเผยชื่อ
                          </span>
                        ) : donor.donationCount > 1 ? (
                          <span className="vq-donors-tag is-returning">
                            สนับสนุนซ้ำ
                          </span>
                        ) : (
                          <span className="vq-donors-tag is-new">
                            ครั้งแรก
                          </span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td>
                    <strong className="vq-donors-amount">
                      {formatCurrency(donor.amount)}
                    </strong>
                  </td>
                  <td>
                    <span className="vq-donors-count">
                      {donor.donationCount} ครั้ง
                    </span>
                  </td>
                  <td>
                    <span className="vq-donors-message">
                      {donor.message || "ไม่มีข้อความ"}
                    </span>
                  </td>
                  <td>
                    <span className="vq-donors-date">
                      {formatDate(donor.date)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredDonors.length === 0 ? (
            <div className="vq-donors-empty">
              <span>⌕</span>
              <strong>ไม่พบรายการที่ตรงกัน</strong>
              <p>ลองเปลี่ยนคำค้นหาหรือตัวกรองแล้วค้นหาอีกครั้ง</p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                ล้างตัวกรอง
              </button>
            </div>
          ) : null}
        </div>

        <div className="vq-donors-table-footer">
          <span>
            แสดง {filteredDonors.length} จาก {demoDonors.length} รายการตัวอย่าง
          </span>
          <span>ข้อมูลนี้ไม่ใช่ยอดรับเงินจริง</span>
        </div>
      </section>
    </div>
  );
}
