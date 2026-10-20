import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins";
import { prisma } from "@/lib/prisma";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
} from "@/lib/email";

export const auth = betterAuth({
  appName: "VEQARI Donate",

  baseURL: process.env.BETTER_AUTH_URL,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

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
        console.error(
          "Failed to send password reset email:",
          error
        );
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
        console.error(
          "Failed to send verification email:",
          error
        );
      });
    },
  },

  plugins: [username()],
});