import postgres from "postgres";

let pool: ReturnType<typeof postgres>;

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL");
  return pool ??= postgres(url, { max: 3, idle_timeout: 20, prepare: false });
}

export const localEditor = import.meta.env.DEV && process.env.LOCAL_EDITOR === "1";

let libraryReady = false;
export async function hasLibrary() {
  if (!libraryReady) {
    const [row] = await db()`SELECT to_regclass('media_files') IS NOT NULL AS ready`;
    libraryReady = row.ready;
  }
  return libraryReady;
}

let redirectsReady = false;
export async function hasPostRedirects() {
  if (redirectsReady) return true;
  const [row] = await db()`SELECT to_regclass('post_redirects') IS NOT NULL AS ready`;
  redirectsReady = row.ready;
  return redirectsReady;
}
