import { limited } from "../../server/limit";
import type { APIRoute } from "astro";
import { editor, privateHeaders } from "../../server/auth";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, request }) =>
  await limited(request, "session") ??
  Response.json({ signedIn: Boolean(await editor(cookies)) }, { headers: privateHeaders });
