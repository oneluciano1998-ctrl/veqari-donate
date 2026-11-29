"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  getDonationPagePath,
  getCreatorProfilePath,
  getLoginPathForCreator,
} from "@/lib/creator-discovery";

type FollowStatusResponse = {
  success: true;
  data: {
    followersCount: number;
    followingCount: number;
    isFollowing?: boolean;
  };
};

type FollowersResponse = {
  success: true;
  data: Array<{
    id: string;
    name: string;
    username: string | null;
    displayUsername: string | null;
    image: string | null;
  }>;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

type CreatorProfileInteractionsProps = {
  username: string;
  authenticated: boolean;
  isOwner: boolean;
  initialFollowersCount: number;
  initialFollowingCount: number;
  donationPageSlug: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFollowStatusResponse(
  value: unknown,
): value is FollowStatusResponse {
  return (
    isRecord(value) &&
    value.success === true &&
    isRecord(value.data) &&
    Number.isInteger(value.data.followersCount) &&
    Number.isInteger(value.data.followingCount) &&
    (value.data.isFollowing === undefined ||
      typeof value.data.isFollowing === "boolean")
  );
}

function isFollowersResponse(value: unknown): value is FollowersResponse {
  return (
    isRecord(value) &&
    value.success === true &&
    Array.isArray(value.data) &&
    isRecord(value.pagination) &&
    Number.isInteger(value.pagination.page) &&
    Number.isInteger(value.pagination.pageSize) &&
    Number.isInteger(value.pagination.total) &&
    Number.isInteger(value.pagination.totalPages) &&
    value.data.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        (typeof item.username === "string" || item.username === null) &&
        (typeof item.displayUsername === "string" ||
          item.displayUsername === null) &&
        (typeof item.image === "string" || item.image === null),
    )
  );
}

function safeErrorMessage(
  result: unknown,
  fallback: string,
): string {
  if (!isRecord(result) || typeof result.error !== "string") return fallback;
  const message = result.error;

  if (message.includes("ไม่พบครีเอเตอร์")) return "ไม่พบครีเอเตอร์";
  if (message.includes("กรุณาเข้าสู่ระบบ")) {
    return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง";
  }
  if (message.includes("ไม่สามารถติดตาม")) {
    return "ไม่สามารถติดตามครีเอเตอร์ได้ กรุณาลองอีกครั้ง";
  }
  if (message.includes("ไม่สามารถยกเลิก")) {
    return "ไม่สามารถยกเลิกการติดตามได้ กรุณาลองอีกครั้ง";
  }
  return fallback;
}

export default function CreatorProfileInteractions({
  username,
  authenticated,
  isOwner,
  initialFollowersCount,
  initialFollowingCount,
  donationPageSlug,
}: CreatorProfileInteractionsProps) {
  const [followersCount, setFollowersCount] = useState(initialFollowersCount);
  const [followingCount] = useState(initialFollowingCount);
  const [isFollowing, setIsFollowing] = useState<boolean | null>(
    authenticated && !isOwner ? null : false,
  );
  const [isLoadingStatus, setIsLoadingStatus] = useState(
    authenticated && !isOwner,
  );
  const [statusError, setStatusError] = useState(false);
  const [statusRetry, setStatusRetry] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [followersOpen, setFollowersOpen] = useState(false);
  const [followers, setFollowers] = useState<FollowersResponse["data"]>([]);
  const [followersPage, setFollowersPage] = useState(0);
  const [followersTotalPages, setFollowersTotalPages] = useState(0);
  const [followersLoading, setFollowersLoading] = useState(false);
  const [followersError, setFollowersError] = useState<string | null>(null);
  const [followersSessionExpired, setFollowersSessionExpired] =
    useState(false);

  const profilePath = getCreatorProfilePath(username);
  const donationPagePath = getDonationPagePath(donationPageSlug);
  const followEndpoint = `/api/creators/${encodeURIComponent(username)}/follow`;
  const loginPath = profilePath
    ? getLoginPathForCreator(profilePath)
    : "/login";

  useEffect(() => {
    if (!authenticated || isOwner) return;

    const controller = new AbortController();

    async function loadStatus() {
      setIsLoadingStatus(true);
      setStatusError(false);
      setFollowError(null);
      try {
        const response = await fetch(followEndpoint, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json();

        if (response.status === 401) {
          setSessionExpired(true);
          setFollowError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
          return;
        }

        if (!response.ok || !isFollowStatusResponse(result)) {
          setStatusError(true);
          setFollowError("โหลดสถานะการติดตามไม่สำเร็จ กรุณาลองอีกครั้ง");
          return;
        }

        setFollowersCount(result.data.followersCount);
        setIsFollowing(result.data.isFollowing ?? false);
      } catch {
        if (!controller.signal.aborted) {
          setStatusError(true);
          setFollowError("เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingStatus(false);
      }
    }

    void loadStatus();

    return () => controller.abort();
  }, [authenticated, followEndpoint, isOwner, statusRetry]);

  useEffect(() => {
    if (!followersOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setFollowersOpen(false);
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [followersOpen]);

  async function toggleFollow() {
    if (!authenticated || isOwner || isSubmitting || isFollowing === null) {
      return;
    }

    setIsSubmitting(true);
    setFollowError(null);
    const wasFollowing = isFollowing;

    try {
      const response = await fetch(followEndpoint, {
        method: wasFollowing ? "DELETE" : "POST",
        cache: "no-store",
      });
      const result: unknown = await response.json();

      if (response.status === 401) {
        setSessionExpired(true);
        setFollowError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
        return;
      }

      if (!response.ok || !isRecord(result) || result.success !== true) {
        setFollowError(
          safeErrorMessage(result, "ไม่สามารถเปลี่ยนสถานะติดตามได้ กรุณาลองอีกครั้ง"),
        );
        return;
      }

      const data = isRecord(result.data) ? result.data : null;
      const following = !wasFollowing;
      setIsFollowing(following);

      if (data?.created === true || data?.removed === true) {
        setFollowersCount((count) =>
          Math.max(0, count + (following ? 1 : -1)),
        );
      }

      try {
        const statusResponse = await fetch(followEndpoint, {
          cache: "no-store",
        });
        const statusResult: unknown = await statusResponse.json();
        if (statusResponse.status === 401) {
          setSessionExpired(true);
          setFollowError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
        }
        if (statusResponse.ok && isFollowStatusResponse(statusResult)) {
          setFollowersCount(statusResult.data.followersCount);
          setIsFollowing(statusResult.data.isFollowing ?? following);
        }
      } catch {
        setFollowError(
          "บันทึกสถานะแล้ว แต่รีเฟรชข้อมูลไม่สำเร็จ กรุณาโหลดหน้าใหม่",
        );
      }
    } catch {
      setFollowError("เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function loadFollowers(page: number) {
    if (!profilePath || followersLoading) return;

    setFollowersLoading(true);
    setFollowersError(null);

    try {
      const response = await fetch(
        `/api/creators/${encodeURIComponent(username)}/followers?page=${page}&pageSize=20`,
        { cache: "no-store" },
      );
      const result: unknown = await response.json();

      if (response.status === 401) {
        setFollowersSessionExpired(true);
        setFollowersError("กรุณาเข้าสู่ระบบเพื่อดูรายชื่อผู้ติดตาม");
        return;
      }

      if (!response.ok || !isFollowersResponse(result)) {
        setFollowersError("โหลดรายชื่อผู้ติดตามไม่สำเร็จ กรุณาลองอีกครั้ง");
        return;
      }

      setFollowers((current) =>
        page === 1 ? result.data : [...current, ...result.data],
      );
      setFollowersPage(result.pagination.page);
      setFollowersTotalPages(result.pagination.totalPages);
    } catch {
      setFollowersError("เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      setFollowersLoading(false);
    }
  }

  function openFollowers() {
    setFollowersOpen(true);
    setFollowers([]);
    setFollowersPage(0);
    setFollowersTotalPages(0);
    setFollowersError(null);
    setFollowersSessionExpired(false);

    if (authenticated) void loadFollowers(1);
  }

  return (
    <>
      <div className="vq-public-creator-stats">
        <button
          className="vq-public-creator-stat"
          type="button"
          onClick={openFollowers}
          aria-label={`ดูรายชื่อผู้ติดตาม ${followersCount} คน`}
        >
          <strong>{followersCount.toLocaleString("th-TH")}</strong>
          <span>ผู้ติดตาม</span>
        </button>
        <div className="vq-public-creator-stat">
          <strong>{followingCount.toLocaleString("th-TH")}</strong>
          <span>กำลังติดตาม</span>
        </div>
      </div>

      <div className="vq-public-creator-buttons">
        {!isOwner ? (
          authenticated ? (
            <button
              className={`vq-public-creator-follow${isFollowing ? " is-following" : ""}`}
              type="button"
              onClick={toggleFollow}
              disabled={isLoadingStatus || isSubmitting || isFollowing === null}
            >
              {isLoadingStatus
                ? "กำลังตรวจสอบ..."
                : isSubmitting
                  ? "กำลังบันทึก..."
                  : isFollowing
                      ? "เลิกติดตาม"
                    : "ติดตาม"}
            </button>
          ) : (
            <Link className="vq-public-creator-follow" href={loginPath}>
              ติดตาม
            </Link>
          )
        ) : null}
        {donationPagePath ? (
          <Link
            className="vq-public-creator-donate"
            href={donationPagePath}
          >
            ไปยังหน้าโดเนท
          </Link>
        ) : null}
      </div>

      {followError ? (
        <div className="vq-public-creator-feedback" role="alert">
          <span>{followError}</span>
          {sessionExpired ? (
            <Link href={loginPath}>เข้าสู่ระบบ</Link>
          ) : statusError ? (
            <button
              className="vq-public-creator-retry"
              type="button"
              onClick={() => setStatusRetry((retry) => retry + 1)}
            >
              ลองอีกครั้ง
            </button>
          ) : null}
        </div>
      ) : null}

      {followersOpen ? (
        <div
          className="vq-followers-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFollowersOpen(false);
          }}
        >
          <section
            className="vq-followers-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="vq-followers-title"
          >
            <header>
              <div>
                <p className="vq-public-creator-eyebrow">COMMUNITY</p>
                <h2 id="vq-followers-title">ผู้ติดตาม</h2>
              </div>
              <button
                className="vq-followers-close"
                type="button"
                onClick={() => setFollowersOpen(false)}
                aria-label="ปิดรายชื่อผู้ติดตาม"
              >
                ปิด
              </button>
            </header>

            {!authenticated ? (
              <div className="vq-followers-empty">
                <p>เข้าสู่ระบบเพื่อดูรายชื่อผู้ติดตาม</p>
                <Link href={loginPath}>เข้าสู่ระบบ</Link>
              </div>
            ) : followersError ? (
              <div className="vq-followers-empty" role="alert">
                <p>{followersError}</p>
                {followersSessionExpired ? (
                  <Link href={loginPath}>เข้าสู่ระบบ</Link>
                ) : (
                  <button type="button" onClick={() => void loadFollowers(1)}>
                    ลองอีกครั้ง
                  </button>
                )}
              </div>
            ) : followersLoading && followers.length === 0 ? (
              <p className="vq-followers-empty" role="status">
                กำลังโหลดรายชื่อผู้ติดตาม...
              </p>
            ) : followers.length === 0 ? (
              <p className="vq-followers-empty">
                ยังไม่มีผู้ติดตามที่แสดงได้
              </p>
            ) : (
              <ul className="vq-followers-list">
                {followers.map((follower) => {
                  const name =
                    follower.displayUsername?.trim() || follower.name;

                  return (
                    <li key={follower.id}>
                      <span className="vq-followers-avatar" aria-hidden="true">
                        {follower.image ? (
                          <Image
                            src={follower.image}
                            alt=""
                            width={42}
                            height={42}
                            unoptimized
                          />
                        ) : (
                          name.trim().charAt(0).toUpperCase() || "V"
                        )}
                      </span>
                      <span className="vq-followers-identity">
                        <strong>{name}</strong>
                        {follower.username ? (
                          <small>@{follower.username}</small>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {authenticated && followersPage < followersTotalPages ? (
              <button
                className="vq-followers-more"
                type="button"
                disabled={followersLoading}
                onClick={() => void loadFollowers(followersPage + 1)}
              >
                {followersLoading ? "กำลังโหลด..." : "โหลดเพิ่มเติม"}
              </button>
            ) : null}
          </section>
        </div>
      ) : null}
    </>
  );
}
