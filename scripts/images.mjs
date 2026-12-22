import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { optimizeImage } from "../src/server/images.mjs";

if (process.env.VERCEL && ["main", "preview"].includes(process.env.VERCEL_GIT_COMMIT_REF)) {
  const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
  try {
    await sql.unsafe(await readFile(new URL("../db/012-image-variants.sql", import.meta.url), "utf8"));
    const files = await sql`SELECT id, mime, poster FROM media_files WHERE NOT webp_checked
      AND (poster IS NOT NULL OR mime IN ('image/png','image/jpeg','image/gif'))`;
    let saved = 0, failed = 0;
    for (const file of files) {
      try {
        saved += await optimizeImage(sql, file);
      } catch {
        failed++;
      }
    }
    console.log(`Image migration 012 checked ${files.length} files, saved ${saved} bytes, ${failed} failures`);
  } finally {
    await sql.end();
  }
}
