export type CreatorDirectoryEntry = {
  id: string;
  name: string;
  username: string | null;
  displayUsername: string | null;
  image: string | null;
  donationPage: {
    displayName: string;
    slug: string;
  } | null;
};

export type CreatorDirectoryPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type CreatorDirectoryResponse = {
  success: true;
  data: CreatorDirectoryEntry[];
  pagination: CreatorDirectoryPagination;
};

const PUBLIC_CREATOR_USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
const DONATION_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/i;
const RESERVED_DONATION_SLUGS = new Set([
  "api",
  "admin",
  "dashboard",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify-email",
  "pricing",
  "about",
  "contact",
  "terms",
  "privacy",
]);

export function getCreatorProfilePath(
  username: string | null,
): string | null {
  if (!username || !PUBLIC_CREATOR_USERNAME_PATTERN.test(username)) {
    return null;
  }

  return `/creators/${encodeURIComponent(username)}`;
}

export function getLoginPathForCreator(returnTo: string): string {
  const username = returnTo.match(/^\/creators\/([a-zA-Z0-9_]{3,24})$/)?.[1];
  const safeReturnTo = getCreatorProfilePath(username ?? null) ?? "/";

  return `/login?returnTo=${encodeURIComponent(safeReturnTo)}`;
}

export function getPostLoginPath(search: string): string {
  const params = new URLSearchParams(search);
  const returnTo = params.get("returnTo");

  if (!returnTo) return "/";

  return getCreatorProfilePath(
    returnTo.match(/^\/creators\/([a-zA-Z0-9_]{3,24})$/)?.[1] ?? null,
  ) ?? "/";
}

export function getDonationPagePath(slug: string | null): string | null {
  if (
    !slug ||
    !DONATION_SLUG_PATTERN.test(slug) ||
    RESERVED_DONATION_SLUGS.has(slug.toLowerCase())
  ) {
    return null;
  }

  return `/${encodeURIComponent(slug.toLowerCase())}`;
}
