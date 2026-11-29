import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  isAccountActive,
  isPlatformRole,
  type AuthorizationPrincipal,
} from "@/lib/permissions";

export async function getAuthorizationPrincipal(
  requestHeaders: Headers,
): Promise<AuthorizationPrincipal | null> {
  const session = await auth.api.getSession({
    headers: requestHeaders,
    query: { disableCookieCache: true },
  });

  const userId = session?.user?.id;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      accountStatus: true,
    },
  });

  if (
    !user ||
    !isPlatformRole(user.role) ||
    !isAccountActive(user.accountStatus)
  ) {
    return null;
  }

  return {
    userId: user.id,
    role: user.role,
  };
}
