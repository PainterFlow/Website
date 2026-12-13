import { createHash, randomBytes } from "node:crypto";
import type { AstroCookies } from "astro";
import { db } from "./db";

export const origin = new URL(process.env.SITE_URL || "http://localhost:3000").origin;
export const cookie = { httpOnly: true, secure: origin.startsWith("https:"), sameSite: "lax", path: "/" } as const;
export const nonce = () => randomBytes(32).toString("base64url");
export const hash = (value: string) => createHash("sha256").update(value).digest("base64url");
export const allowed = (id: string) => /^\d+$/.test(id) &&
  process.env.EDITOR_GITHUB_IDS?.split(",").some(entry => entry.trim() === id);

export async function editor(cookies: AstroCookies): Promise<string | undefined> {
  const token = cookies.get("editor")?.value;
  if (!token) return;
  const [session] = await db()`SELECT github_id FROM editor_sessions
    WHERE token_hash = ${hash(token)} AND expires_at > now()`;
  if (session && allowed(String(session.github_id))) return String(session.github_id);
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};
