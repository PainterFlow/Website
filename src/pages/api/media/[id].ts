import type { APIRoute } from "astro";
import { get } from "@vercel/blob";
import { editor, privateHeaders } from "../../../server/auth";
import { db } from "../../../server/db";

export const prerender = false;
export const GET: APIRoute = async ({ params, cookies, request }) => {
  const missing = () => new Response(null, { status: 404, headers: privateHeaders });
  if (!params.id?.match(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/)) return missing();
  const [post] = await db()`SELECT privat FROM attachments JOIN posts ON post_slug = slug
    WHERE attachments.id = ${params.id}`;
  // Only editors may preview uploads that haven't been saved to a post yet.
  if ((!post || post.privat) && !await editor(cookies)) return missing();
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
