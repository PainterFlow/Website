import { sharedLimits } from "../../server/limit";
import type { APIRoute } from "astro";
import { del } from "@vercel/blob";
import { db } from "../../server/db";
import { localUploads } from "../../server/media";

export const prerender = false;
export const GET: APIRoute = async ({ request }) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 403 });

  const sql = db();
  await sql`DELETE FROM editor_sessions WHERE expires_at <= now()`;
  if (await sharedLimits()) await sql`DELETE FROM request_limits WHERE minute < floor(extract(epoch FROM now()) / 60) - 1`;
  // Expired reservations cannot be consumed by saves. Keep them for retry if Blob fails.
  const expired = await sql`SELECT id FROM pending_uploads
    WHERE expires_at <= now() ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED`;
  const ids = expired.map(row => row.id);
  if (ids.length) {
    if (localUploads) ids.forEach(id => localUploads.delete(id));
    else await del(ids.map(id => "posts/" + id));
    await sql`DELETE FROM pending_uploads WHERE id IN ${sql(ids)}`;
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
};
