import { deviceLabel, sessionNetwork } from "../../server/device";
import { limited } from "../../server/limit";
import type { APIRoute } from "astro";
import { allowed, cookie, hash, nonce, origin, privateHeaders } from "../../server/auth";
import { db } from "../../server/db";

export const prerender = false;
const redirect = (location: string) => new Response(null, { status: 303, headers: { ...privateHeaders, location } });

function destination(path: string) {
  const url = path.startsWith("/") ? URL.parse(path, origin) : null;
  return url?.origin === origin ? url.href : "/admin/posts/";
}

export const GET: APIRoute = async ({ cookies, url, request }) => {
  const blocked = await limited(request, "login");
  if (blocked) return blocked;
  const client_id = process.env.GITHUB_CLIENT_ID;
  const client_secret = process.env.GITHUB_CLIENT_SECRET;
  if (!client_id || !client_secret || url.origin !== origin)
    return new Response("Check GitHub credentials and SITE_URL.", { status: 503 });

  const redirect_uri = origin + "/api/github";
  if (!url.search || [...url.searchParams.keys()].every(key => key === "returnTo")) {
    const state = nonce();
    const verifier = nonce();
    const path = url.searchParams.get("returnTo") ?? "";
    const returnTo = encodeURIComponent(path).length <= 3000 ? path : "";
    cookies.set("oauth", [state, verifier, returnTo].join("."), { ...cookie, maxAge: 600 });
    const params = new URLSearchParams({
      client_id, redirect_uri, state, code_challenge: hash(verifier), code_challenge_method: "S256",
    });
    return redirect("https://github.com/login/oauth/authorize?" + params);
  }

  const [state, code_verifier, ...path] = cookies.get("oauth")?.value.split(".") ?? [];
  cookies.delete("oauth", { path: "/" });
  const code = url.searchParams.get("code");
  const denied = () => new Response("Access denied", { status: 403, headers: privateHeaders });
  if (!code || !code_verifier || !state || state !== url.searchParams.get("state")) return denied();

  const exchange = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { Accept: "application/json" },
    body: new URLSearchParams({ client_id, client_secret, code, redirect_uri, code_verifier }),
  });
  if (!exchange.ok) return denied();
  const { access_token } = await exchange.json();
  if (!access_token) return denied();
  const response = await fetch("https://api.github.com/user", {
    headers: { Authorization: "Bearer " + access_token, "User-Agent": "website-editor" },
  });
  if (!response.ok) return denied();
  const account = await response.json();
  const id = String(account.id);
  if (account.login !== "PainterFlow" || !allowed(id)) return denied();

  const token = nonce();
  const sql = db();
  // Keep login available during the rollout of migrations 007 and 008.
  const [schema] = await sql`SELECT EXISTS (SELECT FROM pg_attribute
    WHERE attrelid = 'editor_sessions'::regclass AND attname = 'device' AND NOT attisdropped) AS ready,
    EXISTS (SELECT FROM pg_attribute WHERE attrelid = 'editor_sessions'::regclass
      AND attname = 'ip' AND NOT attisdropped) AS network`;
  const session = {
    token_hash: hash(token), github_id: id, expires_at: new Date(Date.now() + 43200000),
    ...(schema.network && sessionNetwork(request.headers)),
    ...(schema.ready && { device: deviceLabel(request.headers.get("user-agent") ?? "") }),
  };
  await sql`INSERT INTO editor_sessions ${sql(session)}`;
  const previous = cookies.get("editor")?.value;
  if (previous) await sql`DELETE FROM editor_sessions WHERE token_hash = ${hash(previous)}`;
  cookies.set("editor-present", "1", { ...cookie, httpOnly: false, maxAge: 43200 });
  cookies.set("editor", token, { ...cookie, maxAge: 43200 });
  return redirect(destination(path.join(".")));
};

export const POST: APIRoute = async ({ cookies, request }) => {
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  const token = cookies.get("editor")?.value;
  if (token) await db()`DELETE FROM editor_sessions WHERE token_hash = ${hash(token)}`;
  cookies.delete("editor-present", { path: "/" });
  cookies.delete("editor", { path: "/" });
  return redirect("/");
};
