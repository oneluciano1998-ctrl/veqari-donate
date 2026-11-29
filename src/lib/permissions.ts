
export const PLATFORM_ROLES = ["OWNER", "ADMIN", "CREATOR"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const ACCOUNT_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const PERMISSIONS = [
  "overview.read",
  "users.list",
  "users.read",
  "users.create",
  "users.update",
  "users.suspend",
  "users.unsuspend",
  "users.role.assign",
  "users.owner.assign",
  "users.owner.remove",
  "donation-page.read",
  "donation-page.update",
  "plans.read",
  "plans.create",
  "plans.update",
  "plans.archive",
  "plans.delete",
  "orders.read",
  "orders.review",
  "orders.create",
  "orders.update",
  "orders.cancel",
  "orders.approve",
  "orders.refund",
  "payments.read",
  "payments.review",
  "payments.create",
  "payments.update",
  "payments.verify",
  "payments.approve",
  "payments.reject",
  "payments.refund",
  "billing.read",
  "billing.review",
  "billing.create",
  "billing.update",
  "billing.approve",
  "billing.issue",
  "billing.reject",
  "documents.read",
  "documents.manage",
  "documents.export",
  "company.billing.read",
  "company.billing.update",
  "quota.read",
  "downloads.read",
  "downloads.create",
  "downloads.update",
  "downloads.archive",
  "downloads.delete",
  "reviews.read",
  "reviews.create",
  "reviews.update",
  "reviews.approve",
  "reviews.archive",
  "reviews.delete",
  "support.read",
  "support.create",
  "support.update",
  "support.assign",
  "support.close",
  "support.approve",
  "audit.read",
  "audit.export",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const CREATOR_PERMISSIONS: readonly Permission[] = [
  "users.read",
  "users.update",
  "donation-page.read",
  "donation-page.update",
  "plans.read",
  "orders.read",
  "payments.read",
  "billing.read",
  "quota.read",
  "downloads.read",
  "reviews.read",
  "reviews.create",
  "reviews.update",
  "support.read",
  "support.create",
  "support.update",
];

const VALID_ROLES: ReadonlySet<string> = new Set(PLATFORM_ROLES);
const VALID_STATUSES: ReadonlySet<string> = new Set(ACCOUNT_STATUSES);
const VALID_PERMISSIONS: ReadonlySet<string> = new Set(PERMISSIONS);

export const BLOCKED_PERMISSIONS: readonly Permission[] = [
  "users.role.assign",
  "users.owner.assign",
  "users.owner.remove",
  "plans.create",
  "plans.update",
  "plans.archive",
  "plans.delete",
  "orders.create",
  "orders.update",
  "orders.cancel",
  "orders.approve",
  "orders.refund",
  "payments.create",
  "payments.update",
  "payments.verify",
  "payments.approve",
  "payments.reject",
  "payments.refund",
  "billing.create",
  "billing.update",
  "billing.approve",
  "billing.issue",
  "billing.reject",
];

const BLOCKED_PERMISSION_SET: ReadonlySet<Permission> = new Set(
  BLOCKED_PERMISSIONS,
);

const OWNER_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  (permission) => !BLOCKED_PERMISSION_SET.has(permission),
);

const ADMIN_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  (permission) =>
    permission !== "audit.export" &&
    permission !== "company.billing.update" &&
    !BLOCKED_PERMISSION_SET.has(permission),
);

const ROLE_PERMISSIONS: Record<PlatformRole, readonly Permission[]> = {
  OWNER: OWNER_PERMISSIONS,
  ADMIN: ADMIN_PERMISSIONS,
  CREATOR: CREATOR_PERMISSIONS,
};

export function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === "string" && VALID_ROLES.has(value);
}

export function isAccountStatus(value: unknown): value is AccountStatus {
  return typeof value === "string" && VALID_STATUSES.has(value);
}

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && VALID_PERMISSIONS.has(value);
}

export function isAccountActive(status: unknown): boolean {
  return isAccountStatus(status) && status === "ACTIVE";
}

export function hasPermission(
  role: unknown,
  permission: unknown,
): permission is Permission {
  if (!isPlatformRole(role) || !isPermission(permission)) {
    return false;
  }
  if (BLOCKED_PERMISSION_SET.has(permission)) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export type AuthorizationPrincipal = {
  userId: string;
  role: PlatformRole;
};

export function canAccessResource(
  actor: AuthorizationPrincipal,
  resourceOwnerId: unknown,
  targetRole: unknown,
  permission: unknown,
): boolean {
  if (
    typeof resourceOwnerId !== "string" ||
    !isPlatformRole(actor.role) ||
    !isPlatformRole(targetRole) ||
    !hasPermission(actor.role, permission)
  ) {
    return false;
  }
  if (resourceOwnerId === actor.userId) return targetRole === actor.role;
  if (actor.role === "CREATOR" || targetRole === "OWNER") return false;
  if (actor.role === "ADMIN" && targetRole !== "CREATOR") return false;
  return true;
}

export type SuspensionAction = "suspend" | "unsuspend";

export function canManageTargetRole(
  actorRole: unknown,
  targetRole: unknown,
  action: unknown,
): boolean {
  if (
    !isPlatformRole(actorRole) ||
    !isPlatformRole(targetRole) ||
    (action !== "suspend" && action !== "unsuspend") ||
    targetRole === "OWNER"
  ) {
    return false;
  }
  if (actorRole === "OWNER") {
    return targetRole === "ADMIN" || targetRole === "CREATOR";
  }
  return actorRole === "ADMIN" && targetRole === "CREATOR";
}

export type UserPrivacyRecord = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  username: string | null;
  displayUsername: string | null;
  role: PlatformRole;
  accountStatus: AccountStatus;
  createdAt: Date;
};

export type UserManagementDto = Omit<
  UserPrivacyRecord,
  "email" | "emailVerified"
> & {
  email: string | null;
  emailVerified: boolean | null;
};

export function toUserManagementDto(
  viewer: { userId: string; role: unknown },
  target: UserPrivacyRecord,
): UserManagementDto | null {
  if (
    !isPlatformRole(viewer.role) ||
    !isPlatformRole(target.role) ||
    !isAccountStatus(target.accountStatus)
  ) {
    return null;
  }
  const isSelf = viewer.userId === target.id;
  if (!isSelf) {
    if (target.role === "OWNER" || viewer.role === "CREATOR") return null;
    if (viewer.role === "ADMIN" && target.role !== "CREATOR") return null;
  }
  const mayViewEmail = isSelf;
  return {
    id: target.id,
    name: target.name,
    email: mayViewEmail ? target.email : null,
    emailVerified: mayViewEmail ? target.emailVerified : null,
    image: target.image,
    username: target.username,
    displayUsername: target.displayUsername,
    role: target.role,
    accountStatus: target.accountStatus,
    createdAt: target.createdAt,
  };
}
