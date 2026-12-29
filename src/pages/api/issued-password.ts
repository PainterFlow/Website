import type { APIRoute } from "astro";
import { can, editor, origin, privateHeaders } from "../../server/auth";
import { audit } from "../../server/audit";
import { db } from "../../server/db";
import { limited } from "../../server/limit";
import { issuedPassword } from "../../server/password";

export const prerender = false;
export const POST: APIRoute = async ({ request, cookies }) => {
  const deny = () => new Response(null, { status: 403, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return deny();
  const user = await editor(cookies);
  if (!user) return deny();
  const blocked = await limited(request, "reveal", user);
  if (blocked) return blocked;
  const data = await request.json().catch(() => null);
  const username = data?.username ?? user.username;
  if (typeof username !== "string" || !/^[A-Za-z0-9_]{1,32}$/.test(username)) return deny();
  const [account] = await db()`SELECT id::text AS id, salt, issued_password FROM accounts WHERE username = ${username}
    AND (id = ${user.id} OR ${can(user, "user_management")})`;
  if (!account) return deny();
  const password = issuedPassword(account.issued_password, account.salt);
  if (!password) return new Response(null, { status: 404, headers: privateHeaders });
  if (account.id !== user.id) await audit(db(), user, "password_view", { username });
  return Response.json({ password }, { headers: privateHeaders });
};
