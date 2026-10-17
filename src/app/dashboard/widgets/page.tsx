
import Link from "next/link";
import "./widgets.css";

const widgets = [
  {
    id: "popup",
    number: "01",
    icon: "✦",
    title: "Donation Popup",
    subtitle: "Donation Alert",
    description:
      "แสดง Popup แจ้งเตือนเมื่อมีผู้สนับสนุน พร้อมชื่อ จำนวนเงิน และข้อความโดเนท",
    status: "โครงสร้างพร้อม",
    features: ["Donation Alert", "ข้อความจากผู้โดเนท", "เสียงแจ้งเตือน"],
  },
  {
    id: "goal",
    number: "02",
    icon: "◉",
    title: "Donation Goal Bar",
    subtitle: "Donation Goal",
    description:
      "แสดงยอดโดเนทสะสมเทียบกับเป้าหมายที่ครีเอเตอร์กำหนดไว้",
    status: "โครงสร้างพร้อม",
    features: ["ยอดปัจจุบัน", "เป้าหมาย", "ความคืบหน้า"],
  },
  {
    id: "time",
    number: "03",
    icon: "◷",
    title: "Donation Time",
    subtitle: "Stream Timer",
    description:
      "แสดงเวลาสตรีมที่เพิ่มขึ้นจากการสนับสนุนตามกติกาที่กำหนด",
    status: "โครงสร้างพร้อม",
    features: ["เวลาในสตรีม", "เวลาเพิ่มจากโดเนท", "กติกาเวลา"],
  },
  {
    id: "latest-donation",
    number: "04",
    icon: "↗",
    title: "Latest Donation",
    subtitle: "Latest Supporter",
    description:
      "แสดงข้อมูลผู้สนับสนุนล่าสุดเพื่อให้ผู้ชมเห็นการสนับสนุนที่เกิดขึ้น",
    status: "โครงสร้างพร้อม",
    features: ["ชื่อผู้สนับสนุน", "จำนวนเงิน", "เวลาโดเนท"],
  },
  {
    id: "top-donate",
    number: "05",
    icon: "♛",
    title: "Top Donate",
    subtitle: "Top Supporters",
    description:
      "แสดงอันดับผู้สนับสนุนตามยอดโดเนทที่ผ่านการตรวจสอบแล้ว",
    status: "โครงสร้างพร้อม",
    features: ["อันดับผู้สนับสนุน", "ยอดรวม", "ช่วงเวลาจัดอันดับ"],
  },
];

export default function WidgetsPage() {
  return (
    <div className="vq-widgets-page">
      <section className="vq-widgets-hero">
        <div className="vq-widgets-hero-copy">
          <span className="vq-widgets-eyebrow">
            CREATOR TOOLS / OBS STUDIO
          </span>

          <h1>OBS Widgets</h1>

          <p>
            จัดการ Widget สำหรับแสดงข้อมูลการโดเนทบนหน้าสตรีม
            โดยแต่ละ Widget จะสามารถนำไปใช้เป็น Browser Source
            แยกกันได้เมื่อระบบเชื่อมต่อพร้อมใช้งาน
          </p>
        </div>

        <div className="vq-widgets-hero-mark" aria-hidden="true">
          <span>V</span>
          <i />
          <i />
          <i />
        </div>
      </section>

      <section className="vq-widgets-summary" aria-label="สรุป Widget">
        <div className="vq-widgets-summary-card">
          <span className="vq-widgets-summary-label">
            WIDGET TYPES
          </span>
          <strong>05</strong>
          <small>ประเภท Widget ที่วางแผนไว้</small>
        </div>

        <div className="vq-widgets-summary-card">
          <span className="vq-widgets-summary-label">
            INTEGRATION
          </span>
          <strong>เตรียมโครงสร้าง</strong>
          <small>ยังไม่เชื่อมต่อ OBS จริง</small>
        </div>

        <div className="vq-widgets-summary-card">
          <span className="vq-widgets-summary-label">
            DATA SOURCE
          </span>
          <strong>รอเชื่อมระบบ</strong>
          <small>ยังไม่มีข้อมูลโดเนทจริงใน Widget</small>
        </div>
      </section>

      <section className="vq-widgets-section">
        <div className="vq-widgets-section-heading">
          <div>
            <span className="vq-widgets-eyebrow">YOUR OVERLAYS</span>
            <h2>Widget ทั้งหมด</h2>
            <p>เลือก Widget เพื่อเข้าสู่หน้าโครงสร้างการตั้งค่า</p>
          </div>

          <span className="vq-widgets-count">05 WIDGETS</span>
        </div>

        <div className="vq-widgets-grid">
          {widgets.map((widget) => (
            <article className="vq-widget-card" key={widget.id}>
              <div className="vq-widget-card-top">
                <span className="vq-widget-icon" aria-hidden="true">
                  {widget.icon}
                </span>
                <span className="vq-widget-number">
                  {widget.number}
                </span>
              </div>

              <div className="vq-widget-card-title">
                <h3>{widget.title}</h3>
                <span>{widget.subtitle}</span>
              </div>

              <p className="vq-widget-description">
                {widget.description}
              </p>

              <div className="vq-widget-feature-list">
                {widget.features.map((feature) => (
                  <span key={feature}>
                    <i aria-hidden="true" />
                    {feature}
                  </span>
                ))}
              </div>

              <div className="vq-widget-card-footer">
                <span className="vq-widget-status">
                  <i aria-hidden="true" />
                  {widget.status}
                </span>

                <Link
                  href={`/dashboard/widgets/${widget.id}`}
                  className="vq-widget-open-link"
                  aria-label={`เปิดหน้า ${widget.title}`}
                >
                  ตั้งค่า <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <aside className="vq-widgets-notice">
        <span className="vq-widgets-notice-icon" aria-hidden="true">
          i
        </span>
        <div>
          <strong>สถานะการเชื่อมต่อ</strong>
          <p>
            หน้านี้เป็นโครงสร้างเบื้องต้น ปุ่มและหน้าตั้งค่าจะยังไม่สร้าง
            Browser Source URL จริง และยังไม่อ่านยอดโดเนทจากระบบ
          </p>
        </div>
      </aside>
    </div>
  );
}
