import { Prisma } from "@/generated/prisma/client";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export const PUBLIC_CREATOR_FILTER = {
  role: "CREATOR",
  accountStatus: "ACTIVE",
  emailVerified: true,
} satisfies Prisma.UserWhereInput;

export const CREATOR_PUBLIC_SELECT = {
  id: true,
  name: true,
  username: true,
  displayUsername: true,
  image: true,
  donationPageSetting: {
    select: {
      displayName: true,
      slug: true,
    },
  },
} satisfies Prisma.UserSelect;

export const FOLLOWER_PUBLIC_SELECT = {
  id: true,
  name: true,
  username: true,
  displayUsername: true,
  image: true,
} satisfies Prisma.UserSelect;

export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const MAX_PAGE = 10_000;

export type FollowPagination = {
  page: number;
  pageSize: number;
  skip: number;
};

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export function parseFollowPagination(
  params: URLSearchParams,
): FollowPagination | null {
  for (const key of params.keys()) {
    if (key !== "page" && key !== "pageSize") return null;
    if (params.getAll(key).length !== 1) return null;
  }

  const page = parsePositiveInteger(params.get("page"), 1);
  const pageSize = parsePositiveInteger(
    params.get("pageSize"),
    DEFAULT_PAGE_SIZE,
  );

  if (
    page === null ||
    page > MAX_PAGE ||
    pageSize === null ||
    pageSize > MAX_PAGE_SIZE
  ) {
    return null;
  }

  return { page, pageSize, skip: (page - 1) * pageSize };
}

export function makePagination(
  page: number,
  pageSize: number,
  total: number,
) {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  };
}

function parsePositiveInteger(value: string | null, fallback: number) {
  if (value === null) return fallback;
  if (!/^[1-9]\d*$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
