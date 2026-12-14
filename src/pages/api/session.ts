import type { APIRoute } from "astro";
import { editor, privateHeaders } from "../../server/auth";

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) =>
  Response.json({ signedIn: Boolean(await editor(cookies)) }, { headers: privateHeaders });
