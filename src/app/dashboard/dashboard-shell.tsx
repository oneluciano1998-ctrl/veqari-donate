
"use client";

import { createContext, useContext, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PlatformRole } from "@/lib/permissions";

const DashboardUserContext = createContext<string | null>(null);

export function useDashboardUserId(): string {
  const userId = useContext(DashboardUserContext);

  if (!userId) {
    throw new Error(
      "useDashboardUserId must be used within DashboardShell.",
    );
  }

  return userId;
}

type DashboardIconName =
  | "overview"
  | "profile"
  | "account"
  | "donation"
  | "donors"
  | "inbox"
  | "widgets"
  | "billing"
  | "quota"
  | "settings"
  | "admin";

function DashboardIcon({ name }: { name: DashboardIconName }) {
  const commonProps = {
    width: 19,
    height: 19,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "overview":
      return <svg {...commonProps}><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="5" rx="2" /><rect x="13" y="10" width="8" height="11" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /></svg>;
    case "profile":
      return <svg {...commonProps}><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></svg>;
    case "account":
      return <svg {...commonProps}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h5M8 16h8" /></svg>;
    case "donation":
      return <svg {...commonProps}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;
    case "donors":
      return <svg {...commonProps}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case "inbox":
      return <svg {...commonProps}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 13h5l2 3h4l2-3h5M7 8h10" /></svg>;
    case "widgets":
      return <svg {...commonProps}><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></svg>;
    case "billing":
      return <svg {...commonProps}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h8M8 15h4M8 18h8" /></svg>;
    case "quota":
      return <svg {...commonProps}><circle cx="12" cy="12" r="9" /><path d="M12 3v9l6.4 6.4" /><path d="M8 12h.01" /></svg>;
    case "settings":
      return <svg {...commonProps}><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a8 8 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1 0 1.7Z" transform="translate(-1 -1) scale(1.08)" /></svg>;
    case "admin":
      return <svg {...commonProps}><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" /></svg>;
    default:
      return null;
  }
}

type NavigationItem = {
  label: string;
  description: string;
  href: string;
  icon: DashboardIconName;
  enabled: boolean;
};

const navigation: NavigationItem[] = [
  {
    label: "ภาพรวม",
    description: "Dashboard Overview",
    href: "/dashboard",
    icon: "overview",
    enabled: true,
  },
  {
    label: "โปรไฟล์ของฉัน",
    description: "Creator Profile",
    href: "/dashboard/profile",
    icon: "profile",
    enabled: true,
  },
  {
    label: "ข้อมูลบัญชี",
    description: "Account Information & Status",
    href: "/dashboard/account",
    icon: "account",
    enabled: true,
  },
  {
    label: "หน้าโดเนท",
    description: "Donation Page",
    href: "/dashboard/donation-page",
    icon: "donation",
    enabled: true,
  },
  {
    label: "ผู้สนับสนุน",
    description: "Donor Records",
    href: "/dashboard/donors",
    icon: "donors",
    enabled: true,
  },
  {
    label: "กล่องข้อความ",
    description: "Donation Inbox",
    href: "/dashboard/inbox",
    icon: "inbox",
    enabled: true,
  },
  {
    label: "Widget สำหรับ OBS",
    description: "OBS Widgets",
    href: "/dashboard/widgets",
    icon: "widgets",
    enabled: true,
  },
  {
    label: "แพ็กเกจและบิล",
    description: "Plans & Billing",
    href: "/dashboard/billing",
    icon: "billing",
    enabled: true,
  },
  {
    label: "โควตาของฉัน",
    description: "Quota Usage",
    href: "/dashboard/quota",
    icon: "quota",
    enabled: true,
  },
  {
    label: "ตั้งค่า",
    description: "Account Settings",
    href: "/dashboard/settings",
    icon: "settings",
    enabled: true,
  },
];

type DashboardShellProps = {
  children: React.ReactNode;
  user: {
    name: string;
    email: string;
  };
  userId: string;
  role: PlatformRole;
};

export default function DashboardShell({
  children,
  userId,
  role,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <DashboardUserContext.Provider value={userId}>
      <div className="vq-dashboard">
        {mobileMenuOpen ? (
          <button
            type="button"
            className="vq-dashboard-overlay"
            aria-label="ปิดเมนู"
            onClick={closeMobileMenu}
          />
        ) : null}

        <aside
          className={[
            "vq-dashboard-sidebar",
            mobileMenuOpen ? "is-mobile-open" : "",
          ].filter(Boolean).join(" ")}
        >
          <Link
            href="/dashboard"
            className="vq-dashboard-brand"
            onClick={closeMobileMenu}
            aria-label="VEQARI Donate — ไปหน้าภาพรวม"
            style={{ justifyContent: "center" }}
          >
            <Image
              src="/images/veqari.png"
              alt="VEQARI Donate — We Carry Creators Forward"
              width={200}
              height={133}
              priority
              style={{
                display: "block",
                width: "100%",
                maxWidth: "150px",
                height: "auto",
                objectFit: "contain",
              }}
            />
          </Link>

          <div className="vq-dashboard-workspace">
            <span className="vq-dashboard-workspace-dot" />
            <span>CREATOR WORKSPACE</span>
          </div>

          <nav className="vq-dashboard-nav" aria-label="เมนูหลัก">
            <p className="vq-dashboard-nav-heading">เมนูหลัก</p>

            {[...navigation, ...(role === "OWNER" || role === "ADMIN" ? [{
              label: "เข้าสู่ระบบหลังบ้าน",
              description: "Admin Console",
              href: "/admin",
              icon: "admin" as const,
              enabled: true,
            }] : [])].map((item) => {
              const isActive =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : item.enabled &&
                    (pathname === item.href ||
                      pathname.startsWith(`${item.href}/`));

              if (!item.enabled) {
                return (
                  <div
                    key={item.href}
                    className="vq-dashboard-nav-item is-disabled"
                    aria-disabled="true"
                    title="เมนูนี้ยังอยู่ระหว่างพัฒนา"
                  >
                    <span className="vq-dashboard-nav-icon">
                      <DashboardIcon name={item.icon} />
                    </span>

                    <span className="vq-dashboard-nav-copy">
                      <strong>{item.label}</strong>
                      <small>{item.description}</small>
                    </span>

                    <span className="vq-dashboard-coming-soon">
                      เร็ว ๆ นี้
                    </span>
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobileMenu}
                  className={[
                    "vq-dashboard-nav-item",
                    isActive ? "is-active" : "",
                  ].filter(Boolean).join(" ")}
                  aria-current={isActive ? "page" : undefined}
                >
                  <span className="vq-dashboard-nav-icon">
                    <DashboardIcon name={item.icon} />
                  </span>

                  <span className="vq-dashboard-nav-copy">
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>

                  {isActive ? (
                    <span className="vq-dashboard-nav-indicator" />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="vq-dashboard-sidebar-footer">
            <div className="vq-dashboard-status">
              <span className="vq-dashboard-status-dot" />
              <span>ระบบบัญชี</span>
              <strong>เชื่อมต่อแล้ว</strong>
            </div>
            <p>VEQARI DONATE V.1</p>
            <p>BY LUMINA TECHNOLOGIES</p>
          </div>
        </aside>

        <div className="vq-dashboard-main">
          <button
            type="button"
            className="vq-dashboard-menu-toggle"
            aria-label={mobileMenuOpen ? "ปิดเมนู" : "เปิดเมนู"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((current) => !current)}
            style={{
              position: "fixed",
              right: "18px",
              bottom: "18px",
              zIndex: 60,
            }}
          >
            <span />
            <span />
            <span />
          </button>

          <main className="vq-dashboard-content">
            {children}
          </main>
        </div>
      </div>
    </DashboardUserContext.Provider>
  );
}
