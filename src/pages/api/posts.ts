import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { localUploads, mime } from "../../server/media";
import { head } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { editor, origin, privateHeaders } from "../../server/auth";
import { db } from "../../server/db";
import { renderBody } from "../../server/posts";

export const prerender = false;

const attachment = z.object({
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/),
  id: z.string().uuid(), alt: z.string().trim().min(1).max(500), mime,
});
const content = z.object({ body: z.string().max(250000), media: z.array(attachment).max(50) });
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload"), mime }),
  content.extend({ action: z.literal("preview") }),
  content.extend({
    action: z.literal("save"), title: z.string().trim().min(1).max(200),
    summary: z.string().max(2000), privat: z.boolean(),
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/).optional(),
    revision: z.number().int().positive().optional(),
  }),
]);

export const POST: APIRoute = async ({ cookies, request }) => {
  const reply = (data: object, status = 200) => Response.json(data, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply({ error: "Invalid origin." }, 403);
  const user = await editor(cookies);
  if (!user) return reply({ error: "Sign in again in another tab, then retry." }, 401);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Check the post fields and attachment details." }, 400);
  const data = parsed.data;
  if (data.action === "upload") {
    const id = crypto.randomUUID();
    if (localUploads) return reply({ id, local: true });
    const token = await generateClientTokenFromReadWriteToken({
      pathname: "posts/" + id, allowedContentTypes: [data.mime], maximumSizeInBytes: 100 * 1024 ** 2,
      validUntil: Date.now() + 900000, addRandomSuffix: false, allowOverwrite: false,
    });
    return reply({ id, token });
  }
  if (data.action === "preview") return reply({ html: renderBody(data.body, data.media) });

  const base = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-|-$/g, "");
  const slug = data.slug ?? (base && base !== "drafts" ? base : "post");
  const sql = db();
  const existing = data.slug ? await sql`SELECT id FROM attachments WHERE post_slug = ${slug}` : [];
  const added = data.media.filter(file => !existing.some(row => row.id === file.id));
  for (const file of added) {
    const type = localUploads ? localUploads.get(file.id)?.type : (await head("posts/" + file.id)).contentType;
    if (type !== file.mime) return reply({ error: "Invalid file type." }, 400);
  }

  try {
    const saved = await sql.begin(async tx => {
      const [row] = data.slug
        ? await tx`UPDATE posts SET title = ${data.title}, summary = ${data.summary}, body = ${data.body},
            privat = ${data.privat}, updated_at = now(), revision = revision + 1,
            published_at = CASE WHEN ${data.privat} THEN published_at ELSE coalesce(published_at, now()) END
            WHERE slug = ${slug} AND revision = ${data.revision ?? 0} RETURNING slug, revision`
        : await tx`INSERT INTO posts (slug, author_id, title, summary, body, privat, published_at)
            VALUES (${slug}, ${user}, ${data.title}, ${data.summary}, ${data.body}, ${data.privat},
              CASE WHEN ${data.privat} THEN NULL ELSE now() END) RETURNING slug, revision`;
      if (!row) return null;
      for (const file of added) {
        await tx`INSERT INTO attachments (id, post_slug, name, alt, mime)
          VALUES (${file.id}, ${slug}, ${file.name}, ${file.alt}, ${file.mime})`;
      }
      return row;
    });
    return saved ? reply(saved) : reply({ error: "This post changed. Copy your edits before reloading." }, 409);
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "23505") throw error;
    return reply({ error: "That post URL or attachment name is taken. Choose another." }, 409);
  }
};
