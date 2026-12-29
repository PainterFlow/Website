import { sharedLimits } from "../../server/limit";
import type { APIRoute } from "astro";
import { db, hasPasskeys, hasPostRedirects } from "../../server/db";
import { cleanExpiredUploads } from "../../server/media";

export const prerender = false;
export const GET: APIRoute = async ({ request }) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 403 });

  const sql = db();
  await sql`DELETE FROM editor_sessions WHERE expires_at <= now()`;
  await sql`DELETE FROM rename_notices WHERE expires_at <= now()`;
  await sql`DELETE FROM login_attempts WHERE expires_at <= now()`;
  if (await hasPasskeys()) {
    await sql`DELETE FROM passkey_challenges WHERE expires_at <= now()`;
    await sql`DELETE FROM email_verifications WHERE expires_at <= now()`;
    await sql`DELETE FROM backup_downloads WHERE expires_at <= now()`;
  }
  if (await sharedLimits()) await sql`DELETE FROM request_limits WHERE minute < floor(extract(epoch FROM now()) / 60) - 1`;
  if (await hasPostRedirects()) await sql`DELETE FROM post_redirects WHERE expires_at <= now()`;
  await cleanExpiredUploads(500);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
};
