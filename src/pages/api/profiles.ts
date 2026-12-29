import type { APIRoute } from "astro";
import { activeProfiles } from "../../server/mentions";
import { limited } from "../../server/limit";

export const prerender = false;
export const GET: APIRoute = async ({ request, cookies }) =>
  await limited(request, "read") ?? Response.json([...await activeProfiles(request, cookies)], {
    headers: { "Cache-Control": "no-store" },
  });
