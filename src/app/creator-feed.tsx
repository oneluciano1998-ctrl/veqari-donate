"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import LogoutButton from "./dashboard/logout-button";
import {
  CreatorDirectory,
  CreatorSearchSuggestions,
  useCreatorDirectory,
} from "@/components/creator-directory";
import "./homepage-feed.css";

type CreatorFeedProps = {
  user: {
    name: string;
    email: string;
  };
};

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function AccountChevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={expanded ? "is-expanded" : ""}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="vq-feed-empty">
      <span className="vq-feed-empty-mark" aria-hidden="true" />
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

export default function CreatorFeed({ user }: CreatorFeedProps) {
  const [query, setQuery] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLFormElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const directory = useCreatorDirectory(query);

  useEffect(() => {
    if (!accountOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !accountRef.current?.contains(event.target)
      ) {
        setAccountOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountOpen]);

  useEffect(() => {
    if (!searchOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      ) {
        setSearchOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchOpen(false);
        searchInputRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [searchOpen]);

  const initial = user.name.trim().slice(0, 1).toUpperCase() || "V";

  return (
    <div className="vq-feed">
      <header className="vq-feed-topbar">
        <div className="vq-feed-topbar-inner">
          <Link className="vq-feed-brand" href="/" aria-label="VEQARI Feed">
            <Image
              src="/images/veqari.png"
              alt="VEQARI DONATE"
              width={160}
              height={48}
              priority
            />
          </Link>

          <nav className="vq-feed-nav" aria-label="เมนูหลัก">
            <Link
              className="vq-feed-nav-link is-active"
              href="/"
              aria-current="page"
            >
              หน้าแรก
            </Link>
            <Link className="vq-feed-nav-link" href="/dashboard">
              Creator Studio
            </Link>
          </nav>

          <form
            ref={searchRef}
            className="vq-feed-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              setSearchOpen(true);
              directory.submit();
            }}
          >
            <SearchIcon />
            <label className="vq-feed-sr-only" htmlFor="creator-feed-search">
              ค้นหา Username, Creator หรือช่องโดเนท
            </label>
            <input
              ref={searchInputRef}
              id="creator-feed-search"
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="ค้นหา Username, Creator หรือช่องโดเนท"
              autoComplete="off"
              aria-controls={
                searchOpen && query.trim()
                  ? "creator-feed-search-results"
                  : undefined
              }
            />
            {query ? (
              <button
                type="button"
                className="vq-feed-search-clear"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(true);
                  searchInputRef.current?.focus();
                }}
                aria-label="ล้างคำค้นหา"
              >
                ล้าง
              </button>
            ) : null}
            {searchOpen && query.trim() ? (
              <CreatorSearchSuggestions
                state={directory}
                query={query.trim()}
                onSelect={() => setSearchOpen(false)}
              />
            ) : null}
          </form>

          <div className="vq-feed-account" ref={accountRef}>
            <button
              ref={accountButtonRef}
              type="button"
              className="vq-feed-account-trigger"
              aria-expanded={accountOpen}
              aria-controls="vq-feed-account-panel"
              onClick={() => setAccountOpen((open) => !open)}
            >
              <span className="vq-feed-avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="vq-feed-account-label">บัญชี</span>
              <AccountChevron expanded={accountOpen} />
            </button>

            {accountOpen ? (
              <div
                className="vq-feed-account-panel"
                id="vq-feed-account-panel"
                aria-label="เมนูบัญชี"
              >
                <div className="vq-feed-account-identity">
                  <span className="vq-feed-avatar is-large" aria-hidden="true">
                    {initial}
                  </span>
                  <span>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </span>
                </div>
                <nav className="vq-feed-account-links" aria-label="บัญชีของฉัน">
                  <Link href="/dashboard/profile">โปรไฟล์</Link>
                  <Link href="/dashboard/account">ข้อมูลบัญชี</Link>
                  <Link href="/dashboard/settings">ตั้งค่า</Link>
                </nav>
                <div className="vq-feed-account-signout">
                  <LogoutButton
                    label="ออกจากระบบ"
                    pendingLabel="กำลังออกจากระบบ..."
                  />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="vq-feed-main">
        <section className="vq-feed-primary" aria-labelledby="vq-feed-title">
          <div className="vq-feed-heading">
            <div>
              <p className="vq-feed-eyebrow">VEQARI COMMUNITY</p>
              <h1 id="vq-feed-title">Creator Feed</h1>
              <p>
                พื้นที่ติดตามครีเอเตอร์และกิจกรรมบน VEQARI
              </p>
            </div>
            <Link className="vq-feed-studio-link" href="/dashboard">
              ไปยัง Creator Studio
            </Link>
          </div>

          <section className="vq-feed-stream" aria-labelledby="vq-feed-stream-title">
            <div className="vq-feed-section-heading">
              <div>
                <p className="vq-feed-eyebrow">CREATOR DIRECTORY</p>
                <h2 id="vq-feed-stream-title">ค้นพบครีเอเตอร์</h2>
              </div>
              <span className="vq-feed-live-state">
                <span aria-hidden="true" />
                บัญชีสาธารณะ
              </span>
            </div>
            <CreatorDirectory
              state={directory}
              query={query.trim()}
              variant="feed"
            />
          </section>
        </section>

        <aside className="vq-feed-sidebar" aria-label="ภาพรวมชุมชน">
          <section className="vq-feed-panel" aria-labelledby="vq-feed-activity-title">
            <div className="vq-feed-panel-heading">
              <div>
                <p className="vq-feed-eyebrow">COMMUNITY ACTIVITY</p>
                <h2 id="vq-feed-activity-title">กิจกรรมล่าสุด</h2>
              </div>
            </div>
            <EmptyState
              title="ยังไม่มีกิจกรรมให้แสดง"
              description="เมื่อมีแหล่งข้อมูลกิจกรรมจริง ส่วนนี้จะแสดงรายการล่าสุด"
            />
          </section>

          <section className="vq-feed-panel" aria-labelledby="vq-feed-popular-title">
            <div className="vq-feed-panel-heading">
              <div>
                <p className="vq-feed-eyebrow">CREATOR SPOTLIGHT</p>
                <h2 id="vq-feed-popular-title">ครีเอเตอร์ยอดนิยม</h2>
              </div>
            </div>
            <EmptyState
              title="ยังไม่มีอันดับครีเอเตอร์"
              description="ระบบยังไม่มีข้อมูลจัดอันดับที่ยืนยันได้"
            />
          </section>
        </aside>
      </main>
    </div>
  );
}
