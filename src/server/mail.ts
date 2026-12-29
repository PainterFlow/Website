import nodemailer from "nodemailer";

function template(title: string, intro: string, lines: string[], footer: string) {
  // All copy is static. Only server-generated digits and hex codes enter the HTML.
  const text = ["PainterFlow11", title, intro, lines.join("\n"), footer].join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#141414;color:#fafafa;font:16px/1.55 Arial,sans-serif">
    <div style="max-width:480px;margin:auto;padding:40px 24px">
      <strong style="color:#82dcb0;letter-spacing:1px">✦ &nbsp; PainterFlow11</strong>
      <h1 style="font-size:26px;margin:32px 0 12px">${title}</h1>
      <p>${intro}</p>
      <div style="padding:16px 0;border-top:1px solid #444;border-bottom:1px solid #444;color:#82dcb0;font: bold ${lines.length === 1 ? 28 : 15}px/2 monospace;overflow-wrap:anywhere">${lines.join("<br>")}</div>
      <p style="font-size:14px;color:#bbbbbb">${footer}</p>
    </div></body></html>`;
  return { subject: "PainterFlow11 · " + title, text, html };
}

export const verificationEmail = (code: string) => template("Verify your email",
  "Enter this code in your dashboard within 10 minutes.", [code],
  "Never share this code. If you did not request it, you can ignore this email.");

export const backupEmail = (codes: string[]) => template("Your passkey is ready",
  "Save these backup codes in a password manager. Each code signs you in once. These replace all previous backup codes.", codes,
  "Choose Use a backup code on the sign-in page if you lose access to your passkey. If you did not add a passkey, contact the site owner immediately.");

export async function sendEmail(to: string, message: ReturnType<typeof template>) {
  const user = process.env.ICLOUD_SMTP_USER?.trim();
  const from = process.env.ICLOUD_EMAIL?.trim();
  const pass = process.env.ICLOUD_APP_PASSWORD?.trim();
  // The authentication address is private and must never be used as the sender.
  if (!user || !from || !pass || from.toLowerCase() === user.toLowerCase()) {
    console.error("Missing or invalid separate iCloud login and sender configuration");
    throw new Error("Missing mail configuration");
  }
  const transport = nodemailer.createTransport({
    host: "smtp.mail.me.com", port: 587, secure: false, requireTLS: true,
    auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
  });
  try {
    await transport.sendMail({ from: { name: "PainterFlow11", address: from }, envelope: { from, to }, to: { name: "", address: to }, ...message });
  } catch (error) {
    // SMTP response text may include the address. Log only diagnostic codes.
    const { code, responseCode } = error as { code?: string; responseCode?: number };
    console.error("iCloud delivery failed", code, responseCode);
    throw error;
  }
}
