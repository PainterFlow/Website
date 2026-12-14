import { embeddedMedia, findPost } from "../../../server/posts";
import { limited } from "../../../server/limit";
import type { APIRoute } from "astro";
import { get } from "@vercel/blob";
import { localUploads, mime } from "../../../server/media";
import { editor, origin, privateHeaders } from "../../../server/auth";
import { db } from "../../../server/db";

export const prerender = false;
export const GET: APIRoute = async ({ params, cookies, request }) => {
  const blocked = await limited(request, "media");
  if (blocked) return blocked;
  const missing = () => new Response(null, { status: 404, headers: privateHeaders });
  if (!params.id?.match(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/)) return missing();
  const [post] = await db()`SELECT privat, embedded, slug FROM attachments JOIN posts ON post_slug = slug
    WHERE attachments.id = ${params.id}`;
  if (!post) return missing();
  let visible = !post.privat && post.embedded;
  if (!post.privat && post.embedded === null) {
    const legacy = await findPost(post.slug, false);
    if (!legacy) return missing();
    const ids = embeddedMedia(legacy.html);
    visible = ids.includes(params.id);
    await db()`UPDATE attachments a SET embedded = (a.id = ANY(${ids}::uuid[]))
      FROM posts p WHERE p.slug = a.post_slug AND p.slug = ${legacy.slug}
      AND p.revision = ${legacy.revision} AND a.embedded IS NULL`;
  }
  if (!visible && !await editor(cookies)) return missing();
  const headers = new Headers(privateHeaders);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  if (visible) {
    // IDs are immutable. Recheck visibility before every browser cache hit.
    const tag = '"' + params.id + '"';
    headers.set("Cache-Control", "private, no-cache, must-revalidate");
    headers.set("ETag", tag);
    if (request.headers.get("if-none-match") === tag)
      return new Response(null, { status: 304, headers });
  }
  if (localUploads) {
    const blob = localUploads.get(params.id);
    return blob ? new Response(blob, { headers }) : missing();
  }
  const range = request.headers.get("range");
  const file = await get("posts/" + params.id, {
    access: "private", useCache: true, headers: range ? { Range: range } : {},
  });
  if (!file?.stream || !/^(image\/(jpeg|png|gif|webp|avif)|video\/(mp4|webm))$/.test(file.blob.contentType))
    return missing();
  headers.set("Content-Type", file.blob.contentType);
  for (const key of ["content-range", "content-length", "accept-ranges"]) {
    const value = file.headers.get(key);
    if (value) headers.set(key, value);
  }
  return new Response(file.stream, { headers, status: headers.has("content-range") ? 206 : 200 });
};

export const PUT: APIRoute = async ({ params, cookies, request }) => {
  if (!localUploads || request.headers.get("origin") !== origin || !await editor(cookies))
    return new Response(null, { status: 403 });
  const id = params.id;
  if (!id || localUploads.has(id) || !mime.safeParse(request.headers.get("content-type")).success)
    return new Response(null, { status: 400 });
  const blob = await request.blob();
  if (blob.size > 100 * 1024 ** 2) return new Response(null, { status: 413 });
  localUploads.set(id, blob);
  return new Response(null, { status: 204 });
};
