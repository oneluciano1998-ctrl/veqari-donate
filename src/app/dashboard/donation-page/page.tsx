
"use client";

import { useState } from "react";
import "./donation-page.css";

const presets = [
  {
    id: "neon",
    label: "Neon Night",
    description: "นีออนสีน้ำเงินและม่วง",
    accent: "#5c8dff",
    background: "#0a1028",
  },
  {
    id: "cyber",
    label: "Cyber Cyan",
    description: "ไซเบอร์โทนฟ้าและ Cyan",
    accent: "#29dcff",
    background: "#071a2a",
  },
  {
    id: "violet",
    label: "Violet Dream",
    description: "ม่วงพรีเมียมและชมพู",
    accent: "#b17cff",
    background: "#170d2b",
  },
] as const;

type PresetId = (typeof presets)[number]["id"];

export default function DonationPage() {
  const [displayName, setDisplayName] = useState("VEQARI Creator");
  const [welcomeMessage, setWelcomeMessage] = useState(
    "ขอบคุณที่สนับสนุนและเป็นส่วนหนึ่งของการเดินทางครั้งนี้ 💙",
  );
  const [donationUrl, setDonationUrl] = useState("my-channel");
  const [presetId, setPresetId] = useState<PresetId>("neon");
  const [minimumAmount, setMinimumAmount] = useState("20");
  const [showMessage, setShowMessage] = useState(true);

  const preset = presets.find((item) => item.id === presetId) ?? presets[0];

  function updatePreview<T>(setter: (value: T) => void, value: T) {
    setter(value);
  }

  return (
    <div className="vq-donation-page">
      <header className="vq-donation-heading">
        <div>
          <p className="vq-donation-eyebrow">DONATION PAGE STUDIO</p>
          <h1>ตั้งค่าหน้าโดเนท</h1>
          <p className="vq-donation-intro">
            ปรับแต่งหน้ารับการสนับสนุนและดูตัวอย่างได้ทันที
          </p>
        </div>

        <span className="vq-donation-draft-badge">
          <span />
          โหมดตัวอย่าง
        </span>
      </header>

      <div className="vq-donation-workspace">
        <section className="vq-donation-settings">
          <div className="vq-donation-section-heading">
            <span className="vq-donation-step">01</span>
            <div>
              <h2>ข้อมูลหน้าโดเนท</h2>
              <p>กำหนดชื่อและข้อความที่ผู้สนับสนุนจะเห็น</p>
            </div>
          </div>

          <label className="vq-donation-field">
            <span>ชื่อที่แสดงบนหน้าโดเนท</span>
            <input
              type="text"
              value={displayName}
              maxLength={60}
              onChange={(event) =>
                updatePreview(setDisplayName, event.target.value)
              }
              placeholder="ชื่อสตรีมเมอร์หรือครีเอเตอร์"
            />
            <small>{displayName.length}/60 ตัวอักษร</small>
          </label>

          <label className="vq-donation-field">
            <span>ลิงก์ประจำหน้าของคุณ</span>
            <div className="vq-donation-slug-input">
              <span>veqari.example/</span>
              <input
                type="text"
                value={donationUrl}
                maxLength={40}
                onChange={(event) =>
                  updatePreview(
                    setDonationUrl,
                    event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                  )
                }
                placeholder="your-name"
                aria-label="ชื่อท้ายลิงก์"
              />
            </div>
            <small>
              เป็นตัวอย่างลิงก์เท่านั้น ยังไม่ได้จองหรือเผยแพร่ URL จริง
            </small>
          </label>

          <label className="vq-donation-field">
            <span>ข้อความต้อนรับ</span>
            <textarea
              value={welcomeMessage}
              maxLength={240}
              rows={4}
              onChange={(event) =>
                updatePreview(setWelcomeMessage, event.target.value)
              }
              placeholder="เขียนข้อความถึงผู้สนับสนุน"
            />
            <small>{welcomeMessage.length}/240 ตัวอักษร</small>
          </label>

          <div className="vq-donation-divider" />

          <div className="vq-donation-section-heading">
            <span className="vq-donation-step">02</span>
            <div>
              <h2>ธีมและสี</h2>
              <p>เลือกสไตล์ที่เหมาะกับช่องของคุณ</p>
            </div>
          </div>

          <div className="vq-donation-theme-list">
            {presets.map((item) => (
              <button
                type="button"
                key={item.id}
                className={[
                  "vq-donation-theme",
                  presetId === item.id ? "is-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => updatePreview(setPresetId, item.id)}
                aria-pressed={presetId === item.id}
              >
                <span
                  className="vq-donation-theme-swatch"
                  style={{
                    background: `linear-gradient(135deg, ${item.background}, ${item.accent})`,
                  }}
                >
                  <span />
                </span>

                <span className="vq-donation-theme-copy">
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>

                <span className="vq-donation-theme-check">
                  {presetId === item.id ? "✓" : ""}
                </span>
              </button>
            ))}
          </div>

          <div className="vq-donation-divider" />

          <div className="vq-donation-section-heading">
            <span className="vq-donation-step">03</span>
            <div>
              <h2>การตั้งค่าการสนับสนุน</h2>
              <p>กำหนดค่าตัวอย่างสำหรับหน้า Preview</p>
            </div>
          </div>

          <label className="vq-donation-field">
            <span>ยอดโดเนทขั้นต่ำ (บาท)</span>
            <input
              type="number"
              min="1"
              max="100000"
              step="1"
              value={minimumAmount}
              onChange={(event) =>
                updatePreview(setMinimumAmount, event.target.value)
              }
            />
            <small>
              ใช้แสดงตัวอย่างเท่านั้น ยังไม่มีการรับชำระเงินจริง
            </small>
          </label>

          <label className="vq-donation-toggle">
            <span className="vq-donation-toggle-copy">
              <strong>แสดงช่องข้อความถึงครีเอเตอร์</strong>
              <small>เปิดให้ผู้สนับสนุนแนบข้อความในตัวอย่าง</small>
            </span>

            <input
              type="checkbox"
              checked={showMessage}
              onChange={(event) =>
                updatePreview(setShowMessage, event.target.checked)
              }
            />
            <span className="vq-donation-toggle-track" />
          </label>

          <button
            type="button"
            className="vq-donation-reset"
            onClick={() => {
              setDisplayName("VEQARI Creator");
              setWelcomeMessage(
                "ขอบคุณที่สนับสนุนและเป็นส่วนหนึ่งของการเดินทางครั้งนี้ 💙",
              );
              setDonationUrl("my-channel");
              setPresetId("neon");
              setMinimumAmount("20");
              setShowMessage(true);
            }}
          >
            คืนค่าเริ่มต้น
          </button>
        </section>

        <section className="vq-donation-preview-section">
          <div className="vq-donation-preview-heading">
            <div>
              <p className="vq-donation-eyebrow">LIVE PREVIEW</p>
              <h2>ตัวอย่างหน้าโดเนท</h2>
            </div>
            <span className="vq-donation-preview-indicator">
              <span />
              ไม่ใช่หน้าจริง
            </span>
          </div>

          <div
            className="vq-donation-preview"
            style={
              {
                "--vqd-preview-accent": preset.accent,
                "--vqd-preview-background": preset.background,
              } as React.CSSProperties
            }
          >
            <div className="vq-donation-preview-topbar">
              <span className="vq-donation-preview-brand">
                <span>V</span> VEQARI
              </span>
              <span className="vq-donation-preview-label">SUPPORT CREATOR</span>
            </div>

            <div className="vq-donation-preview-content">
              <div className="vq-donation-preview-avatar">V</div>

              <p className="vq-donation-preview-overline">
                SUPPORT YOUR FAVORITE CREATOR
              </p>

              <h3>{displayName.trim() || "ชื่อครีเอเตอร์ของคุณ"}</h3>

              <p className="vq-donation-preview-welcome">
                {welcomeMessage.trim() || "ข้อความต้อนรับจะแสดงตรงนี้"}
              </p>

              <div className="vq-donation-preview-form">
                <label>
                  จำนวนเงินสนับสนุน
                  <span className="vq-donation-preview-amount">
                    <span>฿</span>
                    {minimumAmount && Number(minimumAmount) > 0
                      ? Number(minimumAmount).toLocaleString("th-TH")
                      : "—"}
                  </span>
                </label>

                <div className="vq-donation-preview-quick-amounts">
                  {[20, 50, 100, 500].map((amount) => (
                    <span
                      key={amount}
                      className={
                        Number(minimumAmount) === amount ? "is-selected" : ""
                      }
                    >
                      ฿{amount}
                    </span>
                  ))}
                </div>

                {showMessage ? (
                  <div className="vq-donation-preview-message">
                    <span>ข้อความถึงครีเอเตอร์</span>
                    <div>พิมพ์ข้อความของคุณ...</div>
                  </div>
                ) : null}

                <button type="button" disabled>
                  สนับสนุนครีเอเตอร์
                </button>

                <p className="vq-donation-preview-disclaimer">
                  ปุ่มนี้เป็นเพียงตัวอย่าง ไม่ทำธุรกรรมจริง
                </p>
              </div>
            </div>

            <div className="vq-donation-preview-footer">
              <span>POWERED BY VEQARI DONATE</span>
              <span>{donationUrl || "your-page"}</span>
            </div>
          </div>

          <div className="vq-donation-preview-note">
            <span>i</span>
            <p>
              การเปลี่ยนแปลงทั้งหมดในหน้านี้อยู่ในหน่วยความจำของเบราว์เซอร์
              เมื่อรีเฟรชหน้าจะกลับเป็นค่าเริ่มต้น
              และยังไม่มีลิงก์สาธารณะหรือระบบรับเงินจริง
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
