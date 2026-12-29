import nodemailer from "nodemailer";

function template(title: string, intro: string, action: string, url: string, footer: string) {
  const text = ["PainterFlow11", title, intro, action, url, footer].join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#171717;color:#fafafa;font:16px/1.55 Arial,sans-serif">
    <table role="presentation" width="100%" bgcolor="#171717" cellpadding="0" cellspacing="0"><tr><td style="padding:40px 24px">
    <div style="max-width:480px;margin:auto;color:#fafafa">
      <strong style="color:#de50de;letter-spacing:1px">✦ &nbsp; PainterFlow11</strong>
      <h1 style="font-size:28px;line-height:1.2;margin:36px 0 12px">${title}</h1>
      <p style="color:#ddd;margin:0 0 24px">${intro}</p>
      <a href="${url}" style="display:inline-block;background:#de50de;color:#171717;border:14px solid #de50de;border-radius:10px;padding:0 8px;font-weight:bold;text-decoration:none">${action} &nbsp; →</a>
      <p style="margin:32px 0 0;padding-top:20px;border-top:1px solid #444;font-size:14px;color:#bbb">${footer}</p>
    </div></td></tr></table></body></html>`;
  return { subject: "PainterFlow11 · " + title, text, html };
}

export const verificationEmail = (origin: string, token: string) => template("Verify your email",
  "Open this link in the browser where you requested it. It works once and expires in 10 minutes.",
  "Verify email", origin + "/email-link/#verify/" + token,
  "If you didn’t request this, you can ignore this email.");

export const backupEmail = (origin: string, token: string) => template("Your passkey is ready",
  "Download your eight backup codes as a text file. This link works once and expires in 24 hours. Your previous codes are no longer valid.",
  "Download backup codes (.txt)", origin + "/email-link/#backup/" + token,
  "Store the file securely. Each code can sign you in once. If you didn’t add a passkey, contact the site owner immediately.");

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
