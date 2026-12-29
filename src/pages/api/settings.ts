import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { can, editor, origin, privateHeaders } from "../../server/auth";
import { audit, notify } from "../../server/audit";
import { db } from "../../server/db";
import { limited } from "../../server/limit";

export const prerender = false;
const input = z.union([
  z.object({ setting: z.enum(["notifications", "private", "alerts"]), value: z.boolean() }),
  z.object({ request: z.enum(["password", "username"]) }),
]);

export const POST: APIRoute = async ({ request, cookies }) => {
  const reply = (status: number) => Response.json({}, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply(403);
  const user = await editor(cookies);
  if (!user) return reply(403);
  const blocked = await limited(request, "account", user);
  if (blocked) return blocked;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply(400);
  const data = parsed.data;
  const sql = db();
  if ("request" in data) {
    if (user.admin) return reply(403);
    await sql.begin(async tx => {
      const owner = process.env.EDITOR_GITHUB_IDS?.trim() || null;
      await tx`INSERT INTO notifications (recipient, message, target, request_kind)
        SELECT manager, ${"@" + user.username + " requested a " + data.request + " change."}, ${user.id}, ${data.request}
        FROM (SELECT id AS manager FROM accounts WHERE 'user_management' = ANY(permissions)
          UNION SELECT ${owner}::bigint) managers WHERE manager <> ${user.id}`;
      await notify(user.id, "You requested a " + data.request + " change.", tx);
      await audit(tx, user, "change_request", data);
    });
  } else {
    if (data.setting === "alerts" && !can(user, "audit_log")) return reply(403);
    await sql`INSERT INTO preferences (account, ${sql(data.setting)}) VALUES (${user.id}, ${data.value})
      ON CONFLICT (account) DO UPDATE SET ${sql(data.setting)} = ${data.value}`;
    await audit(sql, user, "settings_update", data);
  }
  return reply(200);
};
