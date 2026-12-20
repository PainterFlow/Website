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
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("base64url");
await db.query("INSERT INTO editor_sessions VALUES ($1, 1, 'infinity')", [hash]);

const socket = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 5 });
await socket.start();
const host = "localhost:3001";
Object.assign(process.env, {
  DATABASE_URL: "postgres://postgres:postgres@" + socket.getServerConn() + "/postgres",
  EDITOR_GITHUB_IDS: "1",
  SITE_URL: "http://" + host,
  LOCAL_EDITOR: "1",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  BLOB_READ_WRITE_TOKEN: "",
});

// Inject a real session only in this process, without changing production authentication.
await dev({
  server: { host: "localhost", port: 3001 },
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
          req.headers.cookie = "editor=" + token;
          next();
        });
      },
    }],
  },
});
console.log("Temporary editor at http://localhost:3001/admin/posts/ . Stopping the server clears all test data.");
