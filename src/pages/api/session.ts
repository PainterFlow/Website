import { avatar } from "../../socials";
import { limited } from "../../server/limit";
import type { APIRoute } from "astro";
import { db } from "../../server/db";
import { emit } from "../../server/events";
import { audit } from "../../server/audit";
import { editor, hash, origin, privateHeaders } from "../../server/auth";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, request }) => {
  const blocked = await limited(request, "session");
  if (blocked) return blocked;
  const user = await editor(cookies);
  const token = cookies.get("editor")?.value;
  const [notice] = !user && token ? await db()`SELECT username FROM rename_notices
    WHERE token_hash = ${hash(token)} AND expires_at > now()` : [];
  return Response.json({ signedIn: !!user, switched: !!user?.switched, profile: user && avatar(user.username).href, dashboard: !!user, renamed: notice?.username }, { headers: privateHeaders });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  const blocked = await limited(request, "write");
  if (blocked) return blocked;
  const user = await editor(cookies);
  if (!user) return new Response(null, { status: 403 });
  const data = await request.formData().catch(() => null);
  const id = data?.get("session");
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return new Response(null, { status: 400 });

  const current = hash(cookies.get("editor")!.value);
  const removed = await db()`DELETE FROM editor_sessions WHERE github_id = ${user.id} AND switched_from IS NULL AND token_hash <> ${current}
    AND encode(sha256(convert_to(token_hash, 'UTF8')), 'hex') = ${id}`;
  if (removed.count) {
    await audit(db(), user, "session_revoked");
    emit("session.revoked", user.id);
  }
  return new Response(null, { status: 303, headers: { ...privateHeaders, Location: "/dashboard/settings" } });
};
