
import Link from "next/link";
import { notFound } from "next/navigation";
import "./widget-detail.css";

const widgetDetails = {
  popup: {
    number: "01",
    title: "Donation Popup",
    subtitle: "DONATION ALERT",
    description:
      "วางโครงสำหรับการแจ้งเตือนโดเนทบนสตรีม โดยรายละเอียดการแสดงผล เสียง และข้อความจะกำหนดในขั้นพัฒนาระบบจริง",
    icon: "✦",
    settings: [
      {
        title: "รูปแบบการแจ้งเตือน",
        description: "กำหนดหน้าตาและองค์ประกอบของ Popup",
      },
      {
        title: "ข้อความจากผู้โดเนท",
        description: "เตรียมพื้นที่สำหรับแสดงข้อความประกอบการโดเนท",
      },
      {
        title: "เสียงแจ้งเตือน",
        description: "วางโครงสำหรับกำหนดเสียงและพฤติกรรมการเล่นเสียง",
      },
    ],
  },
  goal: {
    number: "02",
    title: "Donation Goal Bar",
    subtitle: "DONATION GOAL",
    description:
      "วางโครงสำหรับแถบแสดงยอดโดเนทเทียบกับเป้าหมาย พร้อมพื้นที่สำหรับตั้งค่าชื่อเป้าหมายและรูปแบบการแสดงผล",
    icon: "◉",
    settings: [
      {
        title: "เป้าหมายการโดเนท",
        description: "เตรียมช่องสำหรับกำหนดยอดเป้าหมาย",
      },
      {
        title: "ยอดสะสม",
        description: "เตรียมพื้นที่สำหรับยอดโดเนทที่ตรวจสอบแล้ว",
      },
      {
        title: "รูปแบบแถบความคืบหน้า",
        description: "วางโครงสำหรับรูปแบบและข้อความบนแถบ",
      },
    ],
  },
  time: {
    number: "03",
    title: "Donation Time",
    subtitle: "STREAM TIMER",
    description:
      "วางโครงสำหรับ Widget เวลาในสตรีม และรองรับการตั้งกติกาเพิ่มเวลาจากการโดเนทในขั้นตอนพัฒนาระบบจริง",
    icon: "◷",
    settings: [
      {
        title: "การแสดงเวลา",
        description: "กำหนดรูปแบบเวลาที่จะแสดงบนสตรีม",
      },
      {
        title: "กติกาเพิ่มเวลา",
        description: "เตรียมพื้นที่สำหรับกำหนดเวลาเพิ่มตามยอดโดเนท",
      },
      {
        title: "ขีดจำกัดเวลา",
        description: "เตรียมพื้นที่สำหรับเงื่อนไขจำกัดเวลา",
      },
    ],
  },
  "latest-donation": {
    number: "04",
    title: "Latest Donation",
    subtitle: "LATEST SUPPORTER",
    description:
      "วางโครงสำหรับแสดงข้อมูลผู้สนับสนุนล่าสุด โดยข้อมูลจริงจะต้องมาจากรายการโดเนทที่ผ่านการตรวจสอบแล้ว",
    icon: "↗",
    settings: [
      {
        title: "ข้อมูลผู้สนับสนุน",
        description: "เตรียมพื้นที่สำหรับชื่อและยอดโดเนทล่าสุด",
      },
      {
        title: "รูปแบบการแสดงผล",
        description: "วางโครงสำหรับข้อความและองค์ประกอบที่ต้องการแสดง",
      },
      {
        title: "จำนวนรายการ",
        description: "เตรียมพื้นที่สำหรับกำหนดจำนวนรายการที่แสดง",
      },
    ],
  },
  "top-donate": {
    number: "05",
    title: "Top Donate",
    subtitle: "TOP SUPPORTERS",
    description:
      "วางโครงสำหรับแสดงอันดับผู้สนับสนุน โดยยอดและอันดับในระบบจริงจะคำนวณจากธุรกรรมที่ผ่านการตรวจสอบแล้ว",
    icon: "♛",
    settings: [
      {
        title: "ช่วงเวลาจัดอันดับ",
        description: "เตรียมพื้นที่สำหรับเลือกช่วงเวลาสรุปยอด",
      },
      {
        title: "จำนวนอันดับ",
        description: "เตรียมพื้นที่สำหรับเลือกจำนวนผู้สนับสนุนที่แสดง",
      },
      {
        title: "ข้อมูลอันดับ",
        description: "เตรียมพื้นที่สำหรับชื่อและยอดสะสมของผู้สนับสนุน",
      },
    ],
  },
} as const;

type WidgetKey = keyof typeof widgetDetails;

type WidgetDetailPageProps = {
  params: Promise<{
    widget: string;
  }>;
};

export default async function WidgetDetailPage({
  params,
}: WidgetDetailPageProps) {
  const { widget } = await params;

  if (!Object.prototype.hasOwnProperty.call(widgetDetails, widget)) {
    notFound();
  }

  const detail = widgetDetails[widget as WidgetKey];

  return (
    <div className="vq-widget-detail-page">
      <Link href="/dashboard/widgets" className="vq-widget-back-link">
        <span aria-hidden="true">←</span>
        กลับไปยัง OBS Widgets
      </Link>

      <section className="vq-widget-detail-hero">
        <div className="vq-widget-detail-heading">
          <span className="vq-widget-detail-eyebrow">
            OBS WIDGET / {detail.number}
          </span>

          <div className="vq-widget-detail-title-row">
            <span className="vq-widget-detail-icon" aria-hidden="true">
              {detail.icon}
            </span>

            <div>
              <h1>{detail.title}</h1>
              <span className="vq-widget-detail-subtitle">
                {detail.subtitle}
              </span>
            </div>
          </div>

          <p>{detail.description}</p>
        </div>

        <div className="vq-widget-detail-status">
          <span className="vq-widget-detail-status-dot" />
          <span>โครงสร้างเบื้องต้น</span>
        </div>
      </section>

      <div className="vq-widget-detail-layout">
        <section className="vq-widget-detail-panel">
          <div className="vq-widget-detail-panel-heading">
            <div>
              <span className="vq-widget-detail-eyebrow">
                CONFIGURATION
              </span>
              <h2>ส่วนการตั้งค่า</h2>
            </div>

            <span className="vq-widget-detail-tag">เตรียมพัฒนา</span>
          </div>

          <div className="vq-widget-detail-settings">
            {detail.settings.map((setting, index) => (
              <div className="vq-widget-detail-setting" key={setting.title}>
                <span className="vq-widget-detail-setting-number">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <div>
                  <h3>{setting.title}</h3>
                  <p>{setting.description}</p>
                </div>

                <span className="vq-widget-detail-setting-arrow" aria-hidden="true">
                  →
                </span>
              </div>
            ))}
          </div>

          <p className="vq-widget-detail-footnote">
            รายการด้านบนเป็นโครงสร้างสำหรับวางแผนเท่านั้น
            ยังไม่มีการบันทึกค่าหรือประมวลผลข้อมูลจริง
          </p>
        </section>

        <aside className="vq-widget-detail-preview">
          <div className="vq-widget-detail-preview-heading">
            <div>
              <span className="vq-widget-detail-eyebrow">LIVE PREVIEW</span>
              <h2>พื้นที่ตัวอย่าง</h2>
            </div>
            <span className="vq-widget-detail-preview-indicator">
              DEMO
            </span>
          </div>

          <div className="vq-widget-detail-preview-screen">
            <div className="vq-widget-detail-preview-grid" />

            <div className="vq-widget-detail-preview-content">
              <span className="vq-widget-detail-preview-icon">
                {detail.icon}
              </span>
              <strong>{detail.title}</strong>
              <span>ตัวอย่างพื้นที่แสดงผล</span>
              <small>ยังไม่มีข้อมูลจริง</small>
            </div>
          </div>

          <div className="vq-widget-detail-source">
            <span className="vq-widget-detail-source-icon">↗</span>
            <div>
              <strong>Browser Source URL</strong>
              <p>
                URL สำหรับ OBS จะพร้อมใช้งานเมื่อพัฒนาระบบเชื่อมต่อเสร็จ
              </p>
            </div>
          </div>

          <div className="vq-widget-detail-disabled-action">
            ยังไม่เปิดใช้งาน OBS
          </div>
        </aside>
      </div>

      <div className="vq-widget-detail-notice">
        <strong>หมายเหตุ</strong>
        <p>
          หน้านี้ยังเป็นเพียงโครงสร้าง UI ไม่มีการสร้าง URL ที่ใช้เข้าถึง Widget จริง
          ไม่มีการดึงข้อมูลโดเนท และไม่มีการบันทึกการตั้งค่า
        </p>
      </div>
    </div>
  );
}
