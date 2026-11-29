import Link from "next/link";
import "./dashboard-overview.css";
type OverviewIconName = "donate" | "supporters" | "widget" | "package" | "donation-page" | "history" | "info" | "mobile" | "community" | "ranking" | "app";
function OverviewIcon({ name }: { name: OverviewIconName }) {
  const commonProps = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "donate":
      return (
        <svg {...commonProps}>
          <path d="M12 2v20" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      );
    case "supporters":
      return (
        <svg {...commonProps}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "widget":
      return (
        <svg {...commonProps}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M9 3v18" />
          <path d="M9 9h12" />
        </svg>
      );
    case "package":
      return (
        <svg {...commonProps}>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 8 9 5 9-5" />
          <path d="M3 8v8l9 5 9-5V8" />
          <path d="M12 13v8" />
        </svg>
      );
    case "donation-page":
      return (
        <svg {...commonProps}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M8 8h8" />
          <path d="M8 12h8" />
          <path d="M8 16h5" />
        </svg>
      );
    case "history":
      return (
        <svg {...commonProps}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "info":
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 11v5" />
          <path d="M12 8h.01" />
        </svg>
      );
    case "mobile":
      return (
        <svg {...commonProps}>
          <rect x="6" y="2" width="12" height="20" rx="2.5" />
          <path d="M10 18h4" />
        </svg>
      );
    case "community":
      return (
        <svg {...commonProps}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 8v6" />
          <path d="M17 11h6" />
        </svg>
      );
    case "ranking":
      return (
        <svg {...commonProps}>
          <path d="M8 21h8" />
          <path d="M12 17v4" />
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
          <path d="M7 6H4v2a4 4 0 0 0 4 4" />
          <path d="M17 6h3v2a4 4 0 0 1-4 4" />
        </svg>
      );
    case "app":
      return (
        <svg {...commonProps}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M8 3v18" />
          <path d="M8 8h13" />
          <path d="M13 13h3" />
          <path d="M13 17h5" />
        </svg>
      );
    default:
      return null;
  }
}
const overviewCards = [
  {
    icon: "donate" as const,
    label: "ยอดโดเนท",
    value: "ยังไม่มีข้อมูล",
    detail: "รอเชื่อมต่อธุรกรรมที่ตรวจสอบแล้ว",
    tone: "blue",
  },
  {
    icon: "supporters" as const,
    label: "ผู้สนับสนุน",
    value: "ยังไม่มีข้อมูล",
    detail: "รอระบบบันทึกประวัติผู้โดเนท",
    tone: "cyan",
  },
  {
    icon: "widget" as const,
    label: "Widget OBS",
    value: "ยังไม่ตั้งค่า",
    detail: "รอเชื่อมต่อข้อมูล Widget จริง",
    tone: "purple",
  },
  {
    icon: "package" as const,
    label: "แพ็กเกจของคุณ",
    value: "ยังไม่มีข้อมูล",
    detail: "รอเชื่อมต่อระบบแพ็กเกจและการชำระเงิน",
    tone: "pink",
  },
];
const quickActions = [
  {
    id: "donation-page",
    icon: "donation-page" as const,
    title: "ตั้งค่าหน้าโดเนท",
    description: "จัดเตรียมหน้ารับการสนับสนุนสำหรับผู้ชมของคุณ",
    href: "/dashboard/donation-page",
    actionLabel: "เปิดหน้าตั้งค่า",
  },
  {
    id: "widgets",
    icon: "widget" as const,
    title: "จัดการ Widget OBS",
    description: "จัดการประเภท Widget และตรวจสอบหน้าตั้งค่าเบื้องต้น",
    href: "/dashboard/widgets",
    actionLabel: "เปิดหน้า Widget",
  },
  {
    id: "donors",
    icon: "history" as const,
    title: "ดูประวัติการสนับสนุน",
    description: "ตรวจสอบรายการตัวอย่างและข้อความจากผู้สนับสนุน",
    href: "/dashboard/donors",
    actionLabel: "เปิดประวัติ",
  },
];
export default function DashboardPage() {
  return (
    <div className="vq-overview">
      <section className="vq-overview-welcome" aria-labelledby="vq-overview-welcome-title">
        <div className="vq-overview-welcome-copy">
          <p className="vq-overview-eyebrow">CREATOR WORKSPACE</p>
          <h1 id="vq-overview-welcome-title">
            ยินดีต้อนรับสู่ <span>VEQARI Donate</span>
          </h1>
          <p className="vq-overview-welcome-description">
            พื้นที่จัดการระบบโดเนทและเครื่องมือสำหรับครีเอเตอร์ของคุณ
          </p>
        </div>
      </section>
      <section className="vq-overview-section" aria-labelledby="vq-overview-summary-title">
        <div className="vq-overview-section-heading">
          <div>
            <p className="vq-overview-section-kicker">WORKSPACE SUMMARY</p>
            <h2 id="vq-overview-summary-title">ภาพรวมการใช้งาน</h2>
          </div>
          <span className="vq-overview-data-note">
            <span />
            ข้อมูลจริงจะแสดงเมื่อระบบพร้อม
          </span>
        </div>
        <div className="vq-overview-stats">
          {overviewCards.map((card) => (
            <article className={`vq-overview-stat vq-overview-stat-${card.tone}`} key={card.label}>
              <div className="vq-overview-stat-top">
                <span className="vq-overview-stat-icon">
                  <OverviewIcon name={card.icon} />
                </span>
                <span className="vq-overview-stat-label">{card.label}</span>
              </div>
              <p className="vq-overview-stat-value">{card.value}</p>
              <p className="vq-overview-stat-detail">{card.detail}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="vq-overview-section" aria-labelledby="vq-overview-actions-title">
        <div className="vq-overview-section-heading">
          <div>
            <p className="vq-overview-section-kicker">QUICK ACCESS</p>
            <h2 id="vq-overview-actions-title">ทางลัดสำหรับจัดการ</h2>
          </div>
        </div>
        <div className="vq-overview-actions">
          {quickActions.map((action) => (
            <Link
              className="vq-overview-action"
              href={action.href}
              key={action.id}
              aria-label={`${action.title} — ${action.actionLabel}`}
            >
              <span className="vq-overview-action-icon">
                <OverviewIcon name={action.icon} />
              </span>
              <span className="vq-overview-action-content">
                <span className="vq-overview-action-title">{action.title}</span>
                <span className="vq-overview-action-description">{action.description}</span>
              </span>
              <span className="vq-overview-action-link">
                {action.actionLabel}
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="vq-overview-future" aria-labelledby="vq-overview-future-title">
        <div className="vq-overview-future-header">
          <span className="vq-overview-future-label">THE NEXT CHAPTER</span>
          <span className="vq-overview-future-status">IN THE ROADMAP</span>
        </div>
        <div className="vq-overview-future-copy">
          <h2 id="vq-overview-future-title">VEQARI V.2</h2>
          <p>ก้าวต่อไปของ VEQARI สู่ Creator Platform ที่รวมเครื่องมือและประสบการณ์สำหรับครีเอเตอร์ไว้ในระบบเดียว</p>
        </div>
        <div className="vq-overview-future-footer">
          <span>A NEW EXPERIENCE FOR CREATORS</span>
        </div>
      </section>
      <section className="vq-overview-notice" aria-labelledby="vq-overview-notice-title">
        <span className="vq-overview-notice-icon">
          <OverviewIcon name="info" />
        </span>
        <div>
          <h2 id="vq-overview-notice-title">ข้อมูลบางส่วนยังอยู่ระหว่างการเชื่อมต่อ</h2>
          <p>
            คุณสามารถเปิดหน้าตั้งค่าหน้าโดเนท หน้าจัดการ Widget OBS
            และประวัติการสนับสนุนได้แล้ว ส่วนยอดโดเนท ผู้สนับสนุน และแพ็กเกจ
            จะแสดงข้อมูลจริงเมื่อระบบที่เกี่ยวข้องพร้อมใช้งาน
          </p>
        </div>
      </section>
      <footer className="vq-overview-footer">
        <span>VEQARI DONATE</span>
        <span>CREATED BY LUMINA TECHNOLOGIES CO., LTD.</span>
      </footer>
    </div>
  );
}
