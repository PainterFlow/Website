import type { AstroGlobal } from "astro";
import { limited } from "./limit";
import { can, editor } from "./auth";
import { slugPattern } from "./posts";

export async function postSearch({ request, url, cookies, response }: Pick<AstroGlobal, "request" | "url" | "cookies" | "response">) {
  const blocked = await limited(request, "read");
  if (blocked) return blocked;
  response.headers.set("Cache-Control", "no-store");
  const query = url.searchParams.get("q")?.trim() ?? "";
  if (query.length > 200 || query.split(/\s+/).length > 12 || query.includes("\0"))
    return new Response("Search accepts up to 12 words and 200 characters.", { status: 400 });
  const user = process.env.DATABASE_URL ? await editor(cookies) : undefined;
  const canEdit = can(user, "post_creation");
  if (!process.env.DATABASE_URL) response.status = 503;
  const before = url.searchParams.get("before");
  return { user, query, canEdit, before: before && slugPattern.test(before) ? before : null };
}
