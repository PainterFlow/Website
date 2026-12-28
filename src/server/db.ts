import postgres from "postgres";

let pool: ReturnType<typeof postgres>;

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL");
  return pool ??= postgres(url, { max: localEditor ? 1 : 3, idle_timeout: 20, prepare: false });
}

export const localEditor = import.meta.env.DEV && process.env.LOCAL_EDITOR === "1";

let passkeysReady = false;
export async function hasPasskeys() {
  if (!passkeysReady) {
    const [row] = await db()`SELECT to_regclass('passkey_challenges') IS NOT NULL AS ready`;
    passkeysReady = row.ready;
  }
  return passkeysReady;
}

let alignmentReady = false;
export async function hasAlignment() {
  if (!alignmentReady) {
    const [row] = await db()`SELECT EXISTS (
      SELECT FROM pg_attribute WHERE attrelid = 'posts'::regclass
        AND attname = 'alignment' AND NOT attisdropped
    ) AS ready`;
    alignmentReady = row.ready;
  }
  return alignmentReady;
}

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

let trafficReady = false;
export async function hasTraffic() {
  if (!trafficReady) {
    const [row] = await db()`SELECT to_regclass('site_traffic') IS NOT NULL AS ready`;
    trafficReady = row.ready;
  }
  return trafficReady;
}
