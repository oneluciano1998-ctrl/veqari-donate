"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type {
  CreatorDirectoryEntry,
  CreatorDirectoryPagination,
  CreatorDirectoryResponse,
} from "@/lib/creator-discovery";
import { getCreatorProfilePath } from "@/lib/creator-discovery";
import "./creator-directory.css";

const PAGE_SIZE = 12;

type DirectoryStatus = "loading" | "success" | "empty" | "error";

type DirectoryState = {
  query: string;
  creators: CreatorDirectoryEntry[];
  pagination: CreatorDirectoryPagination | null;
  status: DirectoryStatus;
  error: string | null;
  loadMoreError: string | null;
  loadingMore: boolean;
  retry: () => void;
  submit: () => void;
  loadMore: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCreatorDirectoryResponse(
  value: unknown,
): value is CreatorDirectoryResponse {
  if (!isRecord(value) || value.success !== true || !Array.isArray(value.data)) {
    return false;
  }

  if (!isRecord(value.pagination)) return false;

  return (
    Number.isInteger(value.pagination.page) &&
    Number.isInteger(value.pagination.pageSize) &&
    Number.isInteger(value.pagination.total) &&
    Number.isInteger(value.pagination.totalPages) &&
    value.data.every(
      (creator) =>
        isRecord(creator) &&
        typeof creator.id === "string" &&
        typeof creator.name === "string" &&
        (typeof creator.username === "string" || creator.username === null) &&
        (typeof creator.displayUsername === "string" ||
          creator.displayUsername === null) &&
        (typeof creator.image === "string" || creator.image === null) &&
        (creator.donationPage === null ||
          (isRecord(creator.donationPage) &&
            typeof creator.donationPage.displayName === "string" &&
            typeof creator.donationPage.slug === "string")),
    )
  );
}

async function requestCreators(
  query: string,
  page: number,
  signal: AbortSignal,
): Promise<CreatorDirectoryResponse> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
  if (query) params.set("q", query);

  const response = await fetch(`/api/creators?${params}`, {
    method: "GET",
    cache: "no-store",
    signal,
  });

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error("ไม่สามารถอ่านข้อมูลครีเอเตอร์ได้");
  }

  if (!response.ok || !isCreatorDirectoryResponse(result)) {
    const message =
      isRecord(result) && typeof result.error === "string"
        ? result.error
        : "ไม่สามารถโหลดรายชื่อครีเอเตอร์ได้";
    throw new Error(message);
  }

  return result;
}

export function useCreatorDirectory(query: string): DirectoryState {
  const normalizedQuery = query.trim();
  const [creators, setCreators] = useState<CreatorDirectoryEntry[]>([]);
  const [pagination, setPagination] =
    useState<CreatorDirectoryPagination | null>(null);
  const [status, setStatus] = useState<DirectoryStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const [submittedQuery, setSubmittedQuery] = useState("");
  const requestSequence = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    const requestId = ++requestSequence.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    let debounce: ReturnType<typeof setTimeout> | null = null;

    const load = async () => {
      setCreators([]);
      setPagination(null);
      setError(null);
      setLoadMoreError(null);
      setLoadingMore(false);
      loadingMoreRef.current = false;
      setStatus("loading");

      try {
        const result = await requestCreators(
          normalizedQuery,
          1,
          controller.signal,
        );
        if (requestId !== requestSequence.current) return;

        setCreators(result.data);
        setPagination(result.pagination);
        setStatus(result.data.length === 0 ? "empty" : "success");
      } catch (requestError) {
        if (
          controller.signal.aborted ||
          requestId !== requestSequence.current
        ) {
          return;
        }

        setError(
          requestError instanceof TypeError
            ? "เชื่อมต่อบริการค้นหาไม่ได้ กรุณาลองอีกครั้ง"
            : requestError instanceof Error
              ? requestError.message
              : "ไม่สามารถโหลดรายชื่อครีเอเตอร์ได้",
        );
        setStatus("error");
      }
    };

    debounce = setTimeout(
      () => void load(),
      normalizedQuery && normalizedQuery !== submittedQuery ? 300 : 0,
    );

    return () => {
      if (debounce) clearTimeout(debounce);
      controller.abort();
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [normalizedQuery, retryVersion, submittedQuery]);

  async function loadMore() {
    if (
      !pagination ||
      pagination.page >= pagination.totalPages ||
      loadingMoreRef.current
    ) {
      return;
    }

    const requestId = requestSequence.current;
    const controller = new AbortController();
    activeRequest.current?.abort();
    activeRequest.current = controller;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const result = await requestCreators(
        normalizedQuery,
        pagination.page + 1,
        controller.signal,
      );
      if (requestId !== requestSequence.current) return;

      setCreators((current) => {
        const existingIds = new Set(current.map((creator) => creator.id));
        return [
          ...current,
          ...result.data.filter((creator) => !existingIds.has(creator.id)),
        ];
      });
      setPagination(result.pagination);
    } catch (requestError) {
      if (
        controller.signal.aborted ||
        requestId !== requestSequence.current
      ) {
        return;
      }

      setLoadMoreError(
        requestError instanceof TypeError
          ? "เชื่อมต่อบริการค้นหาไม่ได้ กรุณาลองอีกครั้ง"
          : requestError instanceof Error
            ? requestError.message
            : "โหลดรายการเพิ่มเติมไม่สำเร็จ",
      );
    } finally {
      if (requestId === requestSequence.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }

  return {
    query: normalizedQuery,
    creators,
    pagination,
    status,
    error,
    loadMoreError,
    loadingMore,
    retry: () => {
      setSubmittedQuery(normalizedQuery);
      setRetryVersion((version) => version + 1);
    },
    submit: () => setSubmittedQuery(normalizedQuery),
    loadMore,
  };
}

function CreatorAvatar({ creator }: { creator: CreatorDirectoryEntry }) {
  const [imageFailed, setImageFailed] = useState(false);
  const fallback =
    creator.displayUsername?.trim().charAt(0) ||
    creator.username?.trim().charAt(0) ||
    creator.name.trim().charAt(0) ||
    "V";
  const imageIsSafe =
    creator.image !== null &&
    ((creator.image.startsWith("/") && !creator.image.startsWith("//")) ||
      /^https?:\/\//i.test(creator.image));

  return (
    <span className="vq-creator-avatar" aria-hidden="true">
      {imageIsSafe && creator.image && !imageFailed ? (
        <Image
          src={creator.image}
          alt=""
          width={48}
          height={48}
          unoptimized
          onError={() => setImageFailed(true)}
        />
      ) : (
        fallback.toUpperCase()
      )}
    </span>
  );
}

function CreatorCard({
  creator,
  compact,
  onSelect,
}: {
  creator: CreatorDirectoryEntry;
  compact?: boolean;
  onSelect?: () => void;
}) {
  const profilePath = getCreatorProfilePath(creator.username);
  const content = (
    <>
      <CreatorAvatar creator={creator} />
      <span className="vq-creator-card-copy">
        <strong>{creator.displayUsername || creator.name}</strong>
        {creator.username ? <small>@{creator.username}</small> : null}
        {creator.donationPage ? (
          <span className="vq-creator-page-name">
            {creator.donationPage.displayName}
          </span>
        ) : (
          <span className="vq-creator-page-unavailable">
            หน้าสนับสนุนยังไม่พร้อม
          </span>
        )}
      </span>
      {profilePath ? (
        <span className="vq-creator-card-action">
          {compact ? "โปรไฟล์" : "ดูโปรไฟล์"}
        </span>
      ) : null}
    </>
  );

  return profilePath ? (
    <Link
      className={`vq-creator-card${compact ? " is-compact" : ""}`}
      href={profilePath}
      onClick={onSelect}
    >
      {content}
    </Link>
  ) : (
    <article className={`vq-creator-card${compact ? " is-compact" : ""}`}>
      {content}
    </article>
  );
}

function DirectoryMessage({
  status,
  error,
  query,
  onRetry,
  compact = false,
}: {
  status: DirectoryStatus;
  error: string | null;
  query: string;
  onRetry: () => void;
  compact?: boolean;
}) {
  if (status === "loading") {
    return (
      <div
        className={`vq-creator-message${compact ? " is-compact" : ""}`}
        role="status"
        aria-live="polite"
      >
        <span className="vq-creator-spinner" aria-hidden="true" />
        <span>กำลังค้นหาครีเอเตอร์...</span>
      </div>
    );
  }

  if (status === "empty") {
    return (
      <div
        className={`vq-creator-message${compact ? " is-compact" : ""}`}
        role="status"
      >
        <strong>
          {query ? "ไม่พบครีเอเตอร์ที่ตรงกับคำค้นหา" : "ยังไม่มีครีเอเตอร์ให้แสดง"}
        </strong>
        <span>
          {query
            ? "ลองตรวจสอบคำค้นหาหรือใช้ Username, ชื่อ Creator หรือ Slug"
            : "รายการนี้จะแสดงบัญชี Creator ที่เปิดเผยต่อสาธารณะได้"}
        </span>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div
        className={`vq-creator-message is-error${compact ? " is-compact" : ""}`}
        role="alert"
      >
        <strong>โหลดรายชื่อครีเอเตอร์ไม่สำเร็จ</strong>
        <span>{error || "กรุณาลองใหม่อีกครั้ง"}</span>
        <button type="button" onClick={onRetry}>
          ลองอีกครั้ง
        </button>
      </div>
    );
  }

  return null;
}

export function CreatorDirectory({
  state,
  query,
  variant,
}: {
  state: DirectoryState;
  query: string;
  variant: "feed" | "guest";
}) {
  const status = state.query === query ? state.status : "loading";
  const hasMore =
    status === "success" &&
    state.pagination !== null &&
    state.pagination.page < state.pagination.totalPages;

  return (
    <div className={`vq-creator-directory is-${variant}`}>
      {status === "success" ? (
        <>
          <ul className="vq-creator-grid" aria-label="รายชื่อครีเอเตอร์">
            {state.creators.map((creator) => (
              <li key={creator.id}>
                <CreatorCard creator={creator} />
              </li>
            ))}
          </ul>
          {state.loadMoreError ? (
            <p className="vq-creator-load-more-error" role="alert">
              {state.loadMoreError}
            </p>
          ) : null}
          {hasMore ? (
            <button
              className="vq-creator-load-more"
              type="button"
              disabled={state.loadingMore}
              onClick={state.loadMore}
            >
              {state.loadingMore ? "กำลังโหลด..." : "โหลดเพิ่มเติม"}
            </button>
          ) : null}
        </>
      ) : (
        <DirectoryMessage
          status={status}
          error={state.error}
          query={query}
          onRetry={state.retry}
        />
      )}
    </div>
  );
}

export function CreatorSearchSuggestions({
  state,
  query,
  onSelect,
}: {
  state: DirectoryState;
  query: string;
  onSelect: () => void;
}) {
  const status = state.query === query ? state.status : "loading";
  const suggestions = status === "success" ? state.creators.slice(0, 5) : [];

  return (
    <div className="vq-creator-search-results" id="creator-feed-search-results">
      {status === "success" && suggestions.length > 0 ? (
        <ul aria-label="ผลการค้นหาครีเอเตอร์">
          {suggestions.map((creator) => (
            <li key={creator.id}>
              <CreatorCard
                creator={creator}
                compact
                onSelect={onSelect}
              />
            </li>
          ))}
        </ul>
      ) : (
        <DirectoryMessage
          status={status}
          error={state.error}
          query={query}
          onRetry={state.retry}
          compact
        />
      )}
    </div>
  );
}
