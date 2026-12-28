import { createHash } from "node:crypto";
import type { User } from "./auth";
import { audit, alertAuditors } from "./audit";
import { db } from "./db";

// Bound memory and reject excess traffic before opening a database connection.
// Vercel supplies the client IP. Never trust forwarded headers on other hosts.
const limits = { email: 3, reveal: 5, account: 25, create: 15, edit: 40, remove: 20, preview: 90, push: 20, view: 120, login: 20, write: 120, media: 600, read: 120, session: 120 };
const counts = new Map<string, number>();
let minute = 0;

let checkAfter = 0;
let shared = false;
export async function sharedLimits() {
  if (Date.now() >= checkAfter) {
    const [row] = await db()`SELECT to_regclass('request_limits') IS NOT NULL AS ready`;
    shared = row.ready;
    checkAfter = Date.now() + 60000;
  }
  return shared;
}

export async function limited(request: Request, route: keyof typeof limits, user?: User) {
  const now = Math.floor(Date.now() / 60000);
  if (minute !== now) {
    counts.clear();
    minute = now;
  }
  const ip = process.env.VERCEL === "1" ? request.headers.get("x-real-ip") : "local";
  const key = route + ":" + (user ? "user:" + user.id : ip);
  const count = counts.get(key) ?? 0;
  const reject = async () => {
    if (user && count <= limits[route]) {
      counts.set(key, limits[route] + 1);
      await audit(db(), user, "rate_limit", { route });
      await alertAuditors("@" + user.username + " hit the " + route + " rate limit.");
    }
    return Response.json({ error: "Too many requests. Try again in a minute." }, {
      status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  };
  if (count >= limits[route] || (!count && counts.size >= 20000)) return reject();
  counts.set(key, count + 1);
  if (!process.env.DATABASE_URL || !await sharedLimits()) return;
  const bucket = createHash("sha256").update(key).digest("hex");
  const [row] = await db()`
    INSERT INTO request_limits (bucket, minute, hits) VALUES (${bucket}, ${now}, 1)
    ON CONFLICT (bucket) DO UPDATE SET
      hits = CASE WHEN request_limits.minute < excluded.minute THEN 1 ELSE request_limits.hits + 1 END,
      minute = greatest(request_limits.minute, excluded.minute)
    RETURNING hits`;
  if (row.hits > limits[route]) return reject();
}
