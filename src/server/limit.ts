// Bound memory and reject excess traffic before opening a database connection.
// Vercel supplies the client IP. Never trust forwarded headers on other hosts.
const limits = { login: 20, write: 120, media: 600, read: 120 };
const counts = new Map<string, number>();
let minute = 0;

export function limited(request: Request, route: keyof typeof limits) {
  const now = Math.floor(Date.now() / 60000);
  if (minute !== now) {
    counts.clear();
    minute = now;
  }
  const ip = process.env.VERCEL === "1" ? request.headers.get("x-real-ip") : "local";
  const key = route + ":" + ip;
  const count = counts.get(key) ?? 0;
  if (count >= limits[route] || (!count && counts.size >= 20000))
    return Response.json({ error: "Too many requests. Try again in a minute." }, {
      status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    });
  counts.set(key, count + 1);
}
