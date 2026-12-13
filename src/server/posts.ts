import { readMedia } from "../markdown/media-registry.mjs";
import source from "../md-files/md-media.yml?raw";
import { renderBody, type Attachment, type MediaRegistry } from "../markdown/post-body";
import { db } from "./db";

export const postMedia = readMedia(source) as MediaRegistry;

type Row = {
  slug: string; title: string; summary: string; body: string; privat: boolean;
  date: Date; revision: number; media: Attachment[];
};
export type Post = Row & { html: string };

async function query(privat: boolean, slug?: string): Promise<Post[]> {
  const sql = db();
  const rows = await sql<Row[]>`
    SELECT p.slug, p.title, p.summary, p.body, p.privat, p.revision,
      CASE WHEN p.privat THEN p.updated_at ELSE p.published_at END AS date,
      coalesce((SELECT json_agg(a ORDER BY a.name) FROM attachments a
        WHERE a.post_slug = p.slug), '[]') AS media
    FROM posts p WHERE p.privat = ${privat} ${slug === undefined ? sql`` : sql`AND p.slug = ${slug}`}
    ORDER BY date DESC, p.slug`;
  return rows.map(row => ({ ...row, html: renderBody(row.body, row.media, postMedia) }));
}

export const listPosts = () => process.env.DATABASE_URL ? query(false) : [];
export async function findPost(slug: string, privat: boolean) {
  if (!process.env.DATABASE_URL) return;
  return (await query(privat, slug))[0];
}
