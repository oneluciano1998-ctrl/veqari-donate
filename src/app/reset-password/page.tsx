
"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import "./reset-password.css";

function PasswordEyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {visible ? (
        <>
          <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 10.6a2 2 0 002.8 2.8" />
          <path d="M9.9 5.2A11.5 11.5 0 0112 5c5 0 8.3 4.1 9.5 7-.4 1-1.2 2.2-2.3 3.3" />
          <path d="M6.2 6.2C3.9 7.7 2.8 10 2.5 12c.6 1.5 1.8 3.1 3.5 4.3A10 10 0 0012 19c1.1 0 2.1-.2 3-.5" />
        </>
      )}
    </svg>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) return;

    setErrorMessage("");

    if (!token) {
      setErrorMessage(
        "ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือไม่มี Token กรุณาขอลิงก์ใหม่"
      );
      return;
    }

    if (password.length < 8) {
      setErrorMessage("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (result.error) {
        setErrorMessage(
          "รีเซ็ตรหัสผ่านไม่สำเร็จ ลิงก์อาจหมดอายุหรือถูกใช้งานแล้ว กรุณาขอลิงก์ใหม่"
        );
        return;
      }

      setIsSubmitted(true);
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
    } catch {
      setErrorMessage(
        "ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="vq-reset-page">
      <div
        className="vq-reset-ambient vq-reset-ambient-one"
        aria-hidden="true"
      />
      <div
        className="vq-reset-ambient vq-reset-ambient-two"
        aria-hidden="true"
      />

      <section className="vq-reset-card">
        <Link
          href="/"
          className="vq-reset-brand"
          aria-label="VEQARI Donate หน้าแรก"
        >
          <Image
            src="/images/veqari.png"
            alt="VEQARI Donate"
            width={220}
            height={90}
            priority
            className="vq-reset-logo"
          />
        </Link>

        <div className="vq-reset-icon" aria-hidden="true">
          {isSubmitted ? "✓" : "✦"}
        </div>

        {isSubmitted ? (
          <>
            <p className="vq-reset-eyebrow">PASSWORD UPDATED</p>
            <h1>เปลี่ยนรหัสผ่านสำเร็จ</h1>
            <p className="vq-reset-description">
              รหัสผ่านใหม่ของคุณถูกบันทึกแล้ว
              กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่อีกครั้ง
            </p>

            <button
              type="button"
              className="vq-reset-submit"
              onClick={() => router.replace("/login?passwordReset=1")}
            >
              กลับเข้าสู่ระบบ
              <span aria-hidden="true"> →</span>
            </button>
          </>
        ) : (
          <>
            <p className="vq-reset-eyebrow">SECURE YOUR ACCOUNT</p>
            <h1>ตั้งรหัสผ่านใหม่</h1>
            <p className="vq-reset-description">
              กรุณากำหนดรหัสผ่านใหม่สำหรับบัญชี VEQARI Donate
              ของคุณ
            </p>

            <form className="vq-reset-form" onSubmit={handleSubmit}>
              <label htmlFor="vq-reset-password">รหัสผ่านใหม่</label>

              <div className="vq-reset-password-wrap">
                <input
                  id="vq-reset-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="อย่างน้อย 8 ตัวอักษร"
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  disabled={isSubmitting}
                />

                <button
                  type="button"
                  className="vq-reset-password-toggle"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={
                    showPassword ? "ซ่อนรหัสผ่านใหม่" : "แสดงรหัสผ่านใหม่"
                  }
                  aria-pressed={showPassword}
                  disabled={isSubmitting}
                >
                  <PasswordEyeIcon visible={showPassword} />
                </button>
              </div>

              <label htmlFor="vq-reset-confirm-password">
                ยืนยันรหัสผ่านใหม่
              </label>

              <div className="vq-reset-password-wrap">
                <input
                  id="vq-reset-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  required
                  disabled={isSubmitting}
                />

                <button
                  type="button"
                  className="vq-reset-password-toggle"
                  onClick={() =>
                    setShowConfirmPassword((current) => !current)
                  }
                  aria-label={
                    showConfirmPassword
                      ? "ซ่อนรหัสผ่านที่ยืนยัน"
                      : "แสดงรหัสผ่านที่ยืนยัน"
                  }
                  aria-pressed={showConfirmPassword}
                  disabled={isSubmitting}
                >
                  <PasswordEyeIcon visible={showConfirmPassword} />
                </button>
              </div>

              {errorMessage ? (
                <p className="vq-reset-error" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <button
                type="submit"
                className="vq-reset-submit"
                disabled={isSubmitting || !token}
              >
                {isSubmitting ? (
                  "กำลังบันทึกรหัสผ่าน..."
                ) : (
                  <>
                    บันทึกรหัสผ่านใหม่
                    <span aria-hidden="true"> →</span>
                  </>
                )}
              </button>

              {!token ? (
                <p className="vq-reset-hint" role="status">
                  ไม่พบ Token ในลิงก์นี้ กรุณากลับไปขอลิงก์รีเซ็ตรหัสผ่านใหม่
                </p>
              ) : null}
            </form>
          </>
        )}

        <div className="vq-reset-backlinks">
          <Link href="/forgot-password">ขอลิงก์รีเซ็ตใหม่</Link>
          <span aria-hidden="true">·</span>
          <Link href="/login">เข้าสู่ระบบ</Link>
        </div>

        <footer className="vq-reset-footer">
          © {new Date().getFullYear()} VEQARI Donate
        </footer>
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="vq-reset-page">
          <section className="vq-reset-card">
            <p className="vq-reset-description">
              กำลังโหลดหน้าตั้งรหัสผ่านใหม่...
            </p>
          </section>
        </main>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
