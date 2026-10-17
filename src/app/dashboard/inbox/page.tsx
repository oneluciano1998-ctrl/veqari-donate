
"use client";

import { useMemo, useState } from "react";
import "./inbox.css";

type MessageStatus = "unread" | "read";

type DonationMessage = {
  id: string;
  donor: string;
  amount: number;
  message: string;
  date: string;
  anonymous: boolean;
  status: MessageStatus;
};

type InboxFilter = "all" | "unread" | "read";

const demoMessages: DonationMessage[] = [
  {
    id: "MSG-0006",
    donor: "PixelNova",
    amount: 1000,
    message: "เป็นกำลังใจให้เสมอครับ ติดตามทุกไลฟ์เลย",
    date: "2026-10-16T14:20:00+07:00",
    anonymous: false,
    status: "unread",
  },
  {
    id: "MSG-0005",
    donor: "Lumi Supporter",
    amount: 500,
    message: "สู้ ๆ กับการสตรีมนะครับ วันนี้สนุกมาก",
    date: "2026-10-16T13:45:00+07:00",
    anonymous: false,
    status: "unread",
  },
  {
    id: "MSG-0004",
    donor: "Anonymous",
    amount: 300,
    message: "ขอบคุณที่ทำคอนเทนต์ดี ๆ มาให้ดูครับ",
    date: "2026-10-15T21:10:00+07:00",
    anonymous: true,
    status: "read",
  },
  {
    id: "MSG-0003",
    donor: "BlueWhale",
    amount: 200,
    message: "ติดตามมานานแล้ว เป็นกำลังใจให้ครับ",
    date: "2026-10-15T20:30:00+07:00",
    anonymous: false,
    status: "read",
  },
  {
    id: "MSG-0002",
    donor: "NekoStream",
    amount: 150,
    message: "โดเนทเล็ก ๆ น้อย ๆ ขอให้ยอดผู้ติดตามเพิ่มขึ้นเรื่อย ๆ",
    date: "2026-10-15T19:05:00+07:00",
    anonymous: false,
    status: "unread",
  },
  {
    id: "MSG-0001",
    donor: "Mild Creator Fan",
    amount: 450,
    message: "ขอให้วันนี้เป็นวันที่ดีนะ",
    date: "2026-10-14T18:15:00+07:00",
    anonymous: false,
    status: "read",
  },
];

const filterOptions: { value: InboxFilter; label: string }[] = [
  { value: "all", label: "ข้อความทั้งหมด" },
  { value: "unread", label: "ยังไม่อ่าน" },
  { value: "read", label: "อ่านแล้ว" },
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

export default function DonationInboxPage() {
  const [messages, setMessages] = useState(demoMessages);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");

  const unreadCount = messages.filter(
    (message) => message.status === "unread",
  ).length;

  const readCount = messages.filter(
    (message) => message.status === "read",
  ).length;

  const totalAmount = messages.reduce(
    (total, message) => total + message.amount,
    0,
  );

  const filteredMessages = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return messages.filter((message) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        message.donor.toLowerCase().includes(normalizedSearch) ||
        message.id.toLowerCase().includes(normalizedSearch) ||
        message.message.toLowerCase().includes(normalizedSearch);

      const matchesFilter =
        filter === "all" || message.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [messages, search, filter]);

  function toggleMessageStatus(id: string) {
    setMessages((currentMessages) =>
      currentMessages.map((message) =>
        message.id === id
          ? {
              ...message,
              status:
                message.status === "unread" ? "read" : "unread",
            }
          : message,
      ),
    );
  }

  function markAllAsRead() {
    setMessages((currentMessages) =>
      currentMessages.map((message) => ({
        ...message,
        status: "read",
      })),
    );
  }

  function resetDemoMessages() {
    setMessages(demoMessages);
    setSearch("");
    setFilter("all");
  }

  return (
    <div className="vq-inbox">
      <section className="vq-inbox-heading">
        <div>
          <div className="vq-inbox-eyebrow">
            <span className="vq-inbox-eyebrow-dot" />
            CREATOR TOOLS / DONATION INBOX
          </div>
          <h1>กล่องข้อความ</h1>
          <p>
            จัดการข้อความจากผู้สนับสนุนและตรวจสอบรายการโดเนทในที่เดียว
          </p>
        </div>

        <span className="vq-inbox-demo-badge">
          <span />
          ข้อมูลตัวอย่าง
        </span>
      </section>

      <section className="vq-inbox-notice">
        <span className="vq-inbox-notice-icon">i</span>
        <div>
          <strong>โหมดแสดงตัวอย่าง</strong>
          <p>
            ข้อความและยอดเงินในหน้านี้เป็นข้อมูลจำลอง
            สถานะการอ่านจะเปลี่ยนเฉพาะในหน้าปัจจุบันและยังไม่บันทึกถาวร
          </p>
        </div>
      </section>

      <section className="vq-inbox-stats" aria-label="สรุปกล่องข้อความ">
        <article className="vq-inbox-stat-card">
          <div className="vq-inbox-stat-top">
            <span className="vq-inbox-stat-icon is-blue">▤</span>
            <span className="vq-inbox-stat-label">ข้อความทั้งหมด</span>
          </div>
          <strong className="vq-inbox-stat-value">
            {messages.length}
          </strong>
          <span className="vq-inbox-stat-detail">
            รายการตัวอย่าง
          </span>
        </article>

        <article className="vq-inbox-stat-card">
          <div className="vq-inbox-stat-top">
            <span className="vq-inbox-stat-icon is-pink">●</span>
            <span className="vq-inbox-stat-label">ยังไม่อ่าน</span>
          </div>
          <strong className="vq-inbox-stat-value">
            {unreadCount}
          </strong>
          <span className="vq-inbox-stat-detail">
            ข้อความที่ยังไม่ได้ทำเครื่องหมายว่าอ่านแล้ว
          </span>
        </article>

        <article className="vq-inbox-stat-card">
          <div className="vq-inbox-stat-top">
            <span className="vq-inbox-stat-icon is-cyan">✓</span>
            <span className="vq-inbox-stat-label">อ่านแล้ว</span>
          </div>
          <strong className="vq-inbox-stat-value">
            {readCount}
          </strong>
          <span className="vq-inbox-stat-detail">
            สถานะในหน้าตัวอย่างนี้
          </span>
        </article>

        <article className="vq-inbox-stat-card">
          <div className="vq-inbox-stat-top">
            <span className="vq-inbox-stat-icon is-purple">฿</span>
            <span className="vq-inbox-stat-label">ยอดรวมตัวอย่าง</span>
          </div>
          <strong className="vq-inbox-stat-value">
            {formatCurrency(totalAmount)}
          </strong>
          <span className="vq-inbox-stat-detail">
            ไม่ใช่ยอดรับเงินจริง
          </span>
        </article>
      </section>

      <section className="vq-inbox-panel">
        <div className="vq-inbox-panel-heading">
          <div>
            <h2>ข้อความจากผู้สนับสนุน</h2>
            <p>ค้นหา กรอง และเปลี่ยนสถานะการอ่านข้อความ</p>
          </div>

          <button
            type="button"
            className="vq-inbox-mark-all"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
          >
            ทำเครื่องหมายว่าอ่านทั้งหมด
          </button>
        </div>

        <div className="vq-inbox-toolbar">
          <label className="vq-inbox-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ค้นหาชื่อ รหัส หรือข้อความ..."
              aria-label="ค้นหาข้อความโดเนท"
            />
            {search ? (
              <button
                type="button"
                className="vq-inbox-clear-search"
                onClick={() => setSearch("")}
                aria-label="ล้างคำค้นหา"
              >
                ×
              </button>
            ) : null}
          </label>

          <label className="vq-inbox-filter">
            <span>ตัวกรอง</span>
            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as InboxFilter)
              }
              aria-label="กรองสถานะข้อความ"
            >
              {filterOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="vq-inbox-message-list">
          {filteredMessages.map((message) => (
            <article
              key={message.id}
              className={[
                "vq-inbox-message",
                message.status === "unread" ? "is-unread" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <div className="vq-inbox-message-avatar-wrap">
                <span
                  className={[
                    "vq-inbox-avatar",
                    message.anonymous ? "is-anonymous" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {message.anonymous
                    ? "?"
                    : message.donor.charAt(0).toUpperCase()}
                </span>
                {message.status === "unread" ? (
                  <span
                    className="vq-inbox-unread-dot"
                    aria-label="ยังไม่อ่าน"
                  />
                ) : null}
              </div>

              <div className="vq-inbox-message-content">
                <div className="vq-inbox-message-top">
                  <div className="vq-inbox-message-identity">
                    <strong>{message.donor}</strong>
                    <span className="vq-inbox-message-id">
                      {message.id}
                    </span>
                    {message.anonymous ? (
                      <span className="vq-inbox-tag is-anonymous">
                        ไม่เปิดเผยชื่อ
                      </span>
                    ) : null}
                    <span
                      className={[
                        "vq-inbox-tag",
                        message.status === "unread"
                          ? "is-unread"
                          : "is-read",
                      ].join(" ")}
                    >
                      {message.status === "unread"
                        ? "ยังไม่อ่าน"
                        : "อ่านแล้ว"}
                    </span>
                  </div>

                  <time
                    className="vq-inbox-message-date"
                    dateTime={message.date}
                  >
                    {formatDate(message.date)}
                  </time>
                </div>

                <p className="vq-inbox-message-text">
                  {message.message}
                </p>

                <div className="vq-inbox-message-bottom">
                  <span className="vq-inbox-donation-amount">
                    {formatCurrency(message.amount)}
                  </span>

                  <button
                    type="button"
                    className="vq-inbox-status-action"
                    onClick={() => toggleMessageStatus(message.id)}
                  >
                    {message.status === "unread"
                      ? "ทำเครื่องหมายว่าอ่านแล้ว"
                      : "ทำเครื่องหมายว่ายังไม่อ่าน"}
                  </button>
                </div>
              </div>
            </article>
          ))}

          {filteredMessages.length === 0 ? (
            <div className="vq-inbox-empty">
              <span>⌕</span>
              <strong>ไม่พบข้อความที่ตรงกัน</strong>
              <p>ลองเปลี่ยนคำค้นหาหรือตัวกรองแล้วค้นหาอีกครั้ง</p>
              <button type="button" onClick={resetDemoMessages}>
                รีเซ็ตข้อมูลตัวอย่าง
              </button>
            </div>
          ) : null}
        </div>

        <div className="vq-inbox-footer">
          <span>
            แสดง {filteredMessages.length} จาก {messages.length} ข้อความ
          </span>
          <span>สถานะเป็นข้อมูลชั่วคราวในหน้าตัวอย่าง</span>
        </div>
      </section>
    </div>
  );
}
