import { getAuthorizationPrincipal } from "@/lib/authorization";
import { hasPermission, type Permission } from "@/lib/permissions";

export async function getBillingDocumentAdminPrincipal(
  requestHeaders: Headers,
  permission: Permission,
) {
  const principal = await getAuthorizationPrincipal(requestHeaders);
  if (
    !principal ||
    (principal.role !== "OWNER" && principal.role !== "ADMIN") ||
    !hasPermission(principal.role, permission)
  ) {
    return null;
  }

  return principal;
}
