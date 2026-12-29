import postgres from "postgres";
import { readFile } from "node:fs/promises";

const { VERCEL_ENV, VERCEL_GIT_COMMIT_REF, DATABASE_URL } = process.env;
if (VERCEL_ENV === "preview" && VERCEL_GIT_COMMIT_REF === "preview") {
  if (!DATABASE_URL || !new URL(DATABASE_URL).hostname.endsWith(".neon.tech"))
    throw new Error("Missing preview Neon database");
  const sql = postgres(DATABASE_URL, { prepare: false, max: 1 });
  try {
    const migration = await readFile(new URL("../db/013-accounts.sql", import.meta.url), "utf8");
    const dashboard = await readFile(new URL("../db/014-dashboard.sql", import.meta.url), "utf8");
    const security = await readFile(new URL("../db/015-passkeys.sql", import.meta.url), "utf8");
    const links = await readFile(new URL("../db/016-email-links.sql", import.meta.url), "utf8");
    const switches = await readFile(new URL("../db/018-switch-and-audit.sql", import.meta.url), "utf8");
    const actions = await readFile(new URL("../db/017-notification-actions.sql", import.meta.url), "utf8");
    await sql.begin(async tx => {
      await tx`SELECT pg_advisory_xact_lock(130013)`;
      const [row] = await tx`SELECT to_regclass('accounts') IS NOT NULL AS ready`;
      if (!row.ready) await tx.unsafe(migration).simple();
      const [schema] = await tx`SELECT to_regclass('audit_log') IS NOT NULL AS ready`;
      if (!schema.ready) await tx.unsafe(dashboard).simple();
      const [keys] = await tx`SELECT to_regclass('passkey_challenges') IS NOT NULL AS ready`;
      if (!keys.ready) await tx.unsafe(security).simple();
      const [downloads] = await tx`SELECT to_regclass('backup_downloads') IS NOT NULL AS ready`;
      if (!downloads.ready) await tx.unsafe(links).simple();
      const [notificationActions] = await tx`
        SELECT count(*) = 2 AS ready
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'notifications'
          AND column_name IN ('target', 'request_kind')`;
      if (!notificationActions.ready) await tx.unsafe(actions).simple();
      const [changes] = await tx`SELECT to_regclass('issued_changes') IS NOT NULL AS ready`;
      if (!changes.ready) await tx.unsafe(switches).simple();
      console.log(row.ready ? "Accounts already migrated" : "Applied preview migration 013");
    });
  } finally {
    await sql.end();
  }
}
