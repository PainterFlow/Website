import type { APIRoute } from "astro";
import { get } from "@vercel/blob";
import { localUploads, mime } from "../../../server/media";
import { editor, origin, privateHeaders } from "../../../server/auth";
import { db } from "../../../server/db";

export const prerender = false;
export const GET: APIRoute = async ({ params, cookies, request }) => {
  const missing = () => new Response(null, { status: 404, headers: privateHeaders });
  if (!params.id?.match(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/)) return missing();
  const [post] = await db()`SELECT privat FROM attachments JOIN posts ON post_slug = slug
    WHERE attachments.id = ${params.id}`;
  // Only editors may preview uploads that haven't been saved to a post yet.
  if ((!post || post.privat) && !await editor(cookies)) return missing();
  if (localUploads) {
    const blob = localUploads.get(params.id);
    return blob ? new Response(blob, { headers: { ...privateHeaders, "X-Content-Type-Options": "nosniff" } }) : missing();
  }
  const range = request.headers.get("range");
  const file = await get("posts/" + params.id, {
    access: "private", headers: range ? { Range: range } : {},
  });
  if (!file?.stream || !/^(image\/(jpeg|png|gif|webp|avif)|video\/(mp4|webm))$/.test(file.blob.contentType))
    return missing();
  const headers = new Headers(privateHeaders);
  headers.set("Content-Type", file.blob.contentType);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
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
