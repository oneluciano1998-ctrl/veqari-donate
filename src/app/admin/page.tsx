import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const principal = await getAuthorizationPrincipal(await headers());

  if (!principal || (principal.role !== "OWNER" && principal.role !== "ADMIN")) {
    redirect("/dashboard");
  }

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>VEQARI DONATE PLATFORM</p>

            <h1 className={styles.title}>Admin Console</h1>

            <p className={styles.description}>
              พื้นที่จัดการระบบสำหรับบัญชีผู้ดูแลที่ได้รับอนุญาต
            </p>
          </div>

          <Link href="/" className={styles.homeButton}>
            <span aria-hidden="true">⌂</span>
            กลับหน้าเว็บไซต์
          </Link>
        </header>

        <section className={styles.accessCard} aria-labelledby="access-title">
          <div className={styles.cardHeading}>
            <div>
              <p className={styles.cardEyebrow}>ACCOUNT SECURITY</p>

              <h2 id="access-title" className={styles.cardTitle}>
                สิทธิ์การเข้าถึง
              </h2>
            </div>

            <span className={styles.status}>
              <span className={styles.statusDot} />
              Authorized
            </span>
          </div>

          <div className={styles.accessDetails}>
            <div className={styles.detail}>
              <span>Role</span>
              <strong>
                {principal.role === "OWNER" ? "Owner" : "Admin"}
              </strong>
            </div>

            <div className={styles.detail}>
              <span>Status</span>
              <strong>Authorized</strong>
            </div>
          </div>

          <p className={styles.note}>
            บัญชีของคุณได้รับอนุญาตให้เข้าถึงพื้นที่จัดการระบบ
          </p>
        </section>

        <section className={styles.section} aria-labelledby="tools-title">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.cardEyebrow}>ADMINISTRATION</p>

              <h2 id="tools-title" className={styles.sectionTitle}>
                เครื่องมือจัดการ
              </h2>
            </div>

            <span className={styles.sectionHint}>
              เมนูที่พร้อมใช้งาน
            </span>
          </div>

          <Link
            href="/admin/billing/company-transactions"
            className={styles.toolCard}
          >
            <span className={styles.toolIcon} aria-hidden="true">
              ฿
            </span>

            <span className={styles.toolCopy}>
              <strong>รายงานธุรกรรมบริษัท</strong>
              <span>
                ตรวจสอบธุรกรรมที่ผ่านการยืนยันและดาวน์โหลดรายงาน PDF
              </span>
            </span>

            <span className={styles.toolArrow} aria-hidden="true">
              ›
            </span>
          </Link>

          <Link
            href="/admin/billing/documents"
            className={styles.secondaryLink}
          >
            จัดการเอกสารการชำระเงิน
            <span aria-hidden="true">›</span>
          </Link>
        </section>
      </div>
    </main>
  );
}
