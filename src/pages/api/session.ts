import { limited } from "../../server/limit";
import type { APIRoute } from "astro";
import { db } from "../../server/db";
import { editor, hash, origin, privateHeaders } from "../../server/auth";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, request }) =>
  await limited(request, "session") ??
  Response.json({ signedIn: Boolean(await editor(cookies)) }, { headers: privateHeaders });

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
  await db()`DELETE FROM editor_sessions WHERE github_id = ${user} AND token_hash <> ${current}
    AND encode(sha256(convert_to(token_hash, 'UTF8')), 'hex') = ${id}`;
  return new Response(null, { status: 303, headers: { ...privateHeaders, Location: "/dashboard/" } });
};
