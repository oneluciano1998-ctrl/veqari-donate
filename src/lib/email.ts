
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
