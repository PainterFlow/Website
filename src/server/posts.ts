import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import rehype from "remark-rehype";
import sanitize from "rehype-sanitize";
import stringify from "rehype-stringify";
import { readMedia } from "../markdown/media-registry.mjs";
import source from "../md-files/md-media.yml?raw";
import { transformPost } from "../markdown/site-markdown.mjs";
import { db } from "./db";

export type Attachment = { id: string; name: string; alt: string; mime: string };
type Row = {
  slug: string; title: string; summary: string; body: string; privat: boolean;
  date: Date; revision: number; media: Attachment[];
};
export type Post = Row & { html: string };

const markdown = unified().use(parse).use(gfm).use(rehype).use(sanitize).use(stringify);
const shared = readMedia(source);

export function renderBody(body: string, media: Attachment[]) {
  const registry = new Map(shared);
  for (const file of media) {
    registry.set(file.name, {
      type: file.mime.startsWith("image/") ? "image" : "video",
      src: "/api/media/" + file.id, label: file.alt,
    });
  }
  const tree = markdown.runSync(markdown.parse(body));
  transformPost(tree, registry);
  return markdown.stringify(tree);
}

async function query(privat: boolean, slug?: string): Promise<Post[]> {
  const sql = db();
  const rows = await sql<Row[]>`
    SELECT p.slug, p.title, p.summary, p.body, p.privat, p.revision,
      CASE WHEN p.privat THEN p.updated_at ELSE p.published_at END AS date,
      coalesce((SELECT json_agg(a ORDER BY a.name) FROM attachments a
        WHERE a.post_slug = p.slug), '[]') AS media
    FROM posts p WHERE p.privat = ${privat} ${slug === undefined ? sql`` : sql`AND p.slug = ${slug}`}
    ORDER BY date DESC, p.slug`;
  return rows.map(row => ({ ...row, html: renderBody(row.body, row.media) }));
}

export const listPosts = () => process.env.DATABASE_URL ? query(false) : [];
export async function findPost(slug: string, privat: boolean) {
  if (!process.env.DATABASE_URL) return;
  return (await query(privat, slug))[0];
}
