import { randomBytes } from "node:crypto";
import type { APIRoute } from "astro";
import { hash, origin, privateHeaders } from "../../server/auth";
import { db } from "../../server/db";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const fail = () => new Response("This download link is invalid, expired or already used.",
    { status: 400, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return fail();
  const token = (await request.json().catch(() => null))?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return fail();

  const codes = await db().begin(async tx => {
    const [link] = await tx`DELETE FROM backup_downloads WHERE token_hash = ${hash(token)}
      AND expires_at > now() RETURNING account::text`;
    if (!link) return null;
    const values = Array.from({ length: 8 }, () => randomBytes(16).toString("hex"));
    await tx`INSERT INTO backup_codes ${tx(values.map(code => ({ account: link.account, code_hash: hash(code) })))}`;
    return values;
  });
  if (!codes) return fail();
  const file = codes.map(code => code.match(/.{8}/g)!.join("-")).join("\r\n") + "\r\n";
  return new Response(file, { headers: {
    ...privateHeaders,
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Disposition": 'attachment; filename="PainterFlow11-backup-codes.txt"',
  } });
};
