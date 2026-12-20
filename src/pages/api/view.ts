import type { APIRoute } from "astro";
import { db, hasTraffic } from "../../server/db";
import { hasHourlyTraffic } from "../../server/traffic";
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
      const sql = db();
      if (await hasHourlyTraffic()) {
        const code = process.env.VERCEL === "1" && !bot ? request.headers.get("x-vercel-ip-country") : null;
        const country = code && /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : "";
        await sql`WITH counted AS (
          UPDATE site_traffic SET hits = hits + 1 WHERE bot = ${bot} RETURNING bot
        )
        INSERT INTO hourly_traffic (hour_utc, bot, country, hits)
        SELECT date_trunc('hour', now() AT TIME ZONE 'UTC'), bot, ${country}, 1 FROM counted
        ON CONFLICT (hour_utc, bot, country) DO UPDATE SET hits = hourly_traffic.hits + 1`;
      } else {
        await sql`UPDATE site_traffic SET hits = hits + 1 WHERE bot = ${bot}`;
      }
    }
  }
  return new Response(pixel, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
};
