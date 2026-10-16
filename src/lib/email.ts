
import { Resend } from "resend";

type SendVerificationEmailInput = {
  to: string;
  url: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendVerificationEmail({
  to,
  url,
}: SendVerificationEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  if (!from) {
    throw new Error("RESEND_FROM_EMAIL is not configured.");
  }

  const resend = new Resend(apiKey);
  const safeUrl = escapeHtml(url);

  const { error } = await resend.emails.send({
    from,
    to,
    subject: "Verify your VEQARI Donate email",
    text: [
      "Welcome to VEQARI Donate.",
      "",
      "Please open the link below to verify your email address:",
      url,
      "",
      "If you did not create this account, you can ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.7;color:#172033;max-width:560px;margin:0 auto;padding:24px">
        <h1 style="color:#2563eb">VEQARI Donate</h1>
        <h2>Verify your email address</h2>
        <p>Thank you for registering with VEQARI Donate.</p>
        <p>Please click the button below to verify your email address.</p>
        <p style="margin:28px 0">
          <a href="${safeUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px">
            Verify email
          </a>
        </p>
        <p>If the button does not work, open this link in your browser:</p>
        <p style="overflow-wrap:anywhere">${safeUrl}</p>
        <p>If you did not create this account, you can ignore this email.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Resend email delivery failed: ${error.message}`);
  }
}
