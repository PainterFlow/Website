import type { APIRoute } from "astro";
import { editor, privateHeaders } from "../../server/auth";
import { db } from "../../server/db";
import { limited } from "../../server/limit";

export const prerender = false;
export const GET: APIRoute = async ({ cookies, request, url }) => {
  const blocked = await limited(request, "read");
  if (blocked) return blocked;
  if (!await editor(cookies)) return new Response(null, { status: 403, headers: privateHeaders });
  const offset = Number(url.searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) return new Response(null, { status: 400 });
  const rows = await db()`SELECT slug, title, privat FROM posts
    ORDER BY privat DESC, updated_at DESC, slug LIMIT 31 OFFSET ${offset}`;
  return Response.json({ posts: rows.slice(0, 30), more: rows.length > 30 }, { headers: privateHeaders });
};
