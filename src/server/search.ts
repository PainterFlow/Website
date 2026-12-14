import type { AstroGlobal } from "astro";
import { limited } from "./limit";
import { editor } from "./auth";

export async function postSearch({ request, url, cookies, response }: Pick<AstroGlobal, "request" | "url" | "cookies" | "response">) {
  const blocked = await limited(request, "read");
  if (blocked) return blocked;
  response.headers.set("Cache-Control", "no-store");
  const query = url.searchParams.get("q")?.trim() ?? "";
  if (query.length > 200 || query.split(/\s+/).length > 12 || query.includes("\0"))
    return new Response("Search accepts up to 12 words and 200 characters.", { status: 400 });
  const canEdit = Boolean(process.env.DATABASE_URL && await editor(cookies));
  if (!process.env.DATABASE_URL) response.status = 503;
  return { query, canEdit, before: url.searchParams.get("before") };
}
