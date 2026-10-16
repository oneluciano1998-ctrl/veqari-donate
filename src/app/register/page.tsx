"use client";

import {
  FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { authClient } from "@/lib/auth-client";
import "./register.css";

type AvailabilityField = "username" | "displayName" | "email";

type AvailabilityStatus = {
  value: string;
  state: "idle" | "checking" | "available" | "taken" | "error";
  message: string;
};

const initialStatus: AvailabilityStatus = {
  value: "",
  state: "idle",
  message: "",
};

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

function AvailabilityMessage({
  status,
}: {
  status: AvailabilityStatus;
}) {
  if (status.state === "idle") return null;
  const color =
    status.state === "available"
      ? "green"
      : status.state === "taken" || status.state === "error"
        ? "red"
        : "gray";
  return (
    <p
      className="vq-auth-field-help"
      role={status.state === "taken" || status.state === "error" ? "alert" : "status"}
      style={{
        color:
          color === "green"
            ? "#35c98a"
            : color === "red"
              ? "#ff7373"
              : "inherit",
      }}
    >
      {status.state === "checking" ? "กำลังตรวจสอบ..." : status.message}
    </p>
  );
}

type RegisterPopupType = "success" | "error" | "warning";

type RegisterPopup = {
  type: RegisterPopupType;
  message: string;
};

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [usernameStatus, setUsernameStatus] =
    useState<AvailabilityStatus>(initialStatus);
  const [displayNameStatus, setDisplayNameStatus] =
    useState<AvailabilityStatus>(initialStatus);
  const [emailStatus, setEmailStatus] =
    useState<AvailabilityStatus>(initialStatus);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [popup, setPopup] = useState<RegisterPopup | null>(null);
  function setNotice(message: string) {
    if (!message) {
      setPopup(null);
      return;
    }
    setPopup({
      type: message.startsWith("สมัครสมาชิกสำเร็จ") ? "success" : "error",
      message,
    });
  }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const requestIds = useRef<Record<AvailabilityField, number>>({
    username: 0,
    displayName: 0,
    email: 0,
  });
  useEffect(() => {
    const value = username.trim();
    if (!value) return;
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(value)) {
      const timer = window.setTimeout(() => {
        setUsernameStatus({
          value,
          state: "error",
          message:
            "Username ต้องมี 3–24 ตัวอักษร ใช้ภาษาอังกฤษ ตัวเลข หรือ _",
        });
      }, 0);
      return () => window.clearTimeout(timer);
    }
    const requestId = ++requestIds.current.username;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setUsernameStatus({
        value,
        state: "checking",
        message: "กำลังตรวจสอบ Username...",
      });
      try {
        const response = await fetch(
          `/api/auth/check-availability?field=username&value=${encodeURIComponent(value)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );
        const result = await response.json();
        if (requestId !== requestIds.current.username) return;
        if (!response.ok || !result.ok) {
          setUsernameStatus({
            value,
            state: "error",
            message: "ตรวจสอบ Username ไม่สำเร็จ กรุณาลองใหม่",
          });
          return;
        }
        setUsernameStatus({
          value,
          state: result.available ? "available" : "taken",
          message: result.available
            ? "✓ Username นี้สามารถใช้ได้"
            : "✕ Username นี้มีผู้ใช้งานแล้ว",
        });
      } catch {
        if (controller.signal.aborted) return;
        if (requestId === requestIds.current.username) {
          setUsernameStatus({
            value,
            state: "error",
            message: "ตรวจสอบ Username ไม่สำเร็จ กรุณาลองใหม่",
          });
        }
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [username]);
  useEffect(() => {
    const value = displayName.trim();
    if (!value) return;
    if (value.length > 60) {
      const timer = window.setTimeout(() => {
        setDisplayNameStatus({
          value,
          state: "error",
          message: "Display Name ต้องไม่เกิน 60 ตัวอักษร",
        });
      }, 0);
      return () => window.clearTimeout(timer);
    }
    const requestId = ++requestIds.current.displayName;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setDisplayNameStatus({
        value,
        state: "checking",
        message: "กำลังตรวจสอบ Display Name...",
      });
      try {
        const response = await fetch(
          `/api/auth/check-availability?field=displayName&value=${encodeURIComponent(value)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );
        const result = await response.json();
        if (requestId !== requestIds.current.displayName) return;
        if (!response.ok || !result.ok) {
          setDisplayNameStatus({
            value,
            state: "error",
            message: "ตรวจสอบ Display Name ไม่สำเร็จ กรุณาลองใหม่",
          });
          return;
        }
        setDisplayNameStatus({
          value,
          state: result.available ? "available" : "taken",
          message: result.available
            ? "✓ Display Name นี้สามารถใช้ได้"
            : "✕ Display Name นี้มีผู้ใช้งานแล้ว",
        });
      } catch {
        if (controller.signal.aborted) return;
        if (requestId === requestIds.current.displayName) {
          setDisplayNameStatus({
            value,
            state: "error",
            message: "ตรวจสอบ Display Name ไม่สำเร็จ กรุณาลองใหม่",
          });
        }
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [displayName]);
  useEffect(() => {
    const value = email.trim();
    if (!value) return;
    if (
      value.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    ) {
      const timer = window.setTimeout(() => {
        setEmailStatus({
          value,
          state: "error",
          message: "กรุณากรอกอีเมลในรูปแบบที่ถูกต้อง",
        });
      }, 0);
      return () => window.clearTimeout(timer);
    }
    const requestId = ++requestIds.current.email;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setEmailStatus({
        value,
        state: "checking",
        message: "กำลังตรวจสอบ Email...",
      });
      try {
        const response = await fetch(
          `/api/auth/check-availability?field=email&value=${encodeURIComponent(value)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );
        const result = await response.json();
        if (requestId !== requestIds.current.email) return;
        if (!response.ok || !result.ok) {
          setEmailStatus({
            value,
            state: "error",
            message: "ตรวจสอบ Email ไม่สำเร็จ กรุณาลองใหม่",
          });
          return;
        }
        setEmailStatus({
          value,
          state: result.available ? "available" : "taken",
          message: result.available
            ? "✓ Email นี้สามารถใช้ได้"
            : "✕ Email นี้มีผู้ใช้งานแล้ว",
        });
      } catch {
        if (controller.signal.aborted) return;
        if (requestId === requestIds.current.email) {
          setEmailStatus({
            value,
            state: "error",
            message: "ตรวจสอบ Email ไม่สำเร็จ กรุณาลองใหม่",
          });
        }
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [email]);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    if (isSubmitting) return;
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(
      formData.get("confirmPassword") ?? ""
    );
    const normalizedUsername = username.trim();
    const normalizedDisplayName = displayName.trim();
    const normalizedEmail = email.trim();
    if (
      !normalizedUsername ||
      !normalizedDisplayName ||
      !normalizedEmail ||
      !password
    ) {
      setNotice("กรุณากรอกข้อมูลให้ครบถ้วน");
      return;
    }
    if (password.length < 8) {
      setNotice("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }
    if (password !== confirmPassword) {
      setNotice("รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }
    if (!acceptedTerms) {
      setNotice("กรุณายอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว");
      return;
    }
    const statuses = [
      { label: "Username", status: usernameStatus, value: normalizedUsername },
      { label: "Display Name", status: displayNameStatus, value: normalizedDisplayName },
      { label: "Email", status: emailStatus, value: normalizedEmail },
    ];
    const pendingField = statuses.find(
      ({ status, value }) =>
        status.value.toLowerCase() !== value.toLowerCase() ||
        status.state === "idle" ||
        status.state === "checking"
    );
    if (pendingField) {
      setNotice(
        `กรุณารอให้ระบบตรวจสอบ ${pendingField.label} ให้เสร็จก่อนสมัครสมาชิก`
      );
      return;
    }
    const invalidField = statuses.find(
      ({ status }) => status.state === "taken" || status.state === "error"
    );
    if (invalidField) {
      setNotice(
        invalidField.status.state === "taken"
          ? `${invalidField.label} นี้มีผู้ใช้งานแล้ว กรุณาใช้ข้อมูลอื่น`
          : `ตรวจสอบ ${invalidField.label} ไม่สำเร็จ กรุณาลองใหม่`
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await authClient.signUp.email({
        name: normalizedDisplayName,
        email: normalizedEmail,
        password,
        username: normalizedUsername,
        displayUsername: normalizedDisplayName,
      });
      if (result.error) {
        const errorCode = result.error.code ?? "";
        const errorMessage = result.error.message?.toLowerCase() ?? "";
        if (
          errorCode.includes("USERNAME") ||
          errorMessage.includes("username already") ||
          errorMessage.includes("username is already") ||
          errorMessage.includes("already exists")
        ) {
          setNotice("Username นี้อาจถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น");
        } else if (
          errorCode.includes("EMAIL") ||
          errorMessage.includes("email already") ||
          errorMessage.includes("email is already")
        ) {
          setNotice("อีเมลนี้อาจมีบัญชีอยู่แล้ว กรุณาใช้อีเมลอื่น");
        } else {
          setNotice("สมัครสมาชิกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง");
        }
        return;
      }
      setNotice("สมัครสมาชิกสำเร็จ กำลังไปหน้าเข้าสู่ระบบ...");
      // ป้องกันไม่ให้ผู้ใช้ค้างอยู่ใน Session ที่เกิดจากการสมัคร
      // หาก Better Auth สร้าง Session ให้อัตโนมัติ
      try {
        await authClient.signOut();
      } catch {
        // การสมัครสำเร็จแล้ว จึงไปหน้า Login ต่อ
      }
      router.replace("/login?registered=1");
      router.refresh();
    } catch {
      setNotice("ไม่สามารถเชื่อมต่อระบบสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsSubmitting(false);
    }
  }
  return (
    <main className="vq-auth-page vq-register-page">
      <div className="vq-auth-ambient vq-auth-ambient-one" aria-hidden="true" />
      <div className="vq-auth-ambient vq-auth-ambient-two" aria-hidden="true" />
      <div className="vq-auth-energy energy-one" aria-hidden="true" />
      <div className="vq-auth-energy energy-two" aria-hidden="true" />
      <div className="vq-auth-layout">
        <section className="vq-auth-showcase" aria-label="เข้าร่วมชุมชน VEQARI">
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
                style={{
                  width: "clamp(150px, 15vw, 220px)",
                  height: "auto",
                }}
              />
            </Link>
            <span className="vq-showcase-status">
              <i /> CREATOR SUPPORT PLATFORM
            </span>
          </header>
          <div className="vq-showcase-copy">
            <p className="vq-showcase-eyebrow">JOIN THE VEQARI COMMUNITY</p>
            <h1>
              เริ่มต้นเส้นทาง
              <br />
              ของคุณกับ <span>VEQARI</span>
            </h1>
            <p className="vq-showcase-description">
              สร้างพื้นที่ของคุณ เชื่อมต่อกับผู้สนับสนุน และเติบโตไปพร้อมคอมมูนิตี้ในแบบที่เป็นคุณ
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
                <strong>บัญชีเดียว ใช้ได้ทั้งครีเอเตอร์และผู้สนับสนุน</strong>
                <p>เริ่มต้นได้ง่าย พร้อมต่อยอดในอนาคต</p>
              </div>
            </article>
            <article className="vq-feature-card">
              <span className="vq-feature-icon">✦</span>
              <div>
                <strong>สร้างตัวตนในแบบของคุณ</strong>
                <p>ตั้งชื่อโปรไฟล์และแชร์พื้นที่ของคุณได้</p>
              </div>
            </article>
            <article className="vq-feature-card">
              <span className="vq-feature-icon">ϟ</span>
              <div>
                <strong>เริ่มต้นอย่างมั่นใจ</strong>
                <p>ยืนยันอีเมลเพื่อปลดล็อกฟีเจอร์ของแพลตฟอร์ม</p>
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
        <section className="vq-auth-form-side" aria-labelledby="vq-register-title">
          <div className="vq-auth-toplink">
            มีบัญชีแล้ว? <Link href="/login">เข้าสู่ระบบ</Link>
          </div>
          <section className="vq-auth-card">
            <div className="vq-card-topline">
              <span className="vq-auth-kicker-dot" /> JOIN THE COMMUNITY
            </div>
            <h2 id="vq-register-title">สร้างบัญชี VEQARI</h2>
            <p className="vq-auth-subtitle">
              บัญชีเดียวสำหรับครีเอเตอร์และผู้สนับสนุน เริ่มต้นสร้างพื้นที่ของคุณได้ที่นี่
            </p>
            <form className="vq-auth-form vq-register-form" onSubmit={handleSubmit}>
              <label htmlFor="vq-register-username">Username</label>
              <input
                id="vq-register-username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="เช่น veqari_creator"
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9_]{3,24}"
                title="ใช้ภาษาอังกฤษ ตัวเลข หรือ _ จำนวน 3–24 ตัวอักษร"
                value={username}
                onChange={(event) => {
                  const value = event.target.value;
                  setUsername(value);
                  setNotice("");
                  if (!value.trim()) setUsernameStatus(initialStatus);
                }}
                required
              />
              <AvailabilityMessage status={usernameStatus} />
              <p className="vq-auth-field-help">
                ใช้สำหรับเข้าสู่ระบบและค้นหาบัญชี · ภาษาอังกฤษ ตัวเลข และ _ จำนวน 3–24 ตัวอักษร
              </p>
              <label htmlFor="vq-register-display-name">Display Name</label>
              <input
                id="vq-register-display-name"
                name="displayName"
                type="text"
                autoComplete="nickname"
                placeholder="ชื่อที่ต้องการให้แสดงต่อสาธารณะ"
                maxLength={60}
                value={displayName}
                onChange={(event) => {
                  const value = event.target.value;
                  setDisplayName(value);
                  setNotice("");
                  if (!value.trim()) setDisplayNameStatus(initialStatus);
                }}
                required
              />
              <AvailabilityMessage status={displayNameStatus} />
              <label htmlFor="vq-register-email">Email</label>
              <input
                id="vq-register-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you\@example.com"
                maxLength={254}
                value={email}
                onChange={(event) => {
                  const value = event.target.value;
                  setEmail(value);
                  setNotice("");
                  if (!value.trim()) setEmailStatus(initialStatus);
                }}
                required
              />
              <AvailabilityMessage status={emailStatus} />
              <label htmlFor="vq-register-password">รหัสผ่าน</label>
              <div className="vq-auth-input-wrap vq-auth-password-wrap">
                <input
                  id="vq-register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="อย่างน้อย 8 ตัวอักษร"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="vq-auth-eye"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  aria-pressed={showPassword}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>
              <label htmlFor="vq-register-confirm-password">ยืนยันรหัสผ่าน</label>
              <div className="vq-auth-input-wrap vq-auth-password-wrap">
                <input
                  id="vq-register-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="vq-auth-eye"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  aria-label={
                    showConfirmPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"
                  }
                  aria-pressed={showConfirmPassword}
                >
                  <EyeIcon visible={showConfirmPassword} />
                </button>
              </div>
              <label className="vq-auth-checkbox-row">
                <input
                  type="checkbox"
                  name="acceptedTerms"
                  checked={acceptedTerms}
                  onChange={(event) => setAcceptedTerms(event.target.checked)}
                  required
                />
                <span>
                  ฉันยอมรับ <Link href="/terms">ข้อกำหนดการใช้งาน</Link> และ{" "}
                  <Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
                </span>
              </label>
              <button
                type="submit"
                className="vq-auth-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  "กำลังสร้างบัญชี..."
                ) : (
                  <>
                    สร้างบัญชี <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </form>
            <div className="vq-auth-divider">
              <span>หรือสมัครด้วย</span>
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
          </section>
          <footer className="vq-auth-footer">
            <span>© {new Date().getFullYear()} VEQARI Donate</span>
            <span>WE GROW CREATORS TOGETHER</span>
          </footer>
        </section>
      </div>
      {popup ? (
        <div
          className="vq-register-popup-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPopup(null);
          }}
        >
          <section
            className={`vq-register-popup vq-register-popup-${popup.type}`}
            role="alertdialog"
            aria-modal="true"
            aria-live="assertive"
            aria-labelledby="vq-register-popup-title"
          >
            <div className="vq-register-popup-icon" aria-hidden="true">
              {popup.type === "success" ? "✓" : popup.type === "warning" ? "!" : "×"}
            </div>
            <h2 id="vq-register-popup-title">
              {popup.type === "success" ? "สำเร็จ" : popup.type === "warning" ? "แจ้งเตือน" : "ไม่สามารถดำเนินการได้"}
            </h2>
            <p>{popup.message}</p>
            <button type="button" onClick={() => setPopup(null)}>
              ปิด
            </button>
          </section>
        </div>
      ) : null}
      <style jsx global>{`
        .vq-register-popup-backdrop {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: grid;
          place-items: center;
          padding: 24px;
          background: rgba(3, 5, 18, 0.76);
          backdrop-filter: blur(12px);
          animation: vqRegisterPopupFadeIn 180ms ease-out;
        }
        .vq-register-popup {
          width: min(100%, 420px);
          padding: 30px 26px 24px;
          border: 1px solid rgba(130, 151, 255, 0.25);
          border-radius: 22px;
          background: linear-gradient(145deg, #11162e, #090d1c);
          color: #f7f8ff;
          text-align: center;
          box-shadow: 0 24px 90px rgba(0, 0, 0, 0.48), 0 0 42px rgba(79, 91, 255, 0.13);
        }
        .vq-register-popup-icon {
          display: grid;
          place-items: center;
          width: 54px;
          height: 54px;
          margin: 0 auto 16px;
          border: 1px solid currentColor;
          border-radius: 50%;
          font-size: 30px;
          line-height: 1;
        }
        .vq-register-popup-error .vq-register-popup-icon { color: #ff7d96; }
        .vq-register-popup-warning .vq-register-popup-icon { color: #ffd166; }
        .vq-register-popup-success .vq-register-popup-icon { color: #51e2ac; }
        .vq-register-popup h2 {
          margin: 0 0 10px;
          font-size: 21px;
          font-weight: 700;
        }
        .vq-register-popup p {
          margin: 0;
          color: #c8cde0;
          font-size: 14px;
          line-height: 1.75;
          overflow-wrap: anywhere;
        }
        .vq-register-popup button {
          min-width: 110px;
          margin-top: 24px;
          padding: 11px 24px;
          border: 0;
          border-radius: 12px;
          background: linear-gradient(100deg, #5865f2, #9b5cff);
          color: white;
          font: inherit;
          font-weight: 700;
          cursor: pointer;
          transition: transform 160ms ease, filter 160ms ease;
        }
        .vq-register-popup button:hover {
          filter: brightness(1.12);
          transform: translateY(-1px);
        }
        @keyframes vqRegisterPopupFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .vq-register-popup-backdrop { animation: none; }
          .vq-register-popup button { transition: none; }
        }
      `}</style>
    </main>
  );
}
