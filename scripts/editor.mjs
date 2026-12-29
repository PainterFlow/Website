import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { dev } from "astro";

const db = await PGlite.create({ extensions: { pg_trgm } });
await db.exec(await readFile(new URL("../db/001-posts.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/002-post-maintenance.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/003-search-and-limits.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/004-attachment-library.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/005-post-redirects.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/006-post-alignment.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/007-session-device.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/008-traffic.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/009-daily-traffic.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/010-hourly-traffic.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/011-post-push.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/012-image-variants.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/013-accounts.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/014-dashboard.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/015-passkeys.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/016-email-links.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/017-notification-actions.sql", import.meta.url), "utf8"));
await db.exec(await readFile(new URL("../db/018-switch-and-audit.sql", import.meta.url), "utf8"));
const dashboard = process.argv.includes("--dashboard");
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("base64url");
await db.query("INSERT INTO editor_sessions VALUES ($1, 1, 'infinity')", [hash]);

if (dashboard) {
  await db.exec(`
    UPDATE editor_sessions SET device = 'Firefox 162.0 on Windows', ip = '192.0.2.10', location = 'Berlin, Germany';
    INSERT INTO editor_sessions (token_hash, github_id, expires_at, device, ip, location) VALUES
      ('tablet', 1, now() + interval '9 hours', 'Chrome 159 on iPad', '2001:db8::10', 'Frankfurt, Germany'),
      ('phone', 1, now() + interval '2 hours', 'Safari 26 on iPhone', '192.0.2.12', 'Paris, France');
  `);
  if (!process.argv.includes("--empty")) {
    await db.exec(`
      INSERT INTO daily_traffic
      SELECT (now() AT TIME ZONE 'UTC')::date - n, bot,
        CASE WHEN n = 4 THEN 0 WHEN bot THEN 5 + n * 13 % 47 ELSE 70 + n * 67 % 170 END
      FROM generate_series(0, 364) n CROSS JOIN (VALUES (true), (false)) flags(bot);
      INSERT INTO hourly_traffic
      SELECT day + h * interval '1 hour', bot,
        CASE WHEN bot THEN '' WHEN day = (now() AT TIME ZONE 'UTC')::date THEN 'DE'
          WHEN extract(week FROM day)::int % 2 = 0 THEN 'FR' ELSE 'US' END,
        hits / hours + CASE WHEN h < hits % hours THEN 1 ELSE 0 END
      FROM daily_traffic
      CROSS JOIN LATERAL (SELECT CASE WHEN day = (now() AT TIME ZONE 'UTC')::date
        THEN extract(hour FROM now() AT TIME ZONE 'UTC')::int + 1 ELSE 24 END AS hours) span
      CROSS JOIN LATERAL generate_series(0, hours - 1) h;
      DELETE FROM site_traffic;
      INSERT INTO site_traffic SELECT bot, sum(hits) FROM daily_traffic GROUP BY bot;
    `);
  }
}

const socket = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 5 });
await socket.start();
const test = process.argv.includes("--test");
const port = test ? 3003 : dashboard ? 3002 : 3001;
const host = "localhost:" + port;
Object.assign(process.env, {
  DATABASE_URL: "postgres://postgres:postgres@" + socket.getServerConn() + "/postgres",
  EDITOR_GITHUB_IDS: "1",
  SITE_URL: "http://" + host,
  ISSUED_PASSWORD_KEY: randomBytes(32).toString("hex"),
  LOCAL_EDITOR: "1",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  BLOB_READ_WRITE_TOKEN: "",
});

// Inject a real session only in this process, without changing production authentication.
const server = await dev({
  server: { host: "localhost", port },
  vite: {
    server: { strictPort: true },
    plugins: [{
      name: "local-editor",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.headers.host !== host || !["127.0.0.1", "::1"].includes(req.socket.remoteAddress)) {
            res.writeHead(403).end();
            return;
          }
          if (!req.headers.cookie?.includes("editor=") && !req.headers.cookie?.includes("guest=1"))
            req.headers.cookie = "editor=" + token + "; " + (req.headers.cookie || "");
          next();
        });
      },
    }],
  },
});
if (test) {
  try {
    const { run } = await import("./test-accounts.mjs");
    await run(process.env.SITE_URL, db);
  } finally {
    await server.stop();
    await socket.stop();
    await db.close();
  }
} else console.log("Temporary preview at http://" + host + (dashboard ? "/dashboard/" : "/admin/posts/"));
