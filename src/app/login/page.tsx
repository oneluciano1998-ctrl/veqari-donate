
"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { authClient } from "@/lib/auth-client";
import "./login.css";

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9 7 9 7a16 16 0 0 1-3.2 4.1M6.2 6.2C3.6 8 2 12 2 12s3.5 7 10 7a10 10 0 0 0 3-.5" />
    </svg>
  );
}

type PopupType = "success" | "error" | "warning";

type LoginPopup = {
  type: PopupType;
  title: string;
  message: string;
  duration?: number;
} | null;

export default function LoginPage() {
  const router = useRouter();

  const [popup, setPopup] = useState<LoginPopup>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [notRobot, setNotRobot] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [isResendingVerification, setIsResendingVerification] = useState(false);

  function showPopup(
    type: PopupType,
    message: string,
    title?: string,
    duration?: number,
  ) {
    setPopup({
      type,
      title:
        title ??
        (type === "success"
          ? "สำเร็จ"
          : type === "warning"
            ? "แจ้งเตือน"
            : "เกิดข้อผิดพลาด"),
      message,
      duration,
    });
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    if (params.get("registered") !== "1") return;

    window.history.replaceState({}, "", "/login");

    const timer = window.setTimeout(() => {
      setPopup({
        type: "success",
        title: "สมัครสมาชิกสำเร็จ",
        message:
          "บัญชีของคุณถูกสร้างแล้ว กรุณาตรวจสอบอีเมลเพื่อยืนยันอีเมลก่อนเข้าสู่ระบบ",
        duration: 5000,
      });
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!popup?.duration || popup.type !== "success") return;

    const timer = window.setTimeout(() => setPopup(null), popup.duration);
    return () => window.clearTimeout(timer);
  }, [popup]);

  async function handleResendVerification() {
    if (!verificationEmail || isResendingVerification) return;
    setIsResendingVerification(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email: verificationEmail,
        callbackURL: "/login",
      });
      if (result.error) {
        showPopup("error", "ส่งอีเมลยืนยันไม่สำเร็จ กรุณาลองใหม่ภายหลัง");
        return;
      }
      setVerificationEmail("");
      showPopup("success", "หากบัญชีนี้ยังไม่ได้ยืนยันอีเมล ระบบจะส่งลิงก์ยืนยันให้ กรุณาตรวจสอบกล่องจดหมายและ Spam/Junk", "ส่งคำขอแล้ว", 6000);
    } catch {
      showPopup("error", "ไม่สามารถส่งคำขอยืนยันอีเมลได้ กรุณาลองใหม่ภายหลัง");
    } finally {
      setIsResendingVerification(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) return;

    if (!notRobot) {
      showPopup("warning", "กรุณายืนยันว่าคุณไม่ใช่บอทก่อนดำเนินการต่อ");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const identity = String(formData.get("identity") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    setVerificationEmail("");

    if (!identity || !password) {
      showPopup("warning", "กรุณากรอกอีเมลหรือ Username และรหัสผ่าน");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = identity.includes("@")
        ? await authClient.signIn.email({
            email: identity,
            password,
          })
        : await authClient.signIn.username({
            username: identity,
            password,
          });

      if (result.error) {
        const errorCode = result.error.code?.toUpperCase() ?? "";
        const errorMessage = result.error.message?.toLowerCase() ?? "";
        const errorStatus = result.error.status;

        if (
          errorCode === "EMAIL_NOT_VERIFIED" ||
          errorStatus === 403 ||
          errorMessage.includes("email not verified") ||
          errorMessage.includes("email is not verified")
        ) {
          if (identity.includes("@")) setVerificationEmail(identity);
          showPopup(
            "warning",
            "กรุณายืนยันอีเมลก่อนเข้าใช้งาน หากยังไม่ได้รับอีเมล กรุณาตรวจสอบกล่องจดหมายขยะ (Spam/Junk)",
            "ต้องยืนยันอีเมลก่อน",
          );
        } else if (
          errorCode === "INVALID_USERNAME_OR_PASSWORD" ||
          errorMessage.includes("invalid username or password") ||
          errorMessage.includes("invalid email or password")
        ) {
          showPopup(
            "error",
            "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบแล้วลองอีกครั้ง",
          );
        } else {
          showPopup("error", "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
        }

        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      showPopup(
        "error",
        "ไม่สามารถเชื่อมต่อระบบเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
    <main className="vq-auth-page vq-login-page">
      <div
        className="vq-auth-ambient vq-auth-ambient-one"
        aria-hidden="true"
      />
      <div
        className="vq-auth-ambient vq-auth-ambient-two"
        aria-hidden="true"
      />
      <div className="vq-auth-energy energy-one" aria-hidden="true" />
      <div className="vq-auth-energy energy-two" aria-hidden="true" />

      <div className="vq-auth-layout">
        <section
          className="vq-auth-showcase"
          aria-label="เกี่ยวกับ VEQARI Donate"
        >
          <Link href="/" className="vq-auth-home-link">
            <span aria-hidden="true">←</span> กลับหน้าแรก
          </Link>

          <header className="vq-showcase-header">
            <Link
              href="/"
              className="vq-showcase-brand"
              aria-label="VEQARI Donate หน้าแรก"
            >
              <Image
                src="/images/veqari.png"
                alt="VEQARI Donate"
                width={220}
                height={90}
                priority
                className="vq-showcase-logo"
              />
            </Link>

            <span className="vq-showcase-status">
              <i /> CREATOR SUPPORT PLATFORM
            </span>
          </header>

          <div className="vq-showcase-copy">
            <p className="vq-showcase-eyebrow">
              YOUR COMMUNITY. YOUR POWER.
            </p>

            <h1>
              ยินดีต้อนรับ
              <br />
              สู่ <span>VEQARI Donate</span>
            </h1>

            <p className="vq-showcase-description">
              แพลตฟอร์มสนับสนุนครีเอเตอร์ ให้ทุกการสนับสนุนเป็นพลังในการสร้างคอนเทนต์ที่คุณรัก
            </p>
          </div>

          <div className="vq-character-stage" aria-hidden="true">
            <div className="vq-character-halo" />

            <Image
              src="/images/veqari-auth-characters-v2.png"
              alt=""
              fill
              priority
              sizes="(max-width: 600px) 80vw, (max-width: 920px) 70vw, 52vw"
              className="vq-character-single"
            />

            <div className="vq-character-bottom-fade" />

            <div className="vq-brand-stamp">
              V<span>Q</span>
              <small>VEQARI ORIGINALS</small>
            </div>
          </div>

          <div className="vq-showcase-features">
            <article className="vq-feature-card">
              <span className="vq-feature-icon">♛</span>
              <div>
                <strong>สนับสนุนครีเอเตอร์ได้ง่ายขึ้น</strong>
                <p>เติมพลังให้ครีเอเตอร์ที่คุณชื่นชอบ</p>
              </div>
            </article>

            <article className="vq-feature-card">
              <span className="vq-feature-icon">✦</span>
              <div>
                <strong>ปรับแต่งหน้าโดเนทได้ตามสไตล์</strong>
                <p>แสดงตัวตนของคุณได้โดดเด่น ไม่เหมือนใคร</p>
              </div>
            </article>

            <article className="vq-feature-card">
              <span className="vq-feature-icon">ϟ</span>
              <div>
                <strong>ปลอดภัย มั่นใจได้</strong>
                <p>ออกแบบระบบโดยคำนึงถึงประสบการณ์ใช้งาน</p>
              </div>
            </article>
          </div>

          <div className="vq-payment-strip">
            <span>รองรับช่องทางชำระเงินหลากหลาย</span>
            <b className="payment-promptpay">PromptPay</b>
            <b className="payment-true">truemoney</b>
            <b className="payment-visa">VISA</b>
          </div>
        </section>

        <section
          className="vq-auth-form-side"
          aria-labelledby="vq-login-title"
        >
          <div className="vq-auth-toplink">
            ยังไม่มีบัญชี? <Link href="/register">สมัครสมาชิก</Link>
          </div>

          <section className="vq-auth-card">
            <div className="vq-card-topline">
              <span className="vq-auth-kicker-dot" /> WELCOME BACK
            </div>

            <h2 id="vq-login-title">เข้าสู่ระบบ</h2>

            <p className="vq-auth-subtitle">
              เข้าสู่ระบบเพื่อจัดการช่องโดเนทของคุณ ติดตามการสนับสนุน
              และเชื่อมต่อกับคอมมูนิตี้ของคุณ
            </p>

            <div className="vq-auth-divider">
              <span>เข้าสู่ระบบด้วยบัญชี</span>
            </div>

            <div className="vq-auth-socials">
              <button
                type="button"
                className="vq-auth-social"
                disabled
                title="จะเปิดใช้งานหลังตั้งค่า OAuth"
              >
                <span className="vq-google-logo">G</span> Google
              </button>

              <button
                type="button"
                className="vq-auth-social"
                disabled
                title="จะเปิดใช้งานหลังตั้งค่า OAuth"
              >
                <span className="vq-facebook-logo">f</span> Facebook
              </button>
            </div>

            <div className="vq-auth-divider vq-auth-divider-compact">
              <span>หรือใช้ชื่อผู้ใช้และรหัสผ่าน</span>
            </div>

            <form className="vq-auth-form" onSubmit={handleSubmit}>
              <label htmlFor="vq-login-identity">
                อีเมล หรือ Username
              </label>

              <div className="vq-auth-input-wrap">
                <span className="vq-input-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <rect
                      x="3"
                      y="5"
                      width="18"
                      height="14"
                      rx="2"
                    />
                    <path d="m4 7 8 6 8-6" />
                  </svg>
                </span>

                <input
                  id="vq-login-identity"
                  name="identity"
                  type="text"
                  autoComplete="username"
                  placeholder="กรอกอีเมล หรือ Username"
                  required
                />
              </div>

              <div className="vq-auth-label-row">
                <label htmlFor="vq-login-password">รหัสผ่าน</label>

                <Link
                  href="/forgot-password"
                  className="vq-auth-inline-link"
                >
                  ลืมรหัสผ่าน?
                </Link>
              </div>

              <div className="vq-auth-input-wrap vq-auth-password-wrap">
                <input
                  id="vq-login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="กรอกรหัสผ่าน"
                  required
                />

                <button
                  type="button"
                  className="vq-auth-eye"
                  onClick={() =>
                    setShowPassword((visible) => !visible)
                  }
                  aria-label={
                    showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"
                  }
                  aria-pressed={showPassword}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>

              <label className="vq-auth-human-check">
                <input
                  type="checkbox"
                  name="notRobot"
                  checked={notRobot}
                  onChange={(event) =>
                    setNotRobot(event.target.checked)
                  }
                  required
                />

                <span className="vq-auth-human-box" aria-hidden="true">
                  {notRobot ? "✓" : ""}
                </span>

                <span className="vq-auth-human-text">
                  ฉันไม่ใช่บอท
                </span>

                <span className="vq-auth-captcha-brand">
                  <b>↻</b>
                  <small>
                    CAPTCHA
                    <br />
                    verification
                  </small>
                </span>
              </label>

              <p className="vq-auth-captcha-note">
                ช่องยืนยันนี้เป็น UI เบื้องต้น ต้องเชื่อม
                Turnstile/CAPTCHA และตรวจ Token ฝั่งเซิร์ฟเวอร์ก่อนใช้งานจริง
              </p>

              <button
                type="submit"
                className="vq-auth-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  "กำลังเข้าสู่ระบบ..."
                ) : (
                  <>
                    เข้าสู่ระบบ <span aria-hidden="true">→</span>
                  </>
                )}
              </button>

            </form>

            <p className="vq-auth-legal">
              การเข้าสู่ระบบแสดงว่าคุณยอมรับ{" "}
              <Link href="/terms">ข้อกำหนดการใช้งาน</Link> และ{" "}
              <Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
            </p>
          </section>

          <footer className="vq-auth-footer">
            <span>© {new Date().getFullYear()} VEQARI Donate</span>
            <span>WE GROW CREATORS TOGETHER</span>
          </footer>
        </section>
      </div>
    </main>

    {popup ? (
      <div
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && popup.type !== "success") {
            setPopup(null);
          }
        }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 99999,
          display: "grid",
          placeItems: "center",
          padding: 20,
          background: "rgba(4, 6, 24, 0.78)",
          backdropFilter: "blur(12px)",
        }}
      >
        <section
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="vq-login-popup-title"
          aria-describedby="vq-login-popup-message"
          style={{
            position: "relative",
            width: "min(100%, 430px)",
            boxSizing: "border-box",
            padding: "34px 28px 26px",
            overflow: "hidden",
            border: "1px solid rgba(126, 135, 255, 0.42)",
            borderRadius: 24,
            background:
              "radial-gradient(circle at 50% -15%, rgba(105,65,255,.24), transparent 55%), linear-gradient(145deg, rgba(20,26,67,.99), rgba(7,10,32,.99))",
            boxShadow: "0 28px 90px rgba(0,0,0,.52), 0 0 42px rgba(76,81,255,.18)",
            color: "#f8f7ff",
            textAlign: "center",
          }}
        >
          <div
            aria-hidden="true"
            style={{
              display: "grid",
              placeItems: "center",
              width: 66,
              height: 66,
              margin: "0 auto 20px",
              border: `1px solid ${
                popup.type === "success"
                  ? "rgba(66,245,189,.65)"
                  : popup.type === "warning"
                    ? "rgba(255,201,107,.65)"
                    : "rgba(255,109,157,.65)"
              }`,
              borderRadius: 22,
              background:
                popup.type === "success"
                  ? "rgba(66,245,189,.1)"
                  : popup.type === "warning"
                    ? "rgba(255,201,107,.1)"
                    : "rgba(255,109,157,.1)",
              color:
                popup.type === "success"
                  ? "#42f5bd"
                  : popup.type === "warning"
                    ? "#ffc96b"
                    : "#ff6d9d",
              fontSize: 36,
              fontWeight: 800,
            }}
          >
            {popup.type === "success" ? "✓" : popup.type === "warning" ? "!" : "×"}
          </div>

          <h2
            id="vq-login-popup-title"
            style={{
              margin: 0,
              color: "#fff",
              fontSize: 23,
              fontWeight: 850,
              lineHeight: 1.45,
            }}
          >
            {popup.title}
          </h2>

          <p
            id="vq-login-popup-message"
            style={{
              margin: "12px auto 0",
              maxWidth: 340,
              color: "#cbd4f5",
              fontSize: 14,
              lineHeight: 1.9,
              whiteSpace: "pre-line",
              overflowWrap: "anywhere",
            }}
          >
            {popup.message}
          </p>

          {popup.duration ? (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                right: 0,
                bottom: 0,
                left: 0,
                height: 3,
                background: "linear-gradient(90deg, #29dcff, #8068ff, #f05be9)",
                transformOrigin: "left",
                animation: `vq-login-popup-progress ${popup.duration}ms linear forwards`,
              }}
            />
          ) : (
            <>
              {popup.type === "warning" && verificationEmail ? (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResendingVerification}
                  style={{
                    display: "block",
                    width: "100%",
                    maxWidth: 260,
                    margin: "24px auto 0",
                    padding: "12px 18px",
                    border: 0,
                    borderRadius: 12,
                    background: "linear-gradient(100deg, #5d61ff, #9655f8)",
                    color: "#fff",
                    font: "inherit",
                    fontSize: 14,
                    fontWeight: 750,
                    cursor: isResendingVerification ? "wait" : "pointer",
                    opacity: isResendingVerification ? 0.7 : 1,
                  }}
                >
                  {isResendingVerification ? "กำลังส่งอีเมล..." : "ส่งอีเมลยืนยันอีกครั้ง"}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setPopup(null)}
                style={{
                  minWidth: 100,
                  marginTop: verificationEmail && popup.type === "warning" ? 12 : 24,
                  padding: "9px 22px",
                  border: "1px solid rgba(145,153,255,.4)",
                  borderRadius: 999,
                  background: "rgba(116,126,255,.12)",
                  color: "#e9eaff",
                  font: "inherit",
                  fontSize: 13,
                  fontWeight: 750,
                  cursor: "pointer",
                }}
              >
                ปิด
              </button>
            </>
          )}
        </section>
      </div>
    ) : null}

    <style jsx global>{`
      @keyframes vq-login-popup-progress {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
      }

      @media (max-width: 480px) {
        [role="alertdialog"][aria-labelledby="vq-login-popup-title"] {
          padding: 29px 20px 23px !important;
          border-radius: 20px !important;
        }
      }
    `}</style>
    </>
  );
}
