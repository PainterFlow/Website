import { embeddedMedia, findPost } from "../../../server/posts";
import { limited } from "../../../server/limit";
import type { APIRoute } from "astro";
import { get } from "@vercel/blob";
import { localUploads, mime } from "../../../server/media";
import { editor, can, canEdit, origin, privateHeaders } from "../../../server/auth";
import { db, hasLibrary } from "../../../server/db";

export const prerender = false;
export const GET: APIRoute = async ({ params, cookies, request }) => {
  const blocked = await limited(request, "media");
  if (blocked) return blocked;
  const missing = () => new Response(null, { status: 404, headers: privateHeaders });
  if (!params.id?.match(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/)) return missing();
  const [fileInfo] = await hasLibrary() ? await db()`SELECT f.id, f.owner_id::text, f.filename, f.mime, f.webp, f.poster = ${params.id} AS poster_request,
    EXISTS (SELECT 1 FROM post_media a JOIN posts p ON p.slug = a.post_slug
      WHERE a.id = f.id AND a.embedded AND NOT p.privat) AS visible,
    (SELECT post_slug FROM post_media WHERE id = f.id AND embedded IS NULL LIMIT 1) AS legacy
    FROM media_files f WHERE f.id = ${params.id} OR f.poster = ${params.id}`
    : await db()`SELECT id, mime, NOT privat AND embedded AS visible,
        CASE WHEN embedded IS NULL THEN post_slug END AS legacy
      FROM attachments JOIN posts ON post_slug = slug WHERE id = ${params.id}`;
  if (!fileInfo) return missing();
  let visible = fileInfo.visible;
  if (!visible && fileInfo.legacy) {
    const legacy = await findPost(fileInfo.legacy, false);
    if (legacy) visible = embeddedMedia(legacy.html).includes(fileInfo.id);
  }
  if (!visible && !canEdit(await editor(cookies), fileInfo.owner_id)) return missing();
  const headers = new Headers(privateHeaders);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  const image = fileInfo.poster_request || fileInfo.mime.startsWith("image/");
  const webp = image && new URL(request.url).searchParams.has("webp") && fileInfo.webp;
  const source = webp || params.id;
  const type = webp ? "image/webp" : fileInfo.poster_request ? "image/jpeg" : fileInfo.mime;
  if (!mime.safeParse(type).success) return missing();
  headers.set("Content-Type", type);
  if (type === "application/octet-stream") {
    const name = (fileInfo.filename ?? "download").replace(/[\\/\x00-\x1f\x7f]/g, "_");
    headers.set("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(name).replaceAll("'", "%27"));
  }
  if (visible) {
    const tag = '"' + source + '"';
    if (image && !request.headers.has("range")) {
      headers.set("Cache-Control", "public, max-age=0, must-revalidate");
      headers.set("Vercel-CDN-Cache-Control", "public, max-age=60, must-revalidate");
      headers.set("Vercel-Cache-Tag", "post-images");
    } else headers.set("Cache-Control", "private, no-cache, must-revalidate");
    headers.set("ETag", tag);
    if (request.headers.get("if-none-match") === tag)
      return new Response(null, { status: 304, headers });
  }
  if (localUploads) {
    const blob = localUploads.get(source);
    return blob ? new Response(blob, { headers }) : missing();
  }
  const range = request.headers.get("range");
  const file = await get("posts/" + source, {
    access: "private", useCache: true, headers: range ? { Range: range } : {},
  });
  if (!file?.stream || file.blob.contentType !== type) {
    await file?.stream?.cancel();
    return missing();
  }
  for (const key of ["content-range", "content-length", "accept-ranges"]) {
    const value = file.headers.get(key);
    if (value) headers.set(key, value);
  }
  return new Response(file.stream, { headers, status: headers.has("content-range") ? 206 : 200 });
};

export const PUT: APIRoute = async ({ params, cookies, request }) => {
  const user = await editor(cookies);
  if (!localUploads || request.headers.get("origin") !== origin || !user ||
      !(can(user, "post_creation") || can(user, "post_management")))
    return new Response(null, { status: 403 });
  const id = params.id;
  if (!id || localUploads.has(id) || !mime.safeParse(request.headers.get("content-type")).success)
    return new Response(null, { status: 400 });
  const [pending] = await db()`SELECT 1 FROM pending_uploads WHERE id::text = ${id} AND owner_id = ${user.id}`;
  if (!pending) return new Response(null, { status: 403 });
  const blob = await request.blob();
  if (blob.size > 100 * 1024 ** 2) return new Response(null, { status: 413 });
  localUploads.set(id, blob);
  return new Response(null, { status: 204 });
};
