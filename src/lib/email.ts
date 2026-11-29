
import { Resend } from "resend";

type SendEmailInput = {
  to: string;
  url: string;
};

type EmailTemplateInput = SendEmailInput & {
  subject: string;
  heading: string;
  description: string;
  buttonText: string;
  fallbackText: string;
  introText: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function sendEmail({
  to,
  url,
  subject,
  heading,
  description,
  buttonText,
  fallbackText,
  introText,
}: EmailTemplateInput): Promise<void> {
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

  const text = [
    "VEQARI Donate",
    "แพลตฟอร์มสนับสนุนครีเอเตอร์",
    "",
    heading,
    "",
    introText,
    description,
    "",
    `${buttonText}:`,
    url,
    "",
    fallbackText,
    "",
    "หากคุณไม่ได้ร้องขอ สามารถละเว้นอีเมลฉบับนี้ได้",
    "",
    "VEQARI Donate",
  ].join("\n");

  const html = `
    <!doctype html>
    <html lang="th">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="dark">
        <meta name="supported-color-schemes" content="dark">
        <title>${escapeHtml(subject)}</title>
      </head>
      <body style="margin:0;padding:0;background-color:#080d20;font-family:Arial,'Tahoma',sans-serif;color:#e8edff;">
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
          ${escapeHtml(description)}
        </div>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
          style="width:100%;background-color:#080d20;">
          <tr>
            <td align="center" style="padding:32px 12px;">

              <table role="presentation" width="560" cellspacing="0" cellpadding="0"
                style="width:100%;max-width:560px;background-color:#101735;border:1px solid #283968;border-radius:18px;overflow:hidden;">

                <tr>
                  <td align="center"
                    style="padding:32px 24px 24px;background-color:#111a3d;border-bottom:1px solid #283968;">
                    <div style="font-size:25px;font-weight:800;letter-spacing:2px;color:#67e8f9;">
                      VEQARI
                      <span style="color:#d946ef;">DONATE</span>
                    </div>
                    <div style="margin-top:8px;font-size:10px;letter-spacing:2px;color:#a5b4fc;">
                      WE CARRY CREATORS FORWARD
                    </div>
                  </td>
                </tr>

                <tr>
                  <td style="padding:32px 28px 24px;">
                    <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;color:#67e8f9;">
                      VEQARI DONATE · บัญชีผู้ใช้งาน
                    </div>

                    <h1 style="margin:14px 0 20px;font-size:25px;line-height:1.5;color:#ffffff;">
                      ${escapeHtml(heading)}
                    </h1>

                    <p style="margin:0 0 14px;font-size:15px;line-height:1.9;color:#e8edff;">
                      สวัสดีครับ
                    </p>

                    <p style="margin:0 0 14px;font-size:15px;line-height:1.9;color:#cbd5f5;">
                      ${escapeHtml(introText)}
                    </p>

                    <p style="margin:0 0 26px;font-size:15px;line-height:1.9;color:#cbd5f5;">
                      ${escapeHtml(description)}
                    </p>

                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td align="center" style="padding:0 0 26px;">
                          <a href="${safeUrl}"
                            style="display:inline-block;min-width:200px;box-sizing:border-box;padding:15px 24px;background-color:#435df5;background-image:linear-gradient(100deg,#435df5,#a044f2);border-radius:10px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;text-align:center;">
                            ${escapeHtml(buttonText)} &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>

                    <div style="padding:16px;background-color:#0b122b;border:1px solid #283968;border-radius:10px;">
                      <p style="margin:0 0 10px;font-size:13px;line-height:1.8;color:#a5b4d8;">
                        <strong style="color:#dce6ff;">หากปุ่มไม่สามารถใช้งานได้</strong><br>
                        ${escapeHtml(fallbackText)}
                      </p>
                      <p style="margin:0;font-size:12px;line-height:1.8;overflow-wrap:anywhere;word-break:break-word;">
                        <a href="${safeUrl}" style="color:#67e8f9;text-decoration:underline;">
                          ${safeUrl}
                        </a>
                      </p>
                    </div>

                    <p style="margin:24px 0 0;font-size:13px;line-height:1.9;color:#a5b4d8;">
                      หากคุณไม่ได้ร้องขอ สามารถละเว้นอีเมลฉบับนี้ได้
                      และไม่จำเป็นต้องดำเนินการใด ๆ
                    </p>
                  </td>
                </tr>

                <tr>
                  <td align="center"
                    style="padding:22px 24px;background-color:#0b122b;border-top:1px solid #283968;">
                    <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#cbd5f5;">
                      VEQARI Donate
                    </p>
                    <p style="margin:0;font-size:11px;line-height:1.8;color:#8290b8;">
                      อีเมลฉบับนี้ส่งโดยระบบอัตโนมัติ<br>
                      © ${new Date().getFullYear()} VEQARI Donate
                    </p>
                  </td>
                </tr>

              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  const { error } = await resend.emails.send({
    from,
    to,
    subject,
    text,
    html,
  });

  if (error) {
    throw new Error(`Resend email delivery failed: ${error.message}`);
  }
}

export async function sendVerificationEmail({
  to,
  url,
}: SendEmailInput): Promise<void> {
  await sendEmail({
    to,
    url,
    subject: "ยืนยันอีเมลของคุณ | VEQARI Donate",
    heading: "ยืนยันอีเมลของคุณ",
    introText:
      "ขอบคุณที่สมัครสมาชิก VEQARI Donate เราพร้อมต้อนรับคุณเข้าสู่แพลตฟอร์มที่ช่วยให้ครีเอเตอร์เชื่อมต่อกับผู้สนับสนุน",
    description:
      "กรุณากดยืนยันอีเมลเพื่อเปิดใช้งานบัญชีและดำเนินการต่อ",
    buttonText: "ยืนยันอีเมล",
    fallbackText:
      "หากปุ่มไม่ทำงาน กรุณาเปิดลิงก์ยืนยันอีเมลที่แสดงด้านล่างในเบราว์เซอร์",
  });
}

export async function sendPasswordResetEmail({
  to,
  url,
}: SendEmailInput): Promise<void> {
  await sendEmail({
    to,
    url,
    subject: "ตั้งรหัสผ่านใหม่ | VEQARI Donate",
    heading: "ตั้งรหัสผ่านใหม่",
    introText:
      "เราได้รับคำขอให้ตั้งรหัสผ่านใหม่สำหรับบัญชี VEQARI Donate ของคุณ",
    description:
      "หากคุณเป็นผู้ดำเนินการ กรุณากดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่ ลิงก์นี้มีอายุ 1 ชั่วโมง",
    buttonText: "ตั้งรหัสผ่านใหม่",
    fallbackText:
      "หากปุ่มไม่ทำงาน กรุณาเปิดลิงก์สำหรับตั้งรหัสผ่านใหม่ที่แสดงด้านล่างในเบราว์เซอร์",
  });
}

export type LoginSecurityEmailInput = {
  to: string;
  event: "ACCOUNT_LOCKED" | "LOGIN_SUCCESS_AFTER_FAILURES";
  ipAddress?: string | null;
  userAgent?: string | null;
  lockoutLevel?: number;
  lockoutDurationSeconds?: number;
  lockedUntil?: Date | null;
};

function formatLoginLockDuration(seconds: number): string {
  if (seconds < 60 * 60) return `${Math.ceil(seconds / 60)} นาที`;
  if (seconds % (60 * 60) === 0) return `${seconds / (60 * 60)} ชั่วโมง`;
  return `${Math.floor(seconds / (60 * 60))} ชั่วโมง ${Math.ceil((seconds % (60 * 60)) / 60)} นาที`;
}

export async function sendLoginSecurityEmail({
  to,
  event,
  ipAddress,
  userAgent,
  lockoutLevel,
  lockoutDurationSeconds,
  lockedUntil,
}: LoginSecurityEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey) throw new Error("RESEND_API_KEY is not configured.");
  if (!from) throw new Error("RESEND_FROM_EMAIL is not configured.");
  if (!to.trim()) throw new Error("Login security email recipient is invalid.");

  const isLocked = event === "ACCOUNT_LOCKED";
  const subject = isLocked
    ? "แจ้งเตือนความปลอดภัย: บัญชีถูกระงับการเข้าสู่ระบบชั่วคราว | VEQARI Donate"
    : "แจ้งเตือนความปลอดภัย: มีการเข้าสู่ระบบหลังพบความพยายามที่ผิดปกติ | VEQARI Donate";
  const heading = isLocked
    ? "บัญชีถูกระงับการเข้าสู่ระบบชั่วคราว"
    : "มีการเข้าสู่ระบบหลังพบความพยายามที่ผิดปกติ";
  const occurredAt = new Date().toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "long",
    timeStyle: "medium",
  });
  const lockDuration =
    typeof lockoutDurationSeconds === "number"
      ? formatLoginLockDuration(lockoutDurationSeconds)
      : "ไม่ระบุ";
  const unlockTime = lockedUntil
    ? lockedUntil.toLocaleString("th-TH", {
        timeZone: "Asia/Bangkok",
        dateStyle: "long",
        timeStyle: "medium",
      })
    : "ไม่ระบุ";
  const safeIp = ipAddress || "ไม่สามารถระบุได้จากการตั้งค่าพร็อกซี";
  const safeUserAgent = userAgent || "ไม่พบข้อมูลเบราว์เซอร์";

  const eventDescription = isLocked
    ? [
        "ระบบตรวจพบการกรอกรหัสผ่านไม่ถูกต้องครบตามเกณฑ์ความปลอดภัย",
        `ระดับการล็อก: ${lockoutLevel ?? "ไม่ระบุ"}`,
        `ระยะเวลาระงับการเข้าสู่ระบบ: ${lockDuration}`,
        `สามารถลองเข้าสู่ระบบอีกครั้งหลังเวลา: ${unlockTime} (เวลาไทย)`,
      ].join("\n")
    : "ระบบตรวจพบความพยายามเข้าสู่ระบบที่ไม่สำเร็จหลายครั้ง ก่อนที่จะมีการเข้าสู่ระบบสำเร็จ หากไม่ใช่คุณ โปรดเปลี่ยนรหัสผ่านและตรวจสอบความปลอดภัยของบัญชี";

  const text = [
    "VEQARI Donate - Security Notification",
    "",
    heading,
    "",
    eventDescription,
    "",
    `เวลาที่เกิดเหตุ: ${occurredAt} (เวลาไทย)`,
    `IP Address: ${safeIp}`,
    `เบราว์เซอร์/อุปกรณ์: ${safeUserAgent}`,
    "",
    "หากคุณไม่ได้ดำเนินการนี้ โปรดเปลี่ยนรหัสผ่านและติดต่อทีมงาน VEQARI Donate",
    "",
    "VEQARI Donate",
  ].join("\n");

  const html = `
    <!doctype html>
    <html lang="th">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="dark">
        <meta name="supported-color-schemes" content="dark">
        <title>${escapeHtml(subject)}</title>
      </head>
      <body style="margin:0;padding:0;background-color:#080d20;font-family:Arial,'Tahoma',sans-serif;color:#e8edff;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#080d20;">
          <tr>
            <td align="center" style="padding:32px 12px;">
              <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="width:100%;max-width:560px;background-color:#101735;border:1px solid #283968;border-radius:18px;overflow:hidden;">
                <tr>
                  <td align="center" style="padding:28px 24px;background-color:#111a3d;border-bottom:1px solid #283968;">
                    <div style="font-size:24px;font-weight:800;letter-spacing:2px;color:#67e8f9;">VEQARI <span style="color:#d946ef;">DONATE</span></div>
                    <div style="margin-top:8px;font-size:10px;letter-spacing:2px;color:#a5b4fc;">SECURITY NOTIFICATION</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:30px 28px;">
                    <h1 style="margin:0 0 18px;font-size:23px;line-height:1.5;color:#ffffff;">${escapeHtml(heading)}</h1>
                    <p style="margin:0 0 18px;font-size:15px;line-height:1.9;color:#cbd5f5;">${escapeHtml(eventDescription).replace(/\n/g, "<br>")}</p>
                    <div style="padding:16px;background-color:#0b122b;border:1px solid #283968;border-radius:10px;font-size:13px;line-height:1.9;color:#a5b4d8;">
                      <div><strong style="color:#dce6ff;">เวลาที่เกิดเหตุ:</strong> ${escapeHtml(occurredAt)} (เวลาไทย)</div>
                      <div><strong style="color:#dce6ff;">IP Address:</strong> ${escapeHtml(safeIp)}</div>
                      <div style="overflow-wrap:anywhere;"><strong style="color:#dce6ff;">เบราว์เซอร์/อุปกรณ์:</strong> ${escapeHtml(safeUserAgent)}</div>
                    </div>
                    <p style="margin:22px 0 0;font-size:13px;line-height:1.9;color:#a5b4d8;">หากคุณไม่ได้ดำเนินการนี้ โปรดเปลี่ยนรหัสผ่านและติดต่อทีมงาน VEQARI Donate</p>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding:20px 24px;background-color:#0b122b;border-top:1px solid #283968;">
                    <p style="margin:0;font-size:12px;color:#8290b8;">VEQARI Donate · อีเมลแจ้งเตือนความปลอดภัยอัตโนมัติ</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    subject,
    text,
    html,
  });

  if (error) {
    throw new Error(`Login security email delivery failed: ${error.message}`);
  }
}

export type BillingPdfEmailInput = {
  to: string;
  subject: string;
  text: string;
  filename: string;
  pdf: Buffer;
};
export class BillingEmailDeliveryError extends Error {
  constructor(message: string, readonly outcomeUnknown: boolean) { super(message); this.name = "BillingEmailDeliveryError"; }
}
export async function sendBillingPdfEmail({ to, subject, text, filename, pdf }: BillingPdfEmailInput): Promise<string> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured.");
  if (!from) throw new Error("RESEND_FROM_EMAIL is not configured.");
  if (!to.trim() || !filename.toLowerCase().endsWith(".pdf") || pdf.length === 0) throw new Error("Billing PDF email input is invalid.");
  const resend = new Resend(apiKey);
  let result;
  try {
    result = await resend.emails.send({ from, to, subject, text, attachments: [{ filename, content: pdf.toString("base64"), contentType: "application/pdf" }] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Resend transport error.";
    throw new BillingEmailDeliveryError(`Resend transport outcome is unknown: ${message}`, true);
  }
  if (result.error) throw new BillingEmailDeliveryError(`Resend billing email delivery failed: ${result.error.message}`, false);
  if (!result.data?.id) throw new BillingEmailDeliveryError("Resend returned no message ID; provider acceptance is unknown.", true);
  return result.data.id;
}
