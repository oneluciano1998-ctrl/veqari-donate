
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
    detail: "หน้าจัดการ Widget ยังอยู่ระหว่างพัฒนา",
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
    status: "เร็ว ๆ นี้",
  },
  {
    number: "02",
    icon: "▣",
    title: "จัดการ Widget OBS",
    description:
      "เตรียม Widget สำหรับแสดงการแจ้งเตือนขณะสตรีม",
    status: "เร็ว ๆ นี้",
  },
  {
    number: "03",
    icon: "▤",
    title: "ดูประวัติการสนับสนุน",
    description:
      "ตรวจสอบรายการโดเนทและข้อความจากผู้สนับสนุน",
    status: "เร็ว ๆ นี้",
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
            <article
              className="vq-overview-action"
              key={action.number}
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
                <span>{action.status}</span>
                <span aria-hidden="true">↗</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="vq-overview-notice">
        <span className="vq-overview-notice-icon">i</span>

        <div>
          <h2>พื้นที่จัดการกำลังพัฒนา</h2>
          <p>
            ขณะนี้หน้า Dashboard และโครงสร้างเมนูกำลังถูกจัดเตรียม
            ข้อมูลยอดโดเนท ผู้สนับสนุน และแพ็กเกจจะแสดงเมื่อเชื่อมต่อ
            ระบบที่เกี่ยวข้องเรียบร้อยแล้ว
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
