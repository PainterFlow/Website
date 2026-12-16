import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { localUploads, mime, validUpload } from "../../server/media";
import { inBatches } from "../../batches";
import { limited } from "../../server/limit";
import { renderBody } from "../../markdown/post-body";
import { excerpt } from "../../markdown/excerpt";
import { embeddedMedia, postMedia } from "../../server/posts";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { editor, origin, privateHeaders } from "../../server/auth";
import { db } from "../../server/db";

export const prerender = false;

const attachment = z.object({
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/),
  id: z.string().uuid(), alt: z.string().trim().min(1).max(500), mime,
});
const content = z.object({ body: z.string().max(250000), media: z.array(attachment).max(50) });
const identity = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/),
  revision: z.number().int().positive(),
  created: z.string().regex(/^\d{1,12}(?:\.\d{1,6})?$/),
});
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload"), mime }),
  identity.extend({ action: z.literal("delete") }),
  content.extend({
    action: z.literal("save"), title: z.string().trim().min(1).max(200),
    summary: z.string().max(2000), privat: z.boolean(),
  }).extend(identity.partial().shape),
]);

export const POST: APIRoute = async ({ cookies, request }) => {
  const reply = (data: object, status = 200) => Response.json(data, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply({ error: "Invalid origin." }, 403);
  const blocked = await limited(request, "write");
  if (blocked) return blocked;
  const user = await editor(cookies);
  if (!user) return reply({ error: "Sign in again in another tab, then retry." }, 401);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Check the post fields and attachment details." }, 400);
  const data = parsed.data;
  if (data.action === "delete") {
    const deleted = await db().begin(async tx => {
      const [post] = await tx`SELECT slug FROM posts WHERE slug = ${data.slug}
        AND revision = ${data.revision} AND extract(epoch FROM created_at) = ${data.created}::numeric
        FOR UPDATE`;
      if (!post) return false;
      await tx`INSERT INTO pending_uploads (id) SELECT id FROM attachments WHERE post_slug = ${data.slug}`;
      await tx`DELETE FROM posts WHERE slug = ${data.slug}`;
      return true;
    });
    return deleted ? reply({ deleted }) : reply({ error: "This post changed or was deleted. Reload before trying again." }, 409);
  }
  if (data.action === "upload") {
    const id = crypto.randomUUID();
    await db()`INSERT INTO pending_uploads (id) VALUES (${id})`;
    if (localUploads) return reply({ id, local: true });
    const token = await generateClientTokenFromReadWriteToken({
      pathname: "posts/" + id, allowedContentTypes: [data.mime], maximumSizeInBytes: 100 * 1024 ** 2,
      validUntil: Date.now() + 900000, addRandomSuffix: false, allowOverwrite: false,
    });
    return reply({ id, token });
  }

  const base = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-|-$/g, "");
  const slug = data.slug ?? (base && base !== "drafts" ? base : "post");
  const sql = db();
  const existing = data.slug ? await sql`SELECT id, name, mime, alt FROM attachments WHERE post_slug = ${slug}` : [];
  for (const file of data.media) {
    const saved = existing.find(row => row.id === file.id);
    if (saved && (saved.name !== file.name || saved.mime !== file.mime || saved.alt !== file.alt))
      return reply({ error: "Remove and reattach the file to change its details." }, 400);
  }
  const added = data.media.filter(file => !existing.some(row => row.id === file.id));
  if (new Set(data.media.map(file => file.id)).size !== data.media.length)
    return reply({ error: "Duplicate attachment." }, 400);
  if (added.length) {
    const pending = await sql`SELECT id FROM pending_uploads
      WHERE id IN ${sql(added.map(file => file.id))} AND expires_at > now()`;
    if (pending.length !== added.length)
      return reply({ error: "Upload expired. Remove the attachment and upload it again." }, 400);
    let invalid = false;
    await inBatches(added, async file => {
      if (!await validUpload(file.id, file.mime)) invalid = true;
    });
    if (invalid) return reply({ error: "Check that each file matches its media type." }, 400);
  }
  const html = renderBody(data.body, data.media, postMedia);
  const preview = data.body.length > 500 ? excerpt(html) : "";
  const embedded = data.media.length ? embeddedMedia(html) : [];
  const expired = new Error("Upload expired");

  try {
    const saved = await sql.begin(async tx => {
      const [row] = data.slug
        ? await tx`UPDATE posts SET title = ${data.title}, summary = ${data.summary}, body = ${data.body}, preview = ${preview},
            privat = ${data.privat}, updated_at = now(), revision = revision + 1,
            published_at = CASE WHEN ${data.privat} THEN published_at ELSE coalesce(published_at, now()) END
            WHERE slug = ${slug} AND revision = ${data.revision ?? 0} AND extract(epoch FROM created_at) = ${data.created ?? null}::numeric RETURNING slug, revision`
        : await tx`INSERT INTO posts (slug, author_id, title, summary, body, preview, privat, published_at)
            VALUES (${slug}, ${user}, ${data.title}, ${data.summary}, ${data.body}, ${preview}, ${data.privat},
              CASE WHEN ${data.privat} THEN NULL ELSE now() END) RETURNING slug, revision`;
      if (!row) return null;
      const removed = existing.filter(row => !data.media.some(file => file.id === row.id));
      if (removed.length) {
        await tx`DELETE FROM attachments WHERE post_slug = ${slug} AND id IN ${tx(removed.map(row => row.id))}`;
        await tx`INSERT INTO pending_uploads ${tx(removed, "id")}`;
      }
      if (added.length) {
        const claimed = await tx`DELETE FROM pending_uploads
          WHERE id IN ${tx(added.map(file => file.id))} AND expires_at > clock_timestamp() RETURNING id`;
        if (claimed.length !== added.length) throw expired;
        const files = added.map(file => ({ ...file, post_slug: slug }));
        await tx`INSERT INTO attachments ${tx(files, "id", "post_slug", "name", "alt", "mime")}`;
      }
      if (data.media.length) {
        await tx`UPDATE attachments SET embedded = (id = ANY(${embedded}::uuid[]))
          WHERE post_slug = ${slug} AND embedded IS DISTINCT FROM (id = ANY(${embedded}::uuid[]))`;
      }
      return row;
    });
    return saved ? reply(saved) : reply({ error: "This post changed. Copy your edits before reloading." }, 409);
  } catch (error) {
    if (error === expired) return reply({ error: "Upload expired. Reattach the file." }, 409);
    if (!(error instanceof Error) || !("code" in error) || error.code !== "23505") throw error;
    return reply({ error: "That post URL or attachment name is taken. Choose another." }, 409);
  }
};
