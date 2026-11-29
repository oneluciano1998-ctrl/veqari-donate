
import { isIP } from "node:net";
import { betterAuth } from "better-auth";
import { deleteSessionCookie } from "better-auth/cookies";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { captcha, username } from "better-auth/plugins";
import { prisma } from "@/lib/prisma";
import {
  releaseLoginAttempt,
  recordLoginFailure,
  recordLoginSuccess,
  reserveLoginAttempt,
  type LoginSecurityMetadata,
} from "@/lib/login-security";
import {
  sendLoginSecurityEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
} from "@/lib/email";

type LoginPath = "/sign-in/email" | "/sign-in/username";

type LoginReservationContext = {
  loginSecurityReservation?: {
    userId: string;
    email: string;
    token: string;
    metadata: LoginSecurityMetadata;
  };
};

function getRequestMetadata(ctx: {
  headers?: Headers;
  request?: Request;
}): LoginSecurityMetadata {
  const headers = ctx.request?.headers ?? ctx.headers;
  const userAgent = headers?.get("user-agent")?.trim().slice(0, 512) || null;

  // Only trust an IP header explicitly configured by the operator. The reverse
  // proxy must strip any client-supplied copy and set this header itself.
  const trustedIpHeader = process.env.LOGIN_SECURITY_TRUSTED_IP_HEADER
    ?.trim()
    .toLowerCase();
  const rawIp = trustedIpHeader
    ? headers?.get(trustedIpHeader)?.trim()
    : null;
  const ipAddress = rawIp && isIP(rawIp) ? rawIp : null;

  return { ipAddress, userAgent };
}

function getApiErrorCode(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;

  const body = "body" in value ? value.body : undefined;
  if (body && typeof body === "object" && "code" in body) {
    const code = body.code;
    if (typeof code === "string") return code;
  }

  if ("code" in value && typeof value.code === "string") {
    return value.code;
  }

  return null;
}

function getCredentialError(path: LoginPath) {
  return path === "/sign-in/email"
    ? {
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Invalid email or password",
      }
    : {
        code: "INVALID_USERNAME_OR_PASSWORD",
        message: "Invalid username or password",
      };
}

async function findCredentialUser(
  path: LoginPath,
  identifier: string
): Promise<{ id: string; email: string } | null> {
  // Match Better Auth's own normalization: email is lowercased, and the
  // username plugin lowercases by default. Do not trim because the endpoint
  // itself does not trim either identifier before lookup.
  const normalizedIdentifier = identifier.toLowerCase();

  if (!normalizedIdentifier) return null;

  const user =
    path === "/sign-in/email"
      ? await prisma.user.findUnique({
          where: { email: normalizedIdentifier },
          select: {
            id: true,
            email: true,
            accounts: {
              where: { providerId: "credential" },
              select: { accountId: true, password: true },
            },
          },
        })
      : await prisma.user.findUnique({
          where: { username: normalizedIdentifier },
          select: {
            id: true,
            email: true,
            accounts: {
              where: { providerId: "credential" },
              select: { accountId: true, password: true },
            },
          },
        });

  if (!user) return null;

  // Match Better Auth's email sign-in credential account and require a usable
  // password hash. Unknown/non-credential accounts are not account-locked.
  const hasCredential = user.accounts.some(
    (account) =>
      Boolean(account.password) &&
      (path === "/sign-in/username" || account.accountId === user.id)
  );

  if (!hasCredential) return null;

  return { id: user.id, email: user.email };
}

const loginSecurityBefore = createAuthMiddleware(async (ctx) => {
  const path = ctx.path;
  if (path !== "/sign-in/email" && path !== "/sign-in/username") return;

  const loginPath = path as LoginPath;
  const body = ctx.body as
    | { email?: unknown; username?: unknown }
    | undefined;
  const rawIdentifier =
    loginPath === "/sign-in/email" ? body?.email : body?.username;

  if (typeof rawIdentifier !== "string" || !rawIdentifier.trim()) return;

  const user = await findCredentialUser(loginPath, rawIdentifier);
  if (!user) return;

  const metadata = getRequestMetadata(ctx);

  let reservation;
  try {
    reservation = await reserveLoginAttempt(user.id);
  } catch {
    // Fail closed if the security state cannot be reserved. Do not log request
    // bodies, identifiers, passwords, cookies, or tokens.
    console.error("Login security reservation failed; sign-in was blocked.");
    throw APIError.from("INTERNAL_SERVER_ERROR", {
      code: "LOGIN_TEMPORARILY_UNAVAILABLE",
      message: "Unable to sign in at this time. Please try again later.",
    });
  }

  if (reservation.status !== "reserved") {
    const credentialError = getCredentialError(loginPath);
    throw APIError.from("UNAUTHORIZED", credentialError);
  }

  return {
    context: {
      loginSecurityReservation: {
        userId: user.id,
        email: user.email,
        token: reservation.token,
        metadata,
      },
    },
  };
});

const loginSecurityAfter = createAuthMiddleware(async (ctx) => {
  const hookContext = ctx.context as typeof ctx.context &
    LoginReservationContext;

  const reservation = hookContext.loginSecurityReservation;
  if (!reservation) return;

  const errorCode = getApiErrorCode(ctx.context.returned);

  const rejectUncommittedLogin = async (): Promise<never> => {
    const newSession = ctx.context.newSession;

    // The endpoint has already created a session before after-hooks run.
    // Remove only that session, then expire the browser cookies. Never revoke
    // any pre-existing session belonging to the user.
    ctx.context.newSession = null;

    if (newSession?.session?.token) {
      try {
        await ctx.context.internalAdapter.deleteSession(
          newSession.session.token
        );
      } catch {
        // The response body is replaced by the authentication error below;
        // still report cleanup failure for operational investigation.
        console.error("Uncommitted login session cleanup failed.");
      }
    }

    try {
      deleteSessionCookie(ctx);
    } catch {
      // Session deletion above remains the primary server-side safeguard.
      console.error("Uncommitted login cookie cleanup failed.");
    }

    throw APIError.from("UNAUTHORIZED", {
      code: "LOGIN_SECURITY_CHECK_FAILED",
      message: "Unable to complete sign-in. Please try again.",
    });
  };

  // Handle incorrect email/password or username/password.
  if (
    errorCode === "INVALID_EMAIL_OR_PASSWORD" ||
    errorCode === "INVALID_USERNAME_OR_PASSWORD"
  ) {
    let result: Awaited<ReturnType<typeof recordLoginFailure>>;

    try {
      result = await recordLoginFailure(
        reservation.userId,
        reservation.token,
        reservation.metadata
      );
    } catch {
      console.error("Login failure security bookkeeping failed.");

      throw APIError.from("INTERNAL_SERVER_ERROR", {
        code: "LOGIN_SECURITY_TEMPORARILY_UNAVAILABLE",
        message: "Unable to complete sign-in. Please try again later.",
      });
    }

    // Never allow an unsuccessful security-state update to pass silently.
    if (!result.recorded) {
      console.error("Login failure was not recorded; sign-in was blocked.");

      throw APIError.from("INTERNAL_SERVER_ERROR", {
        code: "LOGIN_SECURITY_TEMPORARILY_UNAVAILABLE",
        message: "Unable to complete sign-in. Please try again later.",
      });
    }

    // Notify the account owner when a new lockout is applied.
    if (result.locked) {
      await sendLoginSecurityEmail({
        to: reservation.email,
        event: "ACCOUNT_LOCKED",
        ipAddress: reservation.metadata.ipAddress,
        userAgent: reservation.metadata.userAgent,
        lockoutLevel: result.lockoutLevel,
        lockoutDurationSeconds: result.lockoutDurationSeconds,
        lockedUntil: result.lockedUntil,
      }).catch(() => {
        console.error("Login lockout notification email could not be sent.");
      });
    }

    return;
  }

  // Release the reservation for other authentication errors.
  if (errorCode) {
    await releaseLoginAttempt(
      reservation.userId,
      reservation.token
    ).catch(() => {
      console.error("Login security reservation release failed.");
    });

    return;
  }

  // A valid password must still pass the security-state commit.
  let result: Awaited<ReturnType<typeof recordLoginSuccess>> | null = null;

  try {
    result = await recordLoginSuccess(
      reservation.userId,
      reservation.token,
      reservation.metadata
    );
  } catch {
    console.error(
      "Login success security check failed; sign-in was blocked."
    );

    return rejectUncommittedLogin();
  }

  // A stale/expired reservation means another request owns the account's
  // current verification lease. The password result must not create a usable
  // session or reset security state.
  if (!result?.recorded) {
    return rejectUncommittedLogin();
  }

  // Notify the user after a successful login following previous failures.
  if (result.shouldNotifyUser) {
    await sendLoginSecurityEmail({
      to: reservation.email,
      event: "LOGIN_SUCCESS_AFTER_FAILURES",
      ipAddress: reservation.metadata.ipAddress,
      userAgent: reservation.metadata.userAgent,
    }).catch(() => {
      console.error("Login success notification email could not be sent.");
    });
  }
});

export const auth = betterAuth({
  appName: "VEQARI Donate",

  baseURL: process.env.BETTER_AUTH_URL,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  hooks: {
    before: loginSecurityBefore,
    after: loginSecurityAfter,
  },

  emailAndPassword: {
    enabled: true,
    disableSignUp: false,
    requireEmailVerification: true,

    // Password reset links expire after one hour.
    resetPasswordTokenExpiresIn: 60 * 60,

    // Revoke existing sessions after a successful password reset.
    revokeSessionsOnPasswordReset: true,

    sendResetPassword: async ({ user, url }) => {
      void sendPasswordResetEmail({
        to: user.email,
        url,
      }).catch((error: unknown) => {
        console.error("Failed to send password reset email:", error);
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,

    sendVerificationEmail: async ({ user, url }) => {
      void sendVerificationEmail({
        to: user.email,
        url,
      }).catch((error: unknown) => {
        console.error("Failed to send verification email:", error);
      });
    },
  },

  plugins: [
    username(),
    captcha({
      provider: "cloudflare-turnstile",
      secretKey: process.env.TURNSTILE_SECRET_KEY ?? "",
      endpoints: ["/sign-in/email", "/sign-in/username"],
      expectedAction: "login",
    }),
  ],
});
