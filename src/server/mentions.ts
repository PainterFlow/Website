import { pages } from "../socials";
import { owner } from "./auth";
import { db } from "./db";

// Keep cached Markdown independent of account creation and deletion.
const perRequest = new WeakMap<Request, Promise<Set<string>>>();
export function activeProfiles(request: Request) {
  const cached = perRequest.get(request);
  if (cached) return cached;
  const active = loadProfiles();
  perRequest.set(request, active);
  return active;
}

async function loadProfiles() {
  if (!process.env.DATABASE_URL) return new Set([owner.toLowerCase()]);
  const sql = db();
  const rows = await sql<{ name: string }[]>`
    SELECT name FROM (
      SELECT id, lower(username) AS name FROM accounts WHERE lower(username) IN ${sql([...pages.keys()])}
      UNION ALL SELECT ${process.env.EDITOR_GITHUB_IDS || "0"}::bigint, ${owner.toLowerCase()}
    ) profile LEFT JOIN preferences ON account = id WHERE private IS NOT TRUE`;
  return new Set(rows.map(row => row.name));
}

export async function linkMentions(html: string, request: Request) {
  if (!html.includes('class="user-mention"')) return html;
  const active = await activeProfiles(request);
  return html.replace(/<span class="user-mention">@([A-Za-z0-9_]{1,32})<\/span>/g, (original, name: string) => {
    const key = name.toLowerCase();
    return active.has(key) ? `<a class="user-mention" href="/${key}/">@${name}</a>` : original;
  });
}
