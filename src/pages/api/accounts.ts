import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { can, editor, origin, owner, permissions, privateHeaders, exchangeSession } from "../../server/auth";
import { credentials } from "../../server/password";
import { audit, notify } from "../../server/audit";
import { db } from "../../server/db";
import { emit } from "../../server/events";
import { limited } from "../../server/limit";

export const prerender = false;
const grants = z.array(z.enum(permissions)).max(permissions.length);
const id = z.string().regex(/^[A-Za-z0-9_]{1,32}$/);
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), username: z.string().regex(/^[A-Za-z0-9_]{1,32}$/),
    password: z.string().min(15).max(256), permissions: grants }),
  z.object({ action: z.literal("update"), id, username: id.optional(), permissions: grants, password: z.string().min(15).max(256).optional() }),
  z.object({ action: z.literal("login"), id }),
  z.object({ action: z.literal("delete"), id }),
]);

export const POST: APIRoute = async ({ request, cookies }) => {
  const reply = (status: number, error?: string) => Response.json({ error }, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply(403, "Invalid origin.");
  const blocked = await limited(request, "write");
  if (blocked) return blocked;
  const user = await editor(cookies);
  if (!user || !can(user, "user_management")) return reply(403, "Access denied.");
  const quota = await limited(request, "account", user);
  if (quota) return quota;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(400, "Check the account details.");
  const data = parsed.data;
  const sql = db();
  if ("username" in data && data.username?.toLowerCase() === owner.toLowerCase()) return reply(409, "Reserved username.");
  if (data.action === "login") {
    if (!user.admin) return reply(403, "Access denied.");
    const [target] = await sql`SELECT id::text FROM accounts WHERE username = ${data.id}`;
    if (!target) return reply(404, "Account no longer exists.");
    if (!await exchangeSession(cookies, { id: target.id, username: data.id })) return reply(409, "Account changed.");
    emit("account.switched", user.id, target.id);
    return reply(200);
  }
  const secret = "password" in data && data.password ? await credentials(data.password) : undefined;
  try {
    const result = await sql.begin(async tx => {
      if (data.action === "create") {
        const [created] = await tx`INSERT INTO accounts ${tx({ ...secret, username: data.username, permissions: data.permissions })} RETURNING id::text`;
        await audit(tx, user, "account_creation", { username: data.username, permissions: data.permissions });
        return { id: created.id, action: "account.created" };
      }
      const [target] = await tx`SELECT id::text, username, permissions, salt, issued_password FROM accounts WHERE username = ${data.id} FOR UPDATE`;
      if (!target) return;
      if (target.id === user.id) return "self";
      const rename = data.action === "update" && data.username && data.username !== target.username;
      if (rename) {
        await tx`DELETE FROM rename_notices WHERE expires_at <= now()`;
        await tx`INSERT INTO rename_notices SELECT token_hash, ${data.username!}, expires_at FROM editor_sessions
          WHERE github_id = ${target.id} AND expires_at > now()`;
      }
      if (rename || secret || data.action === "delete")
        await tx`DELETE FROM editor_sessions WHERE github_id = ${target.id}`;
      if (data.action === "delete") {
        const event = await audit(tx, user, "account_deletion", { username: target.username, permissions: target.permissions });
        if (event) await tx`INSERT INTO removed_accounts VALUES (${event}, ${target.id}, ${target.username}, ${target.permissions})`;
        await tx`DELETE FROM accounts WHERE id = ${target.id}`;
        return { id: target.id, action: "account.deleted" };
      }
      const after = { username: data.username ?? target.username, permissions: data.permissions };
      await tx`UPDATE accounts SET ${tx({ ...after, ...secret })} WHERE id = ${target.id}`;
      if (rename || secret) await tx`UPDATE notifications SET target = NULL WHERE target = ${target.id}
        AND ((request_kind = 'username' AND ${!!rename}) OR (request_kind = 'password' AND ${!!secret}))`;
      await notify(target.id, "@" + user.username + (secret ? " reset your password." : " updated your account."), tx);
      const event = await audit(tx, user, "account_update", { before: { username: target.username, permissions: target.permissions }, after, passwordChanged: !!secret });
      if (event && secret?.issued_password) {
        await tx`INSERT INTO issued_changes (event, old_salt, old_value, new_salt, new_value)
          VALUES (${event}, ${target.salt}, ${target.issued_password}, ${secret.salt}, ${secret.issued_password})`;
      }
      return { id: target.id, action: rename ? "username.changed" : secret ? "password.reset" : "permissions.updated" };
    });
    if (!result) return reply(404, "Account no longer exists.");
    if (result === "self") return reply(403, "You cannot change your own account.");
    emit(result.action, user.id, result.id);
    return reply(200);
  } catch (error) {
    if ((error as {code?: string}).code === "23505") return reply(409, "Username already taken.");
    throw error;
  }
};
