import type { APIRoute } from "astro";
import { editor, can, writer, privateHeaders } from "../../server/auth";
import { db, hasLibrary } from "../../server/db";
import { limited } from "../../server/limit";

export const prerender = false;
export const GET: APIRoute = async ({ cookies, request, url }) => {
  const blocked = await limited(request, "read");
  if (blocked) return blocked;
  const user = await editor(cookies);
  if (!user || !writer(user)) return new Response(null, { status: 403, headers: privateHeaders });
  if (!await hasLibrary()) return new Response(null, { status: 503, headers: privateHeaders });
  const offset = Number(url.searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) return new Response(null, { status: 400 });
  const search = (url.searchParams.get("q") ?? "").trim().replace(/^@/, "").slice(0, 255);
  const sql = db();
  const files = await sql`SELECT id, name, alt, mime FROM media_files WHERE (owner_id = ${user.id} OR ${can(user, "post_management")})
    ${search ? sql`AND (name || ' ' || alt) ILIKE ${"%" + search.replace(/[!%_]/g, "!$&") + "%"} ESCAPE '!'` : sql``}
    ORDER BY created_at DESC, name LIMIT 31 OFFSET ${offset}`;
  return Response.json({ files: files.slice(0, 30), more: files.length > 30 }, { headers: privateHeaders });
};
