
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const access = await getAdminAccess();

  if (!access.authorized) {
    if (
      access.reason === "unauthenticated" ||
      access.reason === "unverified_email"
    ) {
      redirect("/login");
    }

    redirect("/dashboard");
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "32px",
        background: "#080b12",
        color: "#f5f7ff",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <section style={{ maxWidth: "960px", margin: "0 auto" }}>
        <p style={{ color: "#8b9bb8", fontSize: "12px", letterSpacing: "2px" }}>
          VEQARI DONATE PLATFORM
        </p>

        <h1 style={{ fontSize: "30px", marginBottom: "8px" }}>
          Admin Console
        </h1>

        <p style={{ color: "#aab5c8" }}>
          พื้นที่จัดการระบบสำหรับบัญชีที่ได้รับอนุญาต
        </p>

        <section
          style={{
            marginTop: "28px",
            padding: "24px",
            border: "1px solid #263247",
            borderRadius: "12px",
            background: "#101622",
          }}
        >
          <h2 style={{ fontSize: "18px", marginTop: 0 }}>
            Account Access
          </h2>

          <p>
            Role: <strong>{access.role === "owner" ? "Owner" : "Admin Tester"}</strong>
          </p>

          <p>
            Status: <strong>Authorized</strong>
          </p>

          <p style={{ color: "#aab5c8", fontSize: "14px" }}>
            หน้านี้เป็นจุดเริ่มต้นสำหรับตรวจสอบสิทธิ์เท่านั้น
            ยังไม่มีการแก้ไขข้อมูลหรือดำเนินการกับการชำระเงินจริง
          </p>
        </section>
      </section>
    </main>
  );
}
