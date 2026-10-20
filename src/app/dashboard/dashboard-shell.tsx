"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import LogoutButton from "./logout-button";

type DashboardShellProps = {
  children: React.ReactNode;
  user: {
    name: string;
    email: string;
  };
};

const navigation = [
  {
    label: "ภาพรวม",
    description: "Dashboard Overview",
    href: "/dashboard",
    icon: "◈",
    enabled: true,
  },
  {
    label: "โปรไฟล์ของฉัน",
    description: "Profile & Account",
    href: "/dashboard/profile",
    icon: "◉",
    enabled: true,
  },
  {
    label: "หน้าโดเนท",
    description: "Donation Page",
    href: "/dashboard/donation-page",
    icon: "↗",
    enabled: true,
  },
  {
    label: "ผู้สนับสนุน",
    description: "Donor Records",
    href: "/dashboard/donors",
    icon: "◎",
    enabled: true,
  },
  {
    label: "กล่องข้อความ",
    description: "Donation Inbox",
    href: "/dashboard/inbox",
    icon: "▤",
    enabled: true,
  },
  {
    label: "Widget สำหรับ OBS",
    description: "OBS Widgets",
    href: "/dashboard/widgets",
    icon: "▣",
    enabled: true,
  },
  {
    label: "แพ็กเกจและบิล",
    description: "Plans & Billing",
    href: "/dashboard/billing",
    icon: "◇",
    enabled: true,
  },
  {
    label: "โควตาของฉัน",
    description: "Quota Usage",
    href: "/dashboard/quota",
    icon: "◌",
    enabled: true,
  },
  {
    label: "ตั้งค่า",
    description: "Account Settings",
    href: "/dashboard/settings",
    icon: "⚙",
    enabled: true,
  },
];

function getBreadcrumb(pathname: string) {
  if (pathname === "/dashboard") return "Workspace";
  if (pathname.startsWith("/dashboard/profile")) return "Profile";
  if (pathname.startsWith("/dashboard/donation-page")) {
    return "Donation Page";
  }
  if (pathname === "/dashboard/donors") return "Donor Records";
  if (pathname.startsWith("/dashboard/inbox")) return "Donation Inbox";
  if (pathname.startsWith("/dashboard/billing")) return "Plans & Billing";
  if (pathname.startsWith("/dashboard/quota")) return "Quota Usage";
  if (pathname.startsWith("/dashboard/settings")) return "Account Settings";
  if (pathname === "/dashboard/widgets") return "OBS Widgets";
  if (pathname.startsWith("/dashboard/widgets/")) {
    return "OBS Widget Settings";
  }

  return "Workspace";
}

export default function DashboardShell({
  children,
  user,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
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
        ]
          .filter(Boolean)
          .join(" ")}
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

          {navigation.map((item) => {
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
                    {item.icon}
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
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-current={isActive ? "page" : undefined}
              >
                <span className="vq-dashboard-nav-icon">
                  {item.icon}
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
        <header className="vq-dashboard-header">
          <div className="vq-dashboard-header-left">
            <button
              type="button"
              className="vq-dashboard-menu-toggle"
              aria-label={mobileMenuOpen ? "ปิดเมนู" : "เปิดเมนู"}
              aria-expanded={mobileMenuOpen}
              onClick={() =>
                setMobileMenuOpen((current) => !current)
              }
            >
              <span />
              <span />
              <span />
            </button>

            <div className="vq-dashboard-breadcrumb">
              <span>VEQARI</span>
              <span className="vq-dashboard-breadcrumb-separator">
                /
              </span>
              <strong>{getBreadcrumb(pathname)}</strong>
            </div>
          </div>

          <div className="vq-dashboard-header-right">
            <div
              className="vq-dashboard-user"
              title={user.email || user.name}
            >
              <span className="vq-dashboard-avatar">
                {user.name.trim().charAt(0).toUpperCase() || "V"}
              </span>
              <span className="vq-dashboard-user-copy">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </span>
            </div>

            <div className="vq-dashboard-header-logout">
              <LogoutButton />
            </div>
          </div>
        </header>

        <main className="vq-dashboard-content">{children}</main>
      </div>
    </div>
  );
}