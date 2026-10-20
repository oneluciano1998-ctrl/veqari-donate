
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export type AdminRole = "owner" | "tester";

type AdminAccessGranted = {
  authorized: true;
  role: AdminRole;
  userId: string;
  email: string;
};

type AdminAccessDenied = {
  authorized: false;
  reason: "unauthenticated" | "unverified_email" | "forbidden";
};

export type AdminAccess =
  | AdminAccessGranted
  | AdminAccessDenied;

function parseEmailAllowlist(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function getAdminAccess(): Promise<AdminAccess> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return {
      authorized: false,
      reason: "unauthenticated",
    };
  }

  const email = session.user.email.trim().toLowerCase();

  if (!session.user.emailVerified || !email) {
    return {
      authorized: false,
      reason: "unverified_email",
    };
  }

  const ownerEmails = parseEmailAllowlist(
    process.env.VEQARI_ADMIN_OWNER_EMAILS
  );

  const testerEmails = parseEmailAllowlist(
    process.env.VEQARI_ADMIN_TESTER_EMAILS
  );

  if (ownerEmails.has(email)) {
    return {
      authorized: true,
      role: "owner",
      userId: session.user.id,
      email,
    };
  }

  if (testerEmails.has(email)) {
    return {
      authorized: true,
      role: "tester",
      userId: session.user.id,
      email,
    };
  }

  return {
    authorized: false,
    reason: "forbidden",
  };
}
