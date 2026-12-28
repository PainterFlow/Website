import { emit } from "../../server/events";
import { limited } from "../../server/limit";
import type { APIRoute } from "astro";
import { audit } from "../../server/audit";
import { editor, allowed, banned, destination, signIn, cookie, hash, nonce, origin, privateHeaders } from "../../server/auth";
import { db } from "../../server/db";

export const prerender = false;
const redirect = (location: string) => new Response(null, { status: 303, headers: { ...privateHeaders, location } });

export const GET: APIRoute = async ({ cookies, url, request }) => {
  const blocked = await limited(request, "login");
  if (blocked) return blocked;
  if (await banned(request)) return new Response("Try again in an hour.", { status: 429, headers: privateHeaders });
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
  const denied = () => {
    emit("login.failed");
    return new Response("Access denied", { status: 403, headers: privateHeaders });
  };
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

  await signIn(id, request, cookies);
  return redirect(destination(path.join(".")));
};

export const POST: APIRoute = async ({ cookies, request }) => {
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  const token = cookies.get("editor")?.value;
  if (token) {
    const user = await editor(cookies);
    if (user) await audit(db(), user, "logout");
    const [row] = await db()`DELETE FROM editor_sessions WHERE token_hash = ${hash(token)} RETURNING github_id`;
    if (row) emit("logout", String(row.github_id));
  }
  cookies.delete("editor-present", { path: "/" });
  cookies.delete("editor", { path: "/" });
  return redirect("/");
};
