"use client";

import "./homepage-feed.css";

type HomeErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function HomeError({ reset }: HomeErrorProps) {
  return (
    <main className="vq-feed vq-feed-error-page" role="alert">
      <section className="vq-feed-error-card">
        <p className="vq-feed-eyebrow">VEQARI COMMUNITY</p>
        <h1>ไม่สามารถโหลดหน้า Feed ได้</h1>
        <p>
          เกิดข้อผิดพลาดระหว่างโหลดหน้า กรุณาลองอีกครั้ง
          หากยังพบปัญหา โปรดลองใหม่ภายหลัง
        </p>
        <button type="button" onClick={reset}>
          ลองอีกครั้ง
        </button>
      </section>
    </main>
  );
}
