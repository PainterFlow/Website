import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { can, editor, origin, owner, permissions, privateHeaders } from "../../server/auth";
import { credentials } from "../../server/password";
import { db } from "../../server/db";
import { emit } from "../../server/events";
import { limited } from "../../server/limit";

export const prerender = false;
const grants = z.array(z.enum(permissions)).max(permissions.length);
const id = z.string().regex(/^-[1-9]\d{0,18}$/).refine(value => BigInt(value) >= -(1n << 63n));
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), username: z.string().regex(/^[A-Za-z0-9_]{1,32}$/),
    password: z.string().min(15).max(256), permissions: grants }),
  z.object({ action: z.literal("update"), id, permissions: grants }),
  z.object({ action: z.literal("delete"), id }),
]);

export const POST: APIRoute = async ({ request, cookies }) => {
  const reply = (status: number, error?: string) => Response.json({ error }, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply(403, "Invalid origin.");
  const blocked = await limited(request, "write");
  if (blocked) return blocked;
  const user = await editor(cookies);
  if (!user || !can(user, "user_management")) return reply(403, "Access denied.");
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(400, "Check the account details.");
  const data = parsed.data;
  const sql = db();
  if (data.action === "create") {
    if (data.username.toLowerCase() === owner.toLowerCase()) return reply(409, "Reserved username.");
    const account = await credentials(data.password);
    const [created] = await sql`INSERT INTO accounts ${sql({ ...account, username: data.username, permissions: data.permissions })}
      ON CONFLICT DO NOTHING RETURNING id`;
    if (!created) return reply(409, "Username already taken.");
    emit("account.created", user.id, account.id);
  } else {
    if (data.id === user.id) return reply(403, "You cannot change your own account.");
    const changed = data.action === "update"
      ? await sql`UPDATE accounts SET permissions = ${data.permissions} WHERE id = ${data.id}`
      : await sql.begin(async tx => {
          const removed = await tx`DELETE FROM accounts WHERE id = ${data.id}`;
          await tx`DELETE FROM editor_sessions WHERE github_id = ${data.id}`;
          return removed;
        });
    if (!changed.count) return reply(404, "Account no longer exists.");
    emit(data.action === "delete" ? "account.deleted" : "permissions.updated", user.id, data.id);
  }
  return reply(200);
};
