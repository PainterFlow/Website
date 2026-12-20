import type { APIRoute } from "astro";
import { db, hasTraffic } from "../../server/db";
import { limited } from "../../server/limit";

export const prerender = false;
const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export const GET: APIRoute = async ({ request }) => {
  const site = request.headers.get("sec-fetch-site");
  if (process.env.DATABASE_URL && (!site || site === "same-origin") && request.method === "GET") {
    const blocked = await limited(request, "view");
    if (blocked) return blocked;
    if (await hasTraffic()) {
      const agent = request.headers.get("user-agent") ?? "";
      const bot = !agent || /bot|crawler|spider|slurp|facebookexternalhit|headless|preview|curl\/|wget\/|python-requests/i.test(agent);
      await db()`UPDATE site_traffic SET hits = hits + 1 WHERE bot = ${bot}`;
    }
  }
  return new Response(pixel, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
};
