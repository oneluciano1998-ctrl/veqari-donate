import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import LogoutButton from "./logout-button";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "48px 24px",
        background: "#080b18",
        color: "#f8fafc",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "760px",
          margin: "0 auto",
          padding: "32px",
          border: "1px solid #26314b",
          borderRadius: "16px",
          background: "#10162a",
        }}
      >
        <p
          style={{
            margin: "0 0 12px",
            color: "#60a5fa",
            fontSize: "13px",
            letterSpacing: "2px",
          }}
        >
          VEQARI DONATE
        </p>

        <h1 style={{ margin: "0 0 12px", fontSize: "28px" }}>
          Dashboard
        </h1>

        <p style={{ color: "#a8b3cc", lineHeight: 1.7 }}>
          คุณเข้าสู่ระบบแล้ว และ Session ได้รับการตรวจสอบจาก Server
          เรียบร้อย
        </p>

        <div
          style={{
            marginTop: "28px",
            padding: "20px",
            borderRadius: "12px",
            background: "#171f36",
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: "18px" }}>
            ข้อมูลบัญชี
          </h2>

          <p>
            <strong>ชื่อที่แสดง:</strong>{" "}
            {session.user.name || "ยังไม่ได้ตั้งชื่อ"}
          </p>

          <p style={{ overflowWrap: "anywhere" }}>
            <strong>อีเมล:</strong>{" "}
            {session.user.email || "ไม่มีข้อมูล"}
          </p>
        </div>

        <div style={{ marginTop: "24px" }}>
          <LogoutButton />
        </div>
      </section>
    </main>
  );
}