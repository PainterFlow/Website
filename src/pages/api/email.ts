import { randomInt } from "node:crypto";
import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { editor, hash, origin, privateHeaders } from "../../server/auth";
import { db, hasPasskeys } from "../../server/db";
import { limited } from "../../server/limit";
import { sendEmail, verificationEmail } from "../../server/mail";

export const prerender = false;
const input = z.union([
  z.object({ code: z.string().regex(/^\d{8}$/) }),
  z.object({ email: z.string().trim().max(254).email() }),
]);

export const POST: APIRoute = async ({ request, cookies }) => {
  const reply = (status: number, error?: string) => Response.json({ error }, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply(403, "Invalid origin.");
  const user = await editor(cookies);
  if (!user) return reply(401, "Sign in again.");
  if (!await hasPasskeys()) return reply(503, "Email verification is not available yet.");
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(400, "Check your email address or code.");
  const data = parsed.data;
  const blocked = await limited(request, "code" in data ? "account" : "email", user);
  if (blocked) return blocked;
  const token = cookies.get("editor")!.value;
  const session = hash(token);
  const sql = db();
  if ("code" in data) {
    const verified = await sql.begin(async tx => {
      const [pending] = await tx`UPDATE email_verifications SET attempts = attempts + 1
        WHERE session_hash = ${session} AND expires_at > now() AND attempts < 5
        RETURNING email, code_hash`;
      if (!pending || pending.code_hash !== hash(token + data.code)) return false;
      await tx`DELETE FROM email_verifications WHERE session_hash = ${session}`;
      const [saved] = await tx`INSERT INTO account_security(account, email) VALUES (${user.id}, ${pending.email})
        ON CONFLICT DO NOTHING RETURNING account`;
      return !!saved;
    });
    return verified ? reply(200) : reply(400, "Invalid or expired code. Request a new code or reload settings.");
  }
  const [existing] = await sql`SELECT 1 FROM account_security WHERE account = ${user.id}`;
  if (existing) return reply(409, "Email already verified. Reload settings.");
  const code = randomInt(100000000).toString().padStart(8, "0");
  const digest = hash(token + code);
  await sql`INSERT INTO email_verifications(session_hash, email, code_hash) VALUES (${session}, ${data.email}, ${digest})
    ON CONFLICT (session_hash) DO UPDATE SET email = excluded.email, code_hash = excluded.code_hash,
    attempts = 0, expires_at = excluded.expires_at`;
  try {
    await sendEmail(data.email, verificationEmail(code));
    return reply(200);
  } catch {
    await sql`DELETE FROM email_verifications WHERE session_hash = ${session} AND code_hash = ${digest}`;
    return reply(503, "Could not send the verification email. Try again later.");
  }
};
