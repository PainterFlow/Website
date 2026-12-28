import type { APIRoute } from "astro";
import { address, banned, destination, origin, privateHeaders, signIn } from "../../server/auth";
import { db } from "../../server/db";
import { emit } from "../../server/events";
import { limited } from "../../server/limit";
import { matches } from "../../server/password";

export const prerender = false;
export const POST: APIRoute = async ({ request, cookies }) => {
  const fail = (status: number) => Response.json({
    error: status === 429 ? "Too many attempts. Try again in an hour." : "Incorrect username or password.",
  }, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return fail(403);
  const blocked = await limited(request, "login");
  if (blocked) return blocked;
  if (await banned(request)) return fail(429);
  const form = await request.formData().catch(() => null);
  const username = String(form?.get("username") ?? "").trim();
  const password = String(form?.get("password") ?? "");
  if (!username || username.length > 32 || !password || password.length > 256 || username.includes("\0")) return fail(400);

  const sql = db();
  const [account] = await sql<{ id: string; username: string; salt: string; verifier: string }[]>`
    SELECT id::text, username, salt, verifier FROM accounts WHERE lower(username) = lower(${username})`;
  const ip = address(request);
  if (!await matches(password, account)) {
    const [row] = await sql`INSERT INTO login_attempts AS a VALUES (${ip}, 1, now() + interval '1 hour')
      ON CONFLICT (address) DO UPDATE SET
        failures = CASE WHEN a.expires_at <= now() THEN 1 ELSE a.failures + 1 END,
        expires_at = excluded.expires_at
      WHERE a.failures < 3 OR a.expires_at <= now() RETURNING failures`;
    emit("login.failed");
    if (row?.failures === 3) emit("ip.banned", undefined, ip);
    return fail(!row || row.failures >= 3 ? 429 : 401);
  }
  await sql`DELETE FROM login_attempts WHERE address = ${ip} AND (failures < 3 OR expires_at <= now())`;
  if (await banned(request)) return fail(429);
  if (!await signIn(account.id, request, cookies, account.verifier, account.username)) return fail(401);
  return Response.json({ location: destination(String(form?.get("returnTo") || "/")) }, { headers: privateHeaders });
};
