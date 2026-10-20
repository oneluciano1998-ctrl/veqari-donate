import Link from "next/link";
import "./dashboard-overview.css";

const overviewCards = [
  {
    icon: "฿",
    label: "ยอดโดเนท",
    value: "ยังไม่มีข้อมูล",
    detail: "รอเชื่อมต่อธุรกรรมที่ตรวจสอบแล้ว",
    tone: "blue",
  },
  {
    icon: "◎",
    label: "ผู้สนับสนุน",
    value: "ยังไม่มีข้อมูล",
    detail: "รอระบบบันทึกประวัติผู้โดเนท",
    tone: "cyan",
  },
  {
    icon: "▣",
    label: "Widget OBS",
    value: "ยังไม่ตั้งค่า",
    detail: "รอเชื่อมต่อข้อมูล Widget จริง",
    tone: "purple",
  },
  {
    icon: "◇",
    label: "แพ็กเกจของคุณ",
    value: "ยังไม่มีข้อมูล",
    detail: "รอเชื่อมต่อระบบแพ็กเกจและการชำระเงิน",
    tone: "pink",
  },
];

const quickActions = [
  {
    number: "01",
    icon: "↗",
    title: "ตั้งค่าหน้าโดเนท",
    description:
      "จัดเตรียมหน้ารับการสนับสนุนสำหรับผู้ชมของคุณ",
    href: "/dashboard/donation-page",
    actionLabel: "เปิดหน้าตั้งค่า",
  },
  {
    number: "02",
    icon: "▣",
    title: "จัดการ Widget OBS",
    description:
      "จัดการประเภท Widget และตรวจสอบหน้าตั้งค่าเบื้องต้น",
    href: "/dashboard/widgets",
    actionLabel: "เปิดหน้า Widget",
  },
  {
    number: "03",
    icon: "▤",
    title: "ดูประวัติการสนับสนุน",
    description:
      "ตรวจสอบรายการตัวอย่างและข้อความจากผู้สนับสนุน",
    href: "/dashboard/donors",
    actionLabel: "เปิดประวัติ",
  },
];

export default function DashboardPage() {
  return (
    <div className="vq-overview">
      <section className="vq-overview-welcome">
        <div className="vq-overview-welcome-copy">
          <div className="vq-overview-eyebrow">
            <span className="vq-overview-eyebrow-dot" />
            CREATOR CONTROL CENTER
          </div>

          <h1>
            ยินดีต้อนรับสู่
            <span> VEQARI Donate</span>
          </h1>

          <p>
            พื้นที่จัดการระบบโดเนทของคุณ
            รวมเครื่องมือสำหรับครีเอเตอร์ไว้ในที่เดียว
          </p>
        </div>

        <div
          className="vq-overview-welcome-art"
          aria-hidden="true"
        >
          <div className="vq-overview-orbit vq-overview-orbit-one" />
          <div className="vq-overview-orbit vq-overview-orbit-two" />
          <div className="vq-overview-orbit vq-overview-orbit-three" />
          <div className="vq-overview-orbit-core">V</div>
        </div>
      </section>

      <section
        className="vq-overview-section"
        aria-labelledby="vq-overview-summary-title"
      >
        <div className="vq-overview-section-heading">
          <div>
            <p className="vq-overview-section-kicker">
              YOUR WORKSPACE
            </p>
            <h2 id="vq-overview-summary-title">
              ภาพรวมของคุณ
            </h2>
          </div>

          <span className="vq-overview-data-note">
            <span />
            รอเชื่อมต่อข้อมูลจริง
          </span>
        </div>

        <div className="vq-overview-stats">
          {overviewCards.map((card) => (
            <article
              className={`vq-overview-stat vq-overview-stat-${card.tone}`}
              key={card.label}
            >
              <div className="vq-overview-stat-top">
                <span className="vq-overview-stat-icon">
                  {card.icon}
                </span>

                <span className="vq-overview-stat-label">
                  {card.label}
                </span>
              </div>

              <p className="vq-overview-stat-value">
                {card.value}
              </p>

              <p className="vq-overview-stat-detail">
                {card.detail}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section
        className="vq-overview-section"
        aria-labelledby="vq-overview-actions-title"
      >
        <div className="vq-overview-section-heading">
          <div>
            <p className="vq-overview-section-kicker">
              GET STARTED
            </p>
            <h2 id="vq-overview-actions-title">
              เริ่มต้นใช้งาน
            </h2>
          </div>
        </div>

        <div className="vq-overview-actions">
          {quickActions.map((action) => (
            <Link
              className="vq-overview-action"
              href={action.href}
              key={action.number}
              aria-label={`${action.title} — ${action.actionLabel}`}
            >
              <div className="vq-overview-action-top">
                <span className="vq-overview-action-icon">
                  {action.icon}
                </span>

                <span className="vq-overview-action-number">
                  {action.number}
                </span>
              </div>

              <h3>{action.title}</h3>

              <p>{action.description}</p>

              <div className="vq-overview-action-footer">
                <span>{action.actionLabel}</span>
                <span aria-hidden="true">↗</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="vq-overview-notice">
        <span className="vq-overview-notice-icon">i</span>

        <div>
          <h2>พื้นที่จัดการกำลังพัฒนา</h2>
          <p>
            คุณสามารถเปิดหน้าตั้งค่าหน้าโดเนท หน้าจัดการ Widget OBS
            และประวัติการสนับสนุนได้แล้ว
            อย่างไรก็ตาม ข้อมูลยอดโดเนท ผู้สนับสนุน และแพ็กเกจ
            จะแสดงผลจริงเมื่อเชื่อมต่อระบบที่เกี่ยวข้องเรียบร้อยแล้ว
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