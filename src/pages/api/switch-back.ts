import type { APIRoute } from "astro";
import { exchangeSession, origin, privateHeaders } from "../../server/auth";
import { limited } from "../../server/limit";

export const prerender = false;
export const POST: APIRoute = async ({ cookies, request }) => {
  const denied = () => new Response(null, { status: 403, headers: privateHeaders });
  if (request.headers.get("origin") !== origin) return denied();
  const blocked = await limited(request, "write");
  if (blocked) return blocked;
  if (!await exchangeSession(cookies)) return denied();
  return new Response(null, { status: 303, headers: { ...privateHeaders, Location: "/dashboard/users" } });
};
