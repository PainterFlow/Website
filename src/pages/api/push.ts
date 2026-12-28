import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { editor, hash, origin } from "../../server/auth";
import { db } from "../../server/db";
import { limited } from "../../server/limit";
import { vapid } from "../../server/push";

export const prerender = false;

// Only send to browser push providers, never arbitrary subscriber URLs.
const subscription = z.object({
  endpoint: z.string().max(2000).url().refine(value => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/.test(url.hostname);
  }),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  }),
});

export const POST: APIRoute = async ({ request, cookies, url }) => {
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  if (!vapid) return new Response(null, { status: 503 });
  const blocked = await limited(request, "push");
  if (blocked) return blocked;
  const parsed = subscription.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { endpoint, keys } = parsed.data;
  if (url.searchParams.has("dashboard")) {
    if (!await editor(cookies)) return new Response(null, { status: 403 });
    const token = hash(cookies.get("editor")!.value);
    await db().begin(async tx => {
      await tx`DELETE FROM dashboard_push WHERE token_hash = ${token} OR (endpoint = ${endpoint} AND auth = ${keys.auth})`;
      if (request.method !== "DELETE") await tx`INSERT INTO dashboard_push VALUES (${token}, ${endpoint}, ${keys.p256dh}, ${keys.auth})
        ON CONFLICT DO NOTHING`;
    });
    return new Response(null, { status: 204 });
  }
  if (request.method === "DELETE") {
    await db()`DELETE FROM post_push WHERE origin = ${origin} AND endpoint = ${endpoint} AND auth = ${keys.auth}`;
    return new Response(null, { status: 204 });
  }
  await db()`INSERT INTO post_push (origin, endpoint, p256dh, auth)
    VALUES (${origin}, ${endpoint}, ${keys.p256dh}, ${keys.auth})
    ON CONFLICT (origin, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`;
  return new Response(null, { status: 204 });
};

export const DELETE = POST;
