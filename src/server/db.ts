import postgres from "postgres";

let pool: ReturnType<typeof postgres>;

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL");
  return pool ??= postgres(url, { max: 3, idle_timeout: 20, prepare: false });
}

export const localEditor = import.meta.env.DEV && process.env.LOCAL_EDITOR === "1";
