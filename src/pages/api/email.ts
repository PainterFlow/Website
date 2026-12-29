import { audit, notify } from "../../server/audit";
import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { editor, hash, nonce, origin, privateHeaders } from "../../server/auth";
import { db, hasPasskeys } from "../../server/db";
import { limited } from "../../server/limit";
import { sendEmail, verificationEmail } from "../../server/mail";

export const prerender = false;
const input = z.union([
  z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }),
  z.object({ email: z.string().trim().max(254).email() }),
]);

export const POST: APIRoute = async ({ request, cookies }) => {
  const reply = (status: number, error?: string) => Response.json({ error }, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply(403, "Invalid origin.");
  const user = await editor(cookies);
  if (!user) return reply(401, "Sign in again.");
  if (!await hasPasskeys()) return reply(503, "Email verification is not available yet.");
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(400, "Check your email address or link.");
  const data = parsed.data;
  const blocked = await limited(request, "token" in data ? "account" : "email", user);
  if (blocked) return blocked;
  const token = cookies.get("editor")!.value;
  const session = hash(token);
  const sql = db();
  if ("token" in data) {
    const verified = await sql.begin(async tx => {
      const [pending] = await tx`DELETE FROM email_verifications
        WHERE session_hash = ${session} AND expires_at > now() AND code_hash = ${hash(data.token)}
        RETURNING email`;
      if (!pending) return false;
      const [created] = await tx`INSERT INTO account_security(account, email) VALUES (${user.id}, ${pending.email})
        ON CONFLICT DO NOTHING RETURNING account`;
      let previous = null;
      if (!created) {
        const [current] = await tx`SELECT email FROM account_security WHERE account = ${user.id} FOR UPDATE`;
        previous = current?.email;
        const [changed] = await tx`UPDATE account_security SET email = ${pending.email}
          WHERE account = ${user.id} AND email <> ${pending.email} RETURNING account`;
        if (!changed) return false;
      }
      if (!created) await notify(user.id, "Your email address has changed.", tx);
      await audit(tx, user, created ? "email_verified" : "email_changed", { before: { email: previous }, after: { email: pending.email } });
      return true;
    });
    return verified ? reply(200) : reply(400, "Open the latest link in the browser that requested it, or request a new link.");
  }
  const [existing] = await sql`SELECT 1 FROM account_security WHERE account = ${user.id} AND email = ${data.email}`;
  if (existing) return reply(409, "Email already verified. Reload settings.");
  const secret = nonce();
  const digest = hash(secret);
  await sql`INSERT INTO email_verifications(session_hash, email, code_hash) VALUES (${session}, ${data.email}, ${digest})
    ON CONFLICT (session_hash) DO UPDATE SET email = excluded.email, code_hash = excluded.code_hash,
    expires_at = excluded.expires_at`;
  try {
    await sendEmail(data.email, verificationEmail(origin, secret));
    return reply(200);
  } catch {
    await sql`DELETE FROM email_verifications WHERE session_hash = ${session} AND code_hash = ${digest}`;
    return reply(503, "Could not send the verification email. Try again later.");
  }
};
