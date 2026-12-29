import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { can, canEdit, editor, origin, privateHeaders } from "../../server/auth";
import { audit } from "../../server/audit";
import { credentials, issuedPassword } from "../../server/password";
import { limited } from "../../server/limit";
import { db } from "../../server/db";
import { handlePost } from "./posts";

export const prerender = false;
const input = z.object({
  event: z.string().regex(/^[1-9]\d{0,17}$/),
  action: z.enum(["passwords", "restore", "delete", "unpublish", "revert"]),
  password: z.string().min(15).max(256).optional(),
});

export const POST: APIRoute = async context => {
  const { cookies, request } = context;
  const fail = (status: number, error = "Action unavailable.") => Response.json({ error }, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return fail(403);
  const user = await editor(cookies);
  if (!user || !can(user, "audit_log")) return fail(403);
  const blocked = await limited(request, "account", user);
  if (blocked) return blocked;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400);
  const { event, action, password } = parsed.data;
  const sql = db();
  if (action === "passwords") {
    if (!can(user, "user_management")) return fail(403);
    const limit = await limited(request, "reveal", user);
    if (limit) return limit;
    const [row] = await sql`SELECT * FROM issued_changes WHERE event = ${event}`;
    if (!row) return fail(404);
    const before = issuedPassword(row.old_value, row.old_salt);
    const after = issuedPassword(row.new_value, row.new_salt);
    if (!before && !after) return fail(404);
    await audit(sql, user, "password_history_view", { event });
    return Response.json({ before, after }, { headers: privateHeaders });
  }
  if (action === "restore") {
    if (!can(user, "user_management") || !password) return fail(403);
    const secret = await credentials(password);
    const restored = await sql.begin(async tx => {
      const [removed] = await tx`SELECT * FROM removed_accounts WHERE event = ${event} FOR UPDATE`;
      if (!removed) return false;
      const [row] = await tx`INSERT INTO accounts ${tx({ id: removed.account, username: removed.username,
        permissions: removed.permissions, ...secret })} ON CONFLICT DO NOTHING RETURNING username`;
      if (!row) return false;
      await tx`DELETE FROM removed_accounts WHERE event = ${event}`;
      await audit(tx, user, "account_restored", { username: row.username, event });
      return true;
    });
    return restored ? Response.json({}, { headers: privateHeaders }) : fail(409, "Account already restored or username taken.");
  }
  const [entry] = await sql`SELECT details FROM audit_log WHERE id = ${event} AND action IN
    ('post_creation','post_edit','draft_creation','draft_edit')`;
  const { before, after } = entry?.details ?? {};
  if (!after || !canEdit(user, after.author_id)) return fail(403);
  if (action === "revert" && !before) return fail(400);
  const { slug, revision, created } = after;
  const change = action === "delete" ? { action, slug, revision, created }
    : { ...(action === "revert" ? before : { ...after, privat: true }), action: "save", slug, revision, created };
  return handlePost({ cookies, request: new Request(request.url, {
    method: "POST", headers: request.headers, body: JSON.stringify(change),
  }) });
};
