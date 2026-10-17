
"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { authClient } from "@/lib/auth-client";
import "./forgot-password.css";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setErrorMessage("กรุณากรอกอีเมลของคุณ");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const result = await authClient.requestPasswordReset({
        email: normalizedEmail,
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (result.error) {
        setErrorMessage(
          "ไม่สามารถส่งคำขอได้ในขณะนี้ กรุณาลองใหม่ภายหลัง"
        );
        return;
      }

      setIsSubmitted(true);
    } catch {
      setErrorMessage(
        "ไม่สามารถเชื่อมต่อระบบได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="vq-forgot-page">
      <div
        className="vq-forgot-ambient vq-forgot-ambient-one"
        aria-hidden="true"
      />
      <div
        className="vq-forgot-ambient vq-forgot-ambient-two"
        aria-hidden="true"
      />

      <section className="vq-forgot-card">
        <Link
          href="/"
          className="vq-forgot-brand"
          aria-label="VEQARI Donate หน้าแรก"
        >
          <Image
            src="/images/veqari.png"
            alt="VEQARI Donate"
            width={220}
            height={90}
            priority
            className="vq-forgot-logo"
          />
        </Link>

        <div className="vq-forgot-icon" aria-hidden="true">
          {isSubmitted ? "✉" : "↻"}
        </div>

        {isSubmitted ? (
          <>
            <p className="vq-forgot-eyebrow">CHECK YOUR INBOX</p>

            <h1>ตรวจสอบอีเมลของคุณ</h1>

            <p className="vq-forgot-description">
              หากอีเมลนี้มีบัญชี VEQARI Donate
              ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้คุณ
              กรุณาตรวจสอบกล่องจดหมายและ Spam/Junk
            </p>

            <div className="vq-forgot-notice" role="status">
              คำขอของคุณได้รับการดำเนินการแล้ว
              หากยังไม่ได้รับอีเมล โปรดลองอีกครั้งภายหลัง
            </div>

            <button
              type="button"
              className="vq-forgot-submit"
              onClick={() => {
                setIsSubmitted(false);
                setEmail("");
                setErrorMessage("");
              }}
            >
              กลับไปกรอกอีเมลอีกครั้ง
            </button>
          </>
        ) : (
          <>
            <p className="vq-forgot-eyebrow">ACCOUNT RECOVERY</p>

            <h1>ลืมรหัสผ่าน?</h1>

            <p className="vq-forgot-description">
              ไม่ต้องกังวล กรอกอีเมลที่ใช้สมัครสมาชิก
              แล้วเราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้คุณ
            </p>

            <form
              className="vq-forgot-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <label htmlFor="vq-forgot-email">อีเมลที่ใช้สมัครสมาชิก</label>

              <div className="vq-forgot-input-wrap">
                <span aria-hidden="true">✉</span>
                <input
                  id="vq-forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  maxLength={254}
                  disabled={isSubmitting}
                />
              </div>

              {errorMessage ? (
                <p className="vq-forgot-error" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <button
                type="submit"
                className="vq-forgot-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  "กำลังส่งคำขอ..."
                ) : (
                  <>
                    ส่งลิงก์รีเซ็ตรหัสผ่าน
                    <span aria-hidden="true"> →</span>
                  </>
                )}
              </button>
            </form>
          </>
        )}

        <div className="vq-forgot-backlinks">
          <Link href="/login">← กลับเข้าสู่ระบบ</Link>
          <span aria-hidden="true">·</span>
          <Link href="/register">สมัครสมาชิก</Link>
        </div>

        <footer className="vq-forgot-footer">
          © {new Date().getFullYear()} VEQARI Donate
        </footer>
      </section>
    </main>
  );
}
