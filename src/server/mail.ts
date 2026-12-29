import nodemailer from "nodemailer";

function template(title: string, intro: string, action: string, url: string, footer: string) {
  const text = ["PainterFlow11", title, intro, action, url, footer].join("\n\n");
  const html = `<!doctype html><html lang="en"><head>
    <meta name="color-scheme" content="dark"><meta name="viewport" content="width=device-width, initial-scale=1">
    </head><body bgcolor="#171717" style="margin:0;background-color:#171717;color:#fafafa">
    <table role="presentation" width="100%" height="100%" bgcolor="#171717" cellpadding="0" cellspacing="0" style="background-color:#171717;min-height:100vh">
    <tr><td valign="top" bgcolor="#171717" style="padding:48px 24px">
    <div style="max-width:480px;margin:auto;font:16px/1.6 system-ui,Arial,sans-serif;color:#fafafa">
      <div style="padding-bottom:18px;border-bottom:1px solid #393939;font-weight:600">PainterFlow11</div>
      <h1 style="font-size:26px;line-height:1.25;letter-spacing:-.6px;margin:32px 0 12px">${title}</h1>
      <p style="color:#d1d1d1;margin:0 0 24px">${intro}</p>
      <a href="${url}" style="display:inline-block;background:#fafafa;color:#171717;border:12px solid #fafafa;border-radius:12px;padding:0 6px;font-weight:600;text-decoration:none">${action} &nbsp; →</a>
      <p style="margin:32px 0 0;font-size:14px;color:#ababab">${footer}</p>
    </div></td></tr></table></body></html>`;
  return { subject: "PainterFlow11 · " + title, text, html };
}

export const verificationEmail = (origin: string, token: string) => template("Verify your email",
  "Use the same browser you used to sign in. This link expires in 10 minutes and works once.",
  "Verify email", origin + "/email-link/#verify/" + token,
  "If you didn’t request this, you can ignore this email.");

export const backupEmail = (origin: string, token: string) => template("Save your backup codes",
  "Your new passkey is ready. Save these eight codes somewhere safe in case you lose access. They replace your previous codes.",
  "Download backup codes (.txt)", origin + "/email-link/#backup/" + token,
  "You can download the file once in the next 24 hours. Each code works once. If you didn’t add a passkey, contact the site owner immediately.");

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
