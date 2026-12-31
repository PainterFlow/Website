import { isLongPost } from "../../markdown/post-length";
import { dangerouslyDeleteByTag, waitUntil } from "@vercel/functions";
import { optimizeImage } from "../../server/images.mjs";
import { notifyPost } from "../../server/push";
import type { APIRoute } from "astro";
import { z } from "astro/zod";
import { cleanExpiredUploads, localUploads, mime, validUpload } from "../../server/media";
import { limited } from "../../server/limit";
import { renderBody, renderSummary, type Attachment } from "../../markdown/post-body";
import { linkMentions } from "../../server/mentions";
import { displayText } from "../../markdown/tags.mjs";
import { excerpt } from "../../markdown/excerpt";
import { deploymentKey, findPost, postFileReferences, postMedia, slugPattern } from "../../server/posts";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { audit } from "../../server/audit";
import { emit } from "../../server/events";
import { can, canEdit, writer, editor, origin, privateHeaders } from "../../server/auth";
import { db, hasAlignment, hasLibrary, hasPostRedirects } from "../../server/db";

export const prerender = false;

async function purgeImages() {
  if (process.env.VERCEL) {
    await dangerouslyDeleteByTag("post-images").catch(() => console.warn("Image purge failed. Cache expires in 60 seconds."));
  }
}

const attachment = z.object({
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/),
  alt: z.string().trim().min(1).max(500),
});
// Outer blank lines are invisible but would count towards the long post limit.
const content = z.object({
  body: z.string().max(250000).transform(body => body.replace(/^(?:[ \t]*\r?\n)+/, "").trimEnd()),
});
const identity = z.object({
  slug: z.string().regex(slugPattern),
  revision: z.number().int().positive(),
  created: z.string().regex(/^\d{1,12}(?:\.\d{1,6})?$/),
});
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("upload"), mime, size: z.number().int().min(1).max(100 * 1024 ** 2) }),
  attachment.extend({ action: z.literal("register"), id: z.string().uuid(), mime,
    filename: z.string().min(1).max(255), poster: z.string().uuid().optional() }),
  attachment.extend({ action: z.literal("editFile"), id: z.string().uuid() }),
  z.object({ action: z.literal("deleteFile"), id: z.string().uuid() }),
  identity.extend({ action: z.literal("delete") }),
  content.extend({ action: z.literal("preview"), summary: z.string().trim().max(2000).default(""), slug: identity.shape.slug.optional() }),
  content.extend({
    action: z.literal("save"), title: z.string().trim().min(1).max(200),
    alignment: z.enum(["left", "center", "right"]).optional(),
    summary: z.string().trim().max(2000), privat: z.boolean(),
  }).extend(identity.partial().shape),
]);

function slugForTitle(title: string) {
  const base = title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-|-$/g, "");
  return base && base !== "drafts" ? base : "post-" + crypto.randomUUID().slice(0, 8);
}

// Preview has no scheduled cleanup. A storage outage must not block new edits.
async function cleanPreviewUploads() {
  try {
    await cleanExpiredUploads(20);
  } catch {
    console.warn("Preview upload cleanup deferred.");
  }
}

export const POST: APIRoute = context => handlePost(context);
export async function handlePost({ cookies, request }: Pick<Parameters<APIRoute>[0], "cookies" | "request">) {
  const reply = (data: object, status = 200) => Response.json(data, { status, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return reply({ error: "Invalid origin." }, 403);
  const blocked = await limited(request, "write");
  if (blocked) return blocked;
  const user = await editor(cookies);
  if (!user) return reply({ error: "Sign in again in another tab, then retry." }, 401);
  if (!writer(user)) return reply({ error: "Access denied." }, 403);
  const manage = can(user, "post_management");
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Check the post fields and attachment details." }, 400);
  const data = parsed.data;
  const quota = await limited(request, data.action === "save" ? data.slug ? "edit" : "create"
    : data.action === "preview" ? "preview" : data.action === "delete" ? "remove" : "media", user);
  if (quota) return quota;
  const filesDenied = () => reply({ error: "Only admins can add or change post files." }, 403);
  if (!user.admin && data.action !== "save" && data.action !== "preview" && data.action !== "delete")
    return filesDenied();
  if (!await hasLibrary()) return reply({ error: "Apply database migration 004 before editing posts." }, 503);
  if (data.action === "delete") {
    const deleted = await db().begin(async tx => {
      const [post] = await tx`SELECT slug, title, summary, body, alignment, privat, revision, author_id::text, extract(epoch FROM created_at)::text AS created FROM posts WHERE slug = ${data.slug} AND (author_id = ${user.id} OR ${manage})
        AND revision = ${data.revision} AND extract(epoch FROM created_at) = ${data.created}::numeric
        FOR UPDATE`;
      if (!post) return false;
      await tx`DELETE FROM posts WHERE slug = ${data.slug}`;
      await audit(tx, user, post.privat ? "draft_deletion" : "post_deletion", { before: post });
      return post.privat ? "draft.deleted" : "post.deleted";
    });
    if (deleted) {
      emit(deleted, user.id, data.slug);
      await purgeImages();
    }
    return deleted ? reply({ deleted: true }) : reply({ error: "This post changed or was deleted. Reload before trying again." }, 409);
  }
  if (data.action === "upload") {
    const id = crypto.randomUUID();
    let token: string | undefined;
    if (!localUploads) {
      if (!process.env.BLOB_READ_WRITE_TOKEN)
        return reply({ error: "Private file storage is not connected to this deployment." }, 503);
      try {
        token = await generateClientTokenFromReadWriteToken({
          pathname: "posts/" + id, allowedContentTypes: [data.mime], maximumSizeInBytes: data.size,
          validUntil: Date.now() + 900000, addRandomSuffix: false, allowOverwrite: false,
        });
      } catch {
        return reply({ error: "Storage could not authorize this upload. Check the Blob connection." }, 503);
      }
    }
    await db()`INSERT INTO pending_uploads (id, owner_id) VALUES (${id}, ${user.id})`;
    if (process.env.VERCEL_ENV === "preview") await cleanPreviewUploads();
    emit("media.reserved", user.id, id);
    return reply(localUploads ? { id, local: true } : { id, token });
  }

  const sql = db();
  const expired = new Error("Upload expired");
  try {
    if (data.action === "deleteFile") {
      const removed = await sql.begin(async tx => {
        const [file] = await tx`DELETE FROM media_files WHERE id = ${data.id} RETURNING id, poster, webp`;
        if (!file) return false;
        const deleted = [file.id, file.poster, file.webp].filter(Boolean).map(id => ({ id, expires_at: new Date(0) }));
        await tx`INSERT INTO pending_uploads ${tx(deleted, "id", "expires_at")}`;
        return true;
      });
      if (removed) emit("media.deleted", user.id, data.id);
      if (removed && process.env.VERCEL_ENV === "preview") await cleanPreviewUploads();
      return removed ? reply({ removed }) : reply({ error: "File no longer exists." }, 404);
    }
    if (data.action === "register" || data.action === "editFile") {
      if (postMedia.some(([key]) => key === data.name))
        return reply({ error: "That handle belongs to the Markdown registry." }, 409);
      const [alias] = await sql`SELECT 1 FROM post_media WHERE name = ${data.name} AND id <> ${data.id} LIMIT 1`;
      if (alias && data.action === "register") return reply({ error: "A saved post uses this handle for another file." }, 409);
      if (data.action === "editFile") {
        if (alias) {
          const [current] = await sql`SELECT name FROM media_files WHERE id = ${data.id}`;
          if (current?.name !== data.name) return reply({ error: "That handle is in use." }, 409);
        }
        const [file] = await sql`UPDATE media_files SET name = ${data.name}, alt = ${data.alt}
          WHERE id = ${data.id} RETURNING id`;
        if (file) emit("media.edited", user.id, data.id);
        return file ? reply(file) : reply({ error: "File no longer exists." }, 404);
      }
      const ids = data.poster ? [data.id, data.poster] : [data.id];
      const pending = await sql`SELECT id FROM pending_uploads WHERE owner_id = ${user.id} AND id IN ${sql(ids)} AND expires_at > now()`;
      if (pending.length !== ids.length) throw expired;
      try {
        if (!await validUpload(data.id, data.mime) ||
            (data.poster && (!data.mime.startsWith("video/") || !await validUpload(data.poster, "image/jpeg"))))
          return reply({ error: "The uploaded file does not match its type." }, 400);
      } catch {
        return reply({ error: "Could not verify the upload with storage. Please retry." }, 502);
      }
      await sql.begin(async tx => {
        const claimed = await tx`DELETE FROM pending_uploads WHERE owner_id = ${user.id} AND id IN ${tx(ids)}
          AND expires_at > clock_timestamp() RETURNING id`;
        if (claimed.length !== ids.length) throw expired;
        await tx`INSERT INTO media_files (id, name, alt, mime, filename, poster, owner_id)
          VALUES (${data.id}, ${data.name}, ${data.alt}, ${data.mime}, ${data.filename}, ${data.poster ?? null}, ${user.id})`;
      });
      await optimizeImage(sql, data, localUploads).catch(() => console.warn("Using original upload until image optimization succeeds."));
      emit("media.created", user.id, data.id);
      return reply({ id: data.id });
    }
    const names = [...new Set(Array.from(data.body.matchAll(/@(?!u:)([a-zA-Z0-9][a-zA-Z0-9_-]{0,63})/g), m => m[1]))];
    if (names.length > 1000) return reply({ error: "Too many attachment handles." }, 400);
    // Existing post aliases take priority over new library names.
    const media = names.length ? await sql<(Attachment & { linked: boolean })[]>`
      SELECT id, name, alt, mime, false AS linked FROM media_files WHERE name IN ${sql(names)}
      UNION ALL
      SELECT id, a.name, f.alt, f.mime, true AS linked FROM post_media a JOIN media_files f USING (id)
        JOIN posts p ON p.slug = a.post_slug
        WHERE (p.author_id = ${user.id} OR ${manage}) AND a.post_slug = ${data.slug ?? ""} AND a.name IN ${sql(names)} ORDER BY linked` : [];
    const used = new Set<Attachment>();
    const html = renderBody(data.body, media, postMedia, used);
    if (!user.admin) {
      if (media.some(file => !file.linked && used.has(file))) return filesDenied();
      const current = data.slug ? await findPost(data.slug, "editor") : undefined;
      if (data.slug && (!current || !canEdit(user, current.author_id) ||
          (data.action === "save" && (current.revision !== data.revision || current.created !== data.created))))
        return reply({ error: "Post unavailable." }, 409);
      const before = current ? postFileReferences(current.html, current.summary) : [];
      const after = postFileReferences(html, data.summary);
      if (before.length !== after.length || before.some((file, i) => file !== after[i])) return filesDenied();
      if (current?.privat && current.media.length && data.action === "save" && !data.privat)
        return reply({ error: "Only admins can publish drafts with private files." }, 403);
    }
    if (used.size > 50) return reply({ error: "A post can reference up to 50 files." }, 400);
    if (data.action === "preview") {
      await audit(sql, user, "post_preview", { slug: data.slug });
      return reply({
        html: await linkMentions(html, request, cookies),
        summary: await linkMentions(renderSummary(data.summary), request, cookies),
      });
    }
    const requestedSlug = slugForTitle(displayText(data.title));
    const writeAlignment = data.alignment !== undefined && await hasAlignment();
    if (!writeAlignment && data.alignment && data.alignment !== "left") {
      return reply({ error: "Apply database migration 006 before saving centered or right-aligned posts." }, 503);
    }
    const redirectsReady = await hasPostRedirects();
    const deployment = deploymentKey();
    const preview = isLongPost(data.body) ? excerpt(html, "", true) : "";
    const saved = await sql.begin(async tx => {
      let current: { slug: string; title: string; published_at: Date | null } | undefined;
      if (data.slug) {
        const [existing] = await tx<{ slug: string; title: string; published_at: Date | null }[]>`
          SELECT slug, title, published_at, summary, body, alignment, privat, revision, author_id::text, extract(epoch FROM created_at)::text AS created FROM posts WHERE slug = ${data.slug} AND (author_id = ${user.id} OR ${manage})
            AND revision = ${data.revision ?? 0} AND extract(epoch FROM created_at) = ${data.created ?? null}::numeric
          FOR UPDATE`;
        if (!existing) return null;
        current = existing;
      }
      const slug = current?.title === data.title ? current.slug : requestedSlug;
      if (current && slug !== current.slug && !redirectsReady) return "redirectsMissing" as const;
      if (redirectsReady && slug !== current?.slug) {
        const [reserved] = await tx<{ target_slug: string }[]>`
          SELECT target_slug FROM post_redirects
          WHERE source_slug = ${slug} AND expires_at > now() AND deployment = ${deployment}`;
        if (reserved && reserved.target_slug !== current?.slug) return "taken" as const;
        await tx`DELETE FROM post_redirects WHERE source_slug = ${slug}`;
      }
      const [row] = data.slug
        ? await tx`UPDATE posts SET slug = ${slug}, title = ${data.title}, summary = ${data.summary}, body = ${data.body}, preview = ${preview},
            ${writeAlignment ? tx`alignment = ${data.alignment!},` : tx``}
            privat = ${data.privat}, updated_at = now(), revision = revision + 1,
            published_at = CASE WHEN ${data.privat} THEN published_at ELSE coalesce(published_at, now()) END
            WHERE slug = ${current!.slug} AND revision = ${data.revision ?? 0} AND extract(epoch FROM created_at) = ${data.created ?? null}::numeric RETURNING slug, revision`
        : await tx`INSERT INTO posts (slug, author_id, title, summary, body, preview, privat, ${writeAlignment ? tx`alignment,` : tx``} published_at)
            VALUES (${slug}, ${user.id}, ${data.title}, ${data.summary}, ${data.body}, ${preview}, ${data.privat},
              ${writeAlignment ? tx`${data.alignment!},` : tx``}
              CASE WHEN ${data.privat} THEN NULL ELSE now() END) RETURNING slug, revision`;
      if (!row) return null;
      if (current && slug !== current.slug) {
        await tx`INSERT INTO post_redirects (source_slug, target_slug, deployment, expires_at)
          VALUES (${current.slug}, ${slug}, ${deployment}, now() + interval '7 days')
          ON CONFLICT (source_slug) DO UPDATE SET target_slug = excluded.target_slug, deployment = excluded.deployment,
            created_at = now(), expires_at = excluded.expires_at`;
      }
      // Text edits preserve the existing links, including across slug changes.
      if (user.admin) await tx`DELETE FROM post_media WHERE post_slug = ${slug}`;
      if (user.admin && used.size) {
        const links = [...used].map(({ id, name }) => ({ id, name, post_slug: slug, embedded: true }));
        await tx`INSERT INTO post_media ${tx(links, "id", "name", "post_slug", "embedded")}`;
      }
      if (!user.admin) {
        const [after] = await tx`SELECT slug, title, summary, body, alignment, privat, revision,
          author_id::text, extract(epoch FROM created_at)::text AS created FROM posts WHERE slug = ${slug}`;
        await audit(tx, user, (data.privat ? "draft" : "post") + (current ? "_edit" : "_creation"), { before: current, after });
      }
      return { row, firstPublication: !data.privat && !current?.published_at };
    });
    if (saved === "redirectsMissing") return reply({ error: "Apply database migration 005 before renaming posts." }, 503);
    if (saved === "taken") return reply({ error: "That post URL is reserved by a redirect. Choose another." }, 409);
    if (saved) {
      const kind = data.privat ? "draft" : "post";
      emit(kind + (data.slug ? ".edited" : ".created"), user.id, saved.row.slug);
      emit(kind + ".saved", user.id, saved.row.slug);
    }
    if (saved && data.slug) await purgeImages();
    if (saved?.firstPublication) {
      emit("post.published", user.id, saved.row.slug);
      waitUntil(notifyPost(saved.row.slug, displayText(data.title)).catch(() => console.warn("Post notifications failed.")));
    }
    return saved ? reply(saved.row) : reply({ error: "This post changed. Copy your edits before reloading." }, 409);
  } catch (error) {
    if (error === expired) return reply({ error: "Upload expired. Reattach the file." }, 409);
    if (error instanceof Error && "code" in error && error.code === "23503")
      return reply({ error: "A post or draft still references this file, or the file was removed. Reload and retry." }, 409);
    if (!(error instanceof Error) || !("code" in error) || error.code !== "23505") throw error;
    return reply({ error: "That post URL or attachment name is taken. Choose another." }, 409);
  }
};
