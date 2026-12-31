import { excerpt } from "../markdown/excerpt";
import { tagPattern } from "../markdown/tags.mjs";
import { parse } from "node-html-parser";
import { readMedia } from "../markdown/media-registry.mjs";
import source from "../md-files/md-media.yml?raw";
import { renderBody, renderPreview, renderSummary, type Attachment, type MediaRegistry } from "../markdown/post-body";
import { db, hasAlignment, hasLibrary, hasPostRedirects } from "./db";

export const postMedia = readMedia(source) as MediaRegistry;

// Compare the rendered elements so code samples and ordinary @names stay plain text.
export function postFileReferences(html: string, summary: string) {
  const content = html + renderSummary(summary);
  if (!/<(?:img|video|a)\b/i.test(content)) return [];
  return parse(content).querySelectorAll("img, video, a").flatMap(node => {
    if (node.localName !== "a" || node.hasAttribute("download")) return [node.outerHTML];
    const url = URL.parse(node.getAttribute("href") ?? "", "https://example.invalid/posts/");
    if (!url) return [];
    let path = url.pathname;
    try { path = decodeURIComponent(path); } catch { /* Leave malformed escapes alone. */ }
    return /^\/(?:api\/media|cdn)\//i.test(path) || url.hostname.endsWith(".blob.vercel-storage.com")
      ? [node.outerHTML] : [];
  });
}

export function embeddedMedia(html: string, includeSpoilers = true) {
  const root = parse(html);

  return root.querySelectorAll("img, video").flatMap(node => {
    if (!includeSpoilers && node.closest(".md-spoiler")) return [];
    const match = node.getAttribute("src")?.match(/^\/(?:cdn\/posts|api\/media)\/([0-9a-f-]{36})(?:\?webp)?$/);
    return match ? [match[1]] : [];
  });
}

export const slugPattern = /^[a-z0-9][a-z0-9-]{0,99}$/;

type Row = {
  author_id: string; username: string;
  alignment: "left" | "center" | "right";
  slug: string; title: string; summary: string; body: string; privat: boolean;
  created: string; date: Date; revision: number; media: Attachment[];
};
export type Post = Row & { html: string };

// Library metadata can change independently of the post revision. Never cache authorization.
const rendered = new Map<string, string>();
let characters = 0;
function render(row: Pick<Row, "created" | "slug" | "revision" | "media">, body: string) {
  const key = [row.slug, row.created, row.revision, JSON.stringify(row.media)].join(":");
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

function linkedFiles(ready: boolean) {
  const sql = db();
  // Public reads continue working during rollout of migration 004.
  if (!ready) return sql`coalesce((SELECT json_agg(a ORDER BY a.name)
    FROM attachments a WHERE a.post_slug = p.slug), '[]')`;
  return sql`coalesce((SELECT json_agg(json_build_object('id', a.id, 'name', a.name, 'mime', f.mime,
    'alt', f.alt, 'poster', f.poster) ORDER BY a.name) FROM post_media a JOIN media_files f USING (id)
    WHERE a.post_slug = p.slug), '[]')`;
}

export async function findPost(slug: string, privat: boolean | "editor", includeHtml = true): Promise<Post | undefined> {
  if (!process.env.DATABASE_URL || !slugPattern.test(slug)) return;
  const sql = db();
  const [alignment, library] = await Promise.all([hasAlignment(), hasLibrary()]);
  const [row] = await sql<Row[]>`
    SELECT p.author_id::text, CASE WHEN p.author_id > 0 THEN 'PainterFlow11'
        ELSE coalesce(u.username, 'Deleted user') END AS username, p.slug, extract(epoch FROM p.created_at)::text AS created, p.title, p.summary, p.body, p.privat, p.revision,
      ${alignment ? sql`p.alignment` : sql`'left'`} AS alignment,
      CASE WHEN p.privat THEN p.updated_at ELSE p.published_at END AS date,
      ${linkedFiles(library)} AS media
    FROM posts p LEFT JOIN accounts u ON u.id = p.author_id WHERE p.slug = ${slug} ${privat === "editor" ? sql`` : sql`AND p.privat = ${privat}`}`;
  if (row) return { ...row, html: includeHtml ? render(row, row.body) : "" };
}

export function deploymentKey() {
  return process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_URL || "local";
}

export async function findPostRedirect(slug: string) {
  if (!process.env.DATABASE_URL || !slugPattern.test(slug) || !await hasPostRedirects()) return;
  const sql = db();
  const [row] = await sql<{ target_slug: string }[]>`
    SELECT r.target_slug FROM post_redirects r JOIN posts p ON p.slug = r.target_slug
    WHERE r.source_slug = ${slug} AND r.expires_at > now() AND r.deployment = ${deploymentKey()} AND NOT p.privat`;
  return row?.target_slug;
}

type Preview = Pick<Row, "author_id" | "username" | "created" | "slug" | "title" | "date" | "summary" | "revision" | "alignment"> & { long_post: boolean; generated: boolean; body: string | null; media: Attachment[] };

const lizardTag = "#fromTheLizardPPL";
const lizardTagPattern = "(^|[^a-zA-Z0-9_#])#fromTheLizardPPL([^a-zA-Z0-9_]|$)";

async function previewRows(before?: string | null, query = "", includeLongPosts = false) {
  if (!process.env.DATABASE_URL) return { posts: [], next: undefined };
  const sql = db();
  const pageSize = 12;
  const content = sql`(p.title || ' ' || p.summary || ' ' || p.body)`;
  const exactLizardSearch = query.trim().toLowerCase() === lizardTag.toLowerCase();
  const filters = query.split(/\s+/).filter(Boolean).map(term => {
    if (/^@\w{1,32}$/.test(term)) {
      return sql`AND lower(CASE WHEN p.author_id > 0 THEN 'PainterFlow11' ELSE u.username END) = ${term.slice(1).toLowerCase()}`;
    }
    const tag = term.match(tagPattern)?.[0] === term;
    const pattern = "%" + term.replace(/[!%_]/g, "!$&") + "%";
    return tag
      ? sql`AND ${content} ~* ${"(^|[^a-zA-Z0-9_#])" + term + "([^a-zA-Z0-9_]|$)"}`
      : sql`AND ${content} ILIKE ${pattern} ESCAPE '!'`;
  });
  const [alignment, library] = await Promise.all([hasAlignment(), hasLibrary()]);
  const rows = await sql<Preview[]>`
    SELECT p.author_id::text, CASE WHEN p.author_id > 0 THEN 'PainterFlow11'
        ELSE coalesce(u.username, 'Deleted user') END AS username, p.slug, extract(epoch FROM p.created_at)::text AS created, p.title, p.revision, p.long_post, p.published_at AS date,
      ${alignment ? sql`p.alignment` : sql`'left'`} AS alignment,
      coalesce(nullif(trim(p.summary), ''), p.preview) AS summary, trim(p.summary) = '' AS generated,
      CASE WHEN NOT p.long_post OR ${includeLongPosts} THEN p.body END AS body,
      CASE WHEN NOT p.long_post OR ${includeLongPosts} THEN ${linkedFiles(library)} ELSE '[]' END AS media
    FROM posts p LEFT JOIN accounts u ON u.id = p.author_id WHERE NOT p.privat
      ${exactLizardSearch ? sql`` : sql`AND NOT (${content} ~* ${lizardTagPattern})`}
      ${filters.length ? filters : sql``}
      ${before ? sql`AND (p.published_at, p.slug) < (
        SELECT published_at, slug FROM posts WHERE slug = ${before} AND NOT privat)` : sql``}
    ORDER BY p.published_at DESC, p.slug DESC LIMIT ${includeLongPosts ? pageSize : pageSize + 1}`;
  const posts = rows.slice(0, pageSize);
  return { posts, next: rows.length > pageSize ? posts.at(-1)?.slug : undefined };
}

export async function listPosts(before?: string | null, query = "") {
  const { posts, next } = await previewRows(before, query);
  return { next, posts: posts.map(row => ({
    ...row, privat: false, html: row.body === null ? null : render(row, row.body),
  })) };
}

function newsCards(posts: Preview[]) {
  return posts.map(row => {
    const { title, slug, date, summary, media, body, long_post, alignment, generated } = row;
    const html = body === null ? "" : render(row, body);
    const root = parse(html);
    const attachments = root.querySelectorAll("img, video");
    const attachment = attachments[0];
    return {
      username: row.username, title, slug, date, alignment,
      body: body !== null && !long_post && attachments.length <= 1 && !root.querySelector("iframe")
        ? renderPreview(body, media, postMedia) : null,
      summary: renderSummary(summary || excerpt(html, "", true), generated),
      media: attachment && {
        spoiler: !!attachment.closest(".md-spoiler"),
        video: attachment.localName === "video",
        src: attachment.getAttribute("src"),
        poster: attachment.getAttribute("poster"),
        alt: attachment.getAttribute("alt") ?? attachment.getAttribute("aria-label") ?? "",
      },
    };
  });
}

// Reuse only the last batch of previews. Always query public posts first.
let news: { key: string; cards: ReturnType<typeof newsCards> } | undefined;
export async function latestNews() {
  const { posts } = await previewRows(null, "", true);
  const key = JSON.stringify(posts.map(p => [p.username, p.slug, p.created, p.revision, p.date, p.media]));
  if (news?.key === key) return news.cards;
  const cards = newsCards(posts);
  news = { key, cards };
  return cards;
}
