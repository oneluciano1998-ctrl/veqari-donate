
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAuthorizationPrincipal } from "@/lib/authorization";
import { recordFreeEntitlementActivity } from "@/lib/quota";
import DashboardShell from "./dashboard-shell";
import "./dashboard-layout.css";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const requestHeaders = await headers();

  const session = await auth.api.getSession({
    headers: requestHeaders,
  });

  if (!session) {
    redirect("/login");
  }

  const principal = await getAuthorizationPrincipal(requestHeaders);

  if (!principal || principal.userId !== session.user.id) {
    return (
      <main role="alert">
        ไม่สามารถตรวจสอบสิทธิ์การใช้งานได้ กรุณาเข้าสู่ระบบอีกครั้ง
      </main>
    );
  }

  await recordFreeEntitlementActivity(principal.userId);

  return (
    <DashboardShell
      user={{
        name: session.user.name || "ผู้ใช้งาน",
        email: session.user.email || "",
      }}
      userId={session.user.id}
      role={principal.role}
    >
      {children}
    </DashboardShell>
  );
}
