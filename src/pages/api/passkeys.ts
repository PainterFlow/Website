import { audit } from "../../server/audit";
import type { APIRoute } from "astro";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse,
  verifyRegistrationResponse } from "@simplewebauthn/server";
import { banned, cookie, destination, editor, hash, nonce, origin, privateHeaders, signIn } from "../../server/auth";
import { db, hasPasskeys } from "../../server/db";
import { limited } from "../../server/limit";
import { backupEmail, sendEmail } from "../../server/mail";

export const prerender = false;
const rpID = new URL(origin).hostname;
const reply = (body: object, status = 200) => Response.json(body, { status, headers: privateHeaders });
const fail = (error = "Could not verify sign-in. Please try again.", status = 400) => reply({ error }, status);

export const POST: APIRoute = async ({ request, cookies }) => {
  if (request.headers.get("origin") !== origin) return fail("Invalid origin.", 403);
  const blocked = await limited(request, "login");
  if (blocked) return blocked;
  if (!await hasPasskeys()) return fail("Passkeys are not available yet.", 503);
  if (await banned(request)) return fail("Too many attempts. Try again later.", 429);
  const data = await request.json().catch(() => null);
  const sql = db();
  const location = destination(typeof data?.returnTo === "string" ? data.returnTo : "/");
  if (data?.action === "backup") {
    if (typeof data.code !== "string" || data.code.length > 64) return fail();
    const code = data.code.replace(/[-\s]/g, "").toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(code)) return fail("Invalid backup code.");
    const codeHash = hash(code);
    const [row] = await sql`SELECT account::text, username FROM backup_codes LEFT JOIN accounts ON id = account
      WHERE code_hash = ${codeHash}`;
    if (!row || !await signIn(row.account, request, cookies, undefined, row.username ?? undefined, { codeHash }))
      return fail("Invalid or already used backup code.", 401);
    return reply({ location });
  }

  const register = data?.action === "register";
  if (!register && data?.action !== "login") return fail();
  const user = register ? await editor(cookies) : undefined;
  if (register && !user) return fail("Sign in again.", 401);
  const session = user ? hash(cookies.get("editor")!.value) : null;
  const name = register ? "passkey-register" : "passkey-login";
  if (!data.response) {
    let options;
    if (user) {
      const [account] = await sql`SELECT handle FROM account_security WHERE account = ${user.id}`;
      if (!account) return fail("Verify your email first.");
      const keys = await sql`SELECT id FROM passkeys WHERE account = ${user.id}`;
      options = await generateRegistrationOptions({
        rpID, rpName: "PainterFlow11", userName: user.username, userDisplayName: user.username,
        userID: new TextEncoder().encode(account.handle),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        excludeCredentials: keys.map(key => ({ id: key.id })),
      });
    } else {
      options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
    }
    const token = nonce();
    await sql`INSERT INTO passkey_challenges(token_hash, session_hash, challenge)
      VALUES (${hash(token)}, ${session}, ${options.challenge})`;
    cookies.set(name, token, { ...cookie, sameSite: "strict", maxAge: 300 });
    return reply(options);
  }
  const token = cookies.get(name)?.value;
  if (!token) return fail();
  cookies.delete(name, { path: "/" });
  const [pending] = await sql`DELETE FROM passkey_challenges WHERE token_hash = ${hash(token)}
    AND session_hash IS NOT DISTINCT FROM ${session} AND expires_at > now() RETURNING challenge`;
  if (!pending) return fail();
  const expected = { expectedChallenge: pending.challenge, expectedOrigin: origin, expectedRPID: rpID,
    requireUserVerification: true, response: data.response };
  if (user) {
    const result = await verifyRegistrationResponse(expected).catch(() => null);
    if (!result?.verified) return fail();
    const { credential } = result.registrationInfo;
    const secret = nonce();
    try {
      return await sql.begin(async tx => {
        const [account] = await tx`SELECT email FROM account_security JOIN editor_sessions ON github_id = account
          WHERE account = ${user.id} AND token_hash = ${session} AND expires_at > now() FOR UPDATE`;
        if (!account) return fail("Sign in again.", 401);
        const [added] = await tx`INSERT INTO passkeys(id, account, public_key, counter)
          VALUES (${credential.id}, ${user.id}, ${Buffer.from(credential.publicKey)}, ${credential.counter})
          ON CONFLICT DO NOTHING RETURNING id`;
        if (!added) return fail("Passkey already registered.");
        await tx`INSERT INTO backup_downloads(account, token_hash) VALUES (${user.id}, ${hash(secret)})
          ON CONFLICT (account) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at`;
        await tx`DELETE FROM backup_codes WHERE account = ${user.id}`;
        await audit(tx, user, "passkey_added");
        // Roll back the key and preserve previous codes if SMTP rejects delivery.
        await sendEmail(account.email, backupEmail(origin, secret));
        return reply({ registered: true });
      });
    } catch {
      return fail("Could not save your passkey and email backup codes. Try again later.", 503);
    }
  }

  const id = data.response.id;
  if (typeof id !== "string" || !/^[\w-]{1,2048}$/.test(id)) return fail();
  const [key] = await sql`SELECT p.account::text, p.public_key, p.counter, s.handle, a.username
    FROM passkeys p JOIN account_security s USING(account) LEFT JOIN accounts a ON a.id = p.account
    WHERE p.id = ${id}`;
  if (!key || data.response.response?.userHandle !== Buffer.from(key.handle).toString("base64url")) return fail();
  const counter = Number(key.counter);
  const result = await verifyAuthenticationResponse({ ...expected,
    credential: { id, publicKey: new Uint8Array(key.public_key), counter },
  }).catch(() => null);
  if (!result?.verified) return fail();
  const proof = { credential: id, counter, next: result.authenticationInfo.newCounter };
  if (!await signIn(key.account, request, cookies, undefined, key.username ?? undefined, proof)) return fail();
  return reply({ location });
};
