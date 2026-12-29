import { createHash, randomBytes } from "node:crypto";
import type { AstroCookies } from "astro";
import { deviceLabel, sessionNetwork } from "./device";
import { emit } from "./events";
import { audit, alertAuditors } from "./audit";
import { db } from "./db";

export const origin = new URL(process.env.SITE_URL || "http://localhost:3000").origin;
export const cookie = { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/" } as const;
export const nonce = () => randomBytes(32).toString("base64url");
export const hash = (value: string) => createHash("sha256").update(value).digest("base64url");
export const allowed = (id: string) => /^\d+$/.test(id) &&
  process.env.EDITOR_GITHUB_IDS?.trim() === id;

export const permissions = ["dashboard", "post_creation", "post_management", "user_management", "audit_log"] as const;
type Permission = typeof permissions[number];
export type User = { id: string; username: string; permissions: Permission[]; switched?: boolean; admin: boolean };
export const owner = "PainterFlow11";
export const can = (user: User | undefined, permission: Permission) =>
  !!user && (user.admin || user.permissions.includes(permission) ||
    (permission === "post_creation" && user.permissions.includes("post_management")));
export const canEdit = (user: User | undefined, author: string) =>
  can(user, "post_management") || (can(user, "post_creation") && user?.id === author);
export const writer = (user?: User) => can(user, "post_creation");

export async function editor(cookies: AstroCookies): Promise<User | undefined> {
  const token = cookies.get("editor")?.value;
  if (!token) return;
  const [session] = await db()`SELECT github_id::text AS id, username, permissions, switched_from IS NOT NULL AS switched
    FROM editor_sessions LEFT JOIN accounts ON id = github_id
    WHERE token_hash = ${hash(token)} AND expires_at > now()`;
  if (!session) return;
  if (allowed(session.id)) return { id: session.id, username: owner, permissions: [], admin: true };
  if (session.username) return { id: session.id, username: session.username, permissions: session.permissions, switched: session.switched, admin: false };
}

// Consume the old session and rotate both credentials atomically. No client-supplied
// account ID is accepted on return, and neither exchange extends the original expiry.
export async function exchangeSession(cookies: AstroCookies, target?: { id: string; username: string }) {
  const current = cookies.get("editor")?.value;
  const proof = target ? nonce() : cookies.get("switch-proof")?.value;
  if (!current || !proof) return false;
  const token = nonce();
  const sql = db();
  const exchanged = await sql.begin(async tx => {
    if (target) {
      const [account] = await tx`SELECT id FROM accounts WHERE id = ${target.id}
        AND username = ${target.username} FOR SHARE`;
      if (!account) return false;
    }
    const [session] = await tx`SELECT github_id::text AS id, switched_from::text AS owner,
      return_hash FROM editor_sessions WHERE token_hash = ${hash(current)} AND expires_at > now() FOR UPDATE`;
    if (!session) return false;
    if (target ? !allowed(session.id) || session.owner
        : !session.owner || !allowed(session.owner) || session.return_hash !== hash(proof)) return false;
    await tx`WITH previous AS (DELETE FROM editor_sessions WHERE token_hash = ${hash(current)}
        RETURNING expires_at, ip, location, device)
      INSERT INTO editor_sessions (token_hash, github_id, expires_at, ip, location, device, switched_from, return_hash)
      SELECT ${hash(token)}, ${target?.id ?? session.owner}, expires_at, ip, location, device,
        ${target ? session.id : null}, ${target ? hash(proof) : null} FROM previous`;
    return true;
  });
  if (!exchanged) return false;
  cookies.set("editor", token, { ...cookie, maxAge: 43200 });
  if (target) cookies.set("switch-proof", proof, { ...cookie, sameSite: "strict", path: "/api/switch-back", maxAge: 43200 });
  else cookies.delete("switch-proof", { path: "/api/switch-back" });
  return true;
}

export function destination(path: string) {
  const url = path.startsWith("/") ? URL.parse(path, origin) : null;
  return url?.origin === origin ? url.href : "/";
}

export const address = (request: Request) => hash(sessionNetwork(request.headers).ip ?? "local");
export async function banned(request: Request) {
  const [row] = await db()`SELECT 1 FROM login_attempts WHERE address = ${address(request)}
    AND failures >= 3 AND expires_at > now()`;
  return !!row;
}

type LoginProof = { codeHash: string } | { credential: string; counter: number; next: number };
export async function signIn(id: string, request: Request, cookies: AstroCookies, verifier?: string, username?: string, proof?: LoginProof) {
  const token = nonce();
  const sql = db();
  const session = {
    token_hash: hash(token), github_id: id, expires_at: new Date(Date.now() + 43200000),
    ...sessionNetwork(request.headers), device: deviceLabel(request.headers.get("user-agent") ?? ""),
  };
  const previous = cookies.get("editor")?.value;
  if (allowed(id)) {
    const [prior] = await sql`SELECT bool_or(device = ${session.device} AND ip IS NOT DISTINCT FROM ${session.ip ?? null}) AS familiar
      FROM editor_sessions WHERE github_id = ${id} HAVING count(*) > 0`;
    if (prior && !prior.familiar) await alertAuditors("Admin sign-in from an unfamiliar device or network.");
  }
  const valid = await sql.begin(async tx => {
    // Serialize password logins with resets so an old password cannot open a new session.
    if (username !== undefined) {
      const [current] = await tx`SELECT verifier, username FROM accounts WHERE id = ${id} FOR SHARE`;
      if (current?.username !== username || (verifier !== undefined && current.verifier !== verifier)) return false;
    }
    if (proof) {
      if (!allowed(id) && (!id.startsWith("-") || !username)) return false;
      const [used] = "codeHash" in proof
        ? await tx`DELETE FROM backup_codes WHERE account = ${id} AND code_hash = ${proof.codeHash} RETURNING account`
        : await tx`UPDATE passkeys SET counter = ${proof.next} WHERE id = ${proof.credential}
            AND account = ${id} AND counter = ${proof.counter} RETURNING account`;
      if (!used) return false;
    }
    if ((verifier || proof) && username) await audit(tx, { id, username, permissions: [], admin: false }, "login", { device: session.device });
    await tx`INSERT INTO editor_sessions ${tx(session)}`;
    if (previous) await tx`DELETE FROM editor_sessions WHERE token_hash = ${hash(previous)}`;
    return true;
  });
  if (!valid) return false;
  cookies.set("editor-present", "1", { ...cookie, httpOnly: false, maxAge: 43200 });
  cookies.set("editor", token, { ...cookie, maxAge: 43200 });
  emit("login", id);
  return true;
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
};
