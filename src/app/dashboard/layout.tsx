
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { recordFreeEntitlementActivity } from "@/lib/quota";
import DashboardShell from "./dashboard-shell";
import "./dashboard-layout.css";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  await recordFreeEntitlementActivity(session.user.id);

  return (
    <DashboardShell
      user={{
        name: session.user.name || "ผู้ใช้งาน",
        email: session.user.email || "",
      }}
    >
      {children}
    </DashboardShell>
  );
}
