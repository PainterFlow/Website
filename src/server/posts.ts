import { tagPattern } from "../markdown/tags";
import { parse } from "node-html-parser";
import { readMedia } from "../markdown/media-registry.mjs";
import source from "../md-files/md-media.yml?raw";
import { renderBody, type Attachment, type MediaRegistry } from "../markdown/post-body";
import { db } from "./db";

export const postMedia = readMedia(source) as MediaRegistry;

export function embeddedMedia(html: string) {
  return parse(html).querySelectorAll("img, video").flatMap(node => {
    const match = node.getAttribute("src")?.match(/^\/api\/media\/([0-9a-f-]{36})$/);
    return match ? [match[1]] : [];
  });
}

type Row = {
  slug: string; title: string; summary: string; body: string; privat: boolean;
  created: string; date: Date; revision: number; media: Attachment[];
};
export type Post = Row & { html: string };

// A revision covers the body and all attachments. Never cache authorization.
const rendered = new Map<string, string>();
let characters = 0;
function render(row: Pick<Row, "created" | "slug" | "revision" | "media">, body: string) {
  const key = [row.slug, row.created, row.revision].join(":");
  const cached = rendered.get(key);
  if (cached !== undefined) return cached;
  const html = renderBody(body, row.media, postMedia);
  rendered.set(key, html);
  characters += html.length;
  while (rendered.size > 128 || characters > 2_000_000) {
    const oldest = rendered.keys().next().value!;
    characters -= rendered.get(oldest)!.length;
    rendered.delete(oldest);
  }
  return html;
}

export async function findPost(slug: string, privat: boolean | "editor", includeHtml = true): Promise<Post | undefined> {
  if (!process.env.DATABASE_URL) return;
  const sql = db();
  const [row] = await sql<Row[]>`
    SELECT p.slug, extract(epoch FROM p.created_at)::text AS created, p.title, p.summary, p.body, p.privat, p.revision,
      CASE WHEN p.privat THEN p.updated_at ELSE p.published_at END AS date,
      coalesce((SELECT json_agg(a ORDER BY a.name) FROM attachments a
        WHERE a.post_slug = p.slug), '[]') AS media
    FROM posts p WHERE p.slug = ${slug} ${privat === "editor" ? sql`` : sql`AND p.privat = ${privat}`}`;
  if (row) return { ...row, html: includeHtml ? render(row, row.body) : "" };
}

type Preview = Pick<Row, "created" | "slug" | "title" | "date" | "summary" | "revision"> & { body: string | null; media: Attachment[] };

export async function listPosts(before?: string | null, query = "") {
  if (!process.env.DATABASE_URL) return { posts: [], next: undefined };
  const sql = db();
  const pageSize = 12;
  const filters = query.split(/\s+/).filter(Boolean).map(term => {
    const tag = term.match(tagPattern)?.[0] === term;
    const content = sql`(p.title || ' ' || p.summary || ' ' || p.body)`;
    const pattern = "%" + term.replace(/[!%_]/g, "!$&") + "%";
    return tag
      ? sql`AND ${content} ~* ${"(^|[^a-zA-Z0-9_#])" + term + "([^a-zA-Z0-9_]|$)"}`
      : sql`AND ${content} ILIKE ${pattern} ESCAPE '!'`;
  });
  const rows = await sql<Preview[]>`
    SELECT p.slug, extract(epoch FROM p.created_at)::text AS created, p.title, p.revision, p.published_at AS date,
      coalesce(nullif(trim(p.summary), ''), p.preview) AS summary,
      CASE WHEN NOT p.long_post THEN p.body END AS body,
      CASE WHEN NOT p.long_post THEN coalesce((SELECT json_agg(a ORDER BY a.name)
        FROM attachments a WHERE a.post_slug = p.slug), '[]') ELSE '[]' END AS media
    FROM posts p WHERE NOT p.privat ${filters.length ? filters : sql``}
      ${before ? sql`AND (p.published_at, p.slug) < (
        SELECT published_at, slug FROM posts WHERE slug = ${before} AND NOT privat)` : sql``}
    ORDER BY p.published_at DESC, p.slug DESC LIMIT ${pageSize + 1}`;
  const posts = rows.slice(0, pageSize).map(row => ({
    ...row, privat: false, html: row.body === null ? null : render(row, row.body),
  }));
  return { posts, next: rows.length > pageSize ? posts.at(-1)?.slug : undefined };
}
