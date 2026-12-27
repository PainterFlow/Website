import assert from "node:assert/strict";
import { parse } from "node-html-parser";

export async function run(origin, db) {
  const request = async (path, status, cookie = "", data) => {
    const form = data instanceof URLSearchParams;
    const response = await fetch(origin + path, {
      method: data ? "POST" : "GET", redirect: "manual",
      headers: { origin, cookie, ...(!form && data && { "Content-Type": "application/json" }) },
      body: form ? data : JSON.stringify(data),
    });
    assert.equal(response.status, status, path + " returned " + response.status);
    return response;
  };
  const password = crypto.randomUUID();
  const login = async (username, status = 200) => {
    const response = await request("/api/login", status, "guest=1", new URLSearchParams({ username, password }));
    if (status !== 200) return;
    const cookie = response.headers.getSetCookie().find(value => value.startsWith("editor="));
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Max-Age=43200/i);
    return cookie.split(";")[0];
  };
  const accounts = "/api/accounts";
  const profile = "/testificate/";
  await request(profile, 404, "guest=1");
  assert.doesNotMatch(await (await request("/profile-tests/", 200, "guest=1")).text(), /href="\/testificate\/"/);
  await request(accounts, 200, "", { action: "create", username: "Testificate", password, permissions: [] });
  const page = await request(profile, 200, "guest=1");
  assert.match(await page.text(), /src="\/testificate.png"/);
  assert.match(page.headers.get("cache-control"), /no-store/);
  assert.match(await (await request("/profile-tests/", 200, "guest=1")).text(), /href="\/testificate\/"/);
  const sample = (await db.query("SELECT id::text FROM accounts WHERE username = 'Testificate'")).rows[0];
  await request(accounts, 200, "", { action: "delete", id: sample.id });
  await request(profile, 404, "guest=1");
  await request("/painterflow11/", 200, "guest=1");
  for (const username of ["Alice", "Bob"]) {
    await request(accounts, 200, "", { action: "create", username, password, permissions: ["post_creation"] });
  }
  const alice = await login("alice");
  await request("/alice/", 404, "guest=1");
  const bob = await login("Bob");
  const grid = await (await request("/dashboard/", 200)).text();
  assert.match(grid, /data-name="Alice"/);
  assert.match(grid, /No socials page/);
  const id = (await db.query("SELECT id::text FROM accounts WHERE username = 'Bob'")).rows[0].id;
  const grant = { action: "update", id, permissions: ["post_management"] };
  await request(accounts, 403, alice, grant);
  await request(accounts, 400, "", { ...grant, permissions: ["admin"] });
  await request("/dashboard/", 403, bob);
  await request(accounts, 200, "", { ...grant, permissions: ["dashboard", "post_creation"] });
  await db.exec("UPDATE editor_sessions SET device = 'Owner device' WHERE github_id = 1");
  const dashboard = await (await request("/dashboard/", 200, bob)).text();
  assert.match(dashboard, /@Bob/);
  assert.doesNotMatch(dashboard, /Owner device|data-name="Alice"|id="account-dialog"/);
  const post = { action: "save", title: "Test", body: "Private @photo", summary: "", privat: true };
  // Alice has only post_creation. Read the revision and timestamp from her editor.
  await request("/api/posts", 200, alice, { ...post, title: "Mine" });
  const own = async (changes) => {
    const editor = parse(await (await request("/admin/posts/?edit=mine", 200, alice)).text()).querySelector("#editor");
    const { "data-slug": slug, "data-created": created, "data-revision": revision } = editor.attributes;
    await request("/api/posts", 200, alice, { ...post, title: "Mine", slug, created, revision: Number(revision), ...changes });
  };
  const drafts = await (await request("/api/editor-posts", 200, alice)).json();
  assert.deepEqual(drafts.posts, [{ slug: "mine", title: "Mine", privat: true }]);
  const preview = await request("/api/posts", 200, alice, { action: "preview", slug: "mine", body: "Preview" });
  assert.match((await preview.json()).html, /Preview/);
  await own({ body: "Revised draft" });
  assert.match(await (await request("/posts/drafts/mine/", 200, alice)).text(), /Revised draft/);
  await own({ privat: false });
  await own({ privat: false, body: "Published edit" });
  assert.match(await (await request("/posts/mine/", 200, "guest=1")).text(), /Published edit/);
  await own({ privat: true });
  await request("/posts/mine/", 404, "guest=1");
  await request("/posts/drafts/mine/", 200, alice);
  await own({ privat: false });
  await request("/posts/mine/", 200, "guest=1");
  await own({ action: "delete" });
  await request("/posts/mine/", 404, "guest=1");
  await request("/api/posts", 200, alice, { ...post, title: "Mine" });
  await own({ action: "delete" });
  await request("/posts/drafts/mine/", 404, alice);

  await request("/api/posts", 200, alice, post);
  const identity = (await db.query("SELECT slug, revision, extract(epoch FROM created_at)::text AS created FROM posts")).rows[0];
  await request("/api/posts", 409, bob, { ...post, ...identity, body: "Wrong author" });
  await request("/posts/drafts/test/", 404, bob);
  await request("/admin/posts/?edit=test", 404, bob);
  await request("/api/posts", 409, bob, { ...identity, action: "delete" });
  await request(accounts, 200, "", grant);
  await request("/posts/drafts/test/", 200, bob);
  await request("/api/posts", 403, bob, post);
  await request("/api/posts", 200, bob, { ...identity, ...post, privat: false });
  assert.match(await (await request("/posts/test/", 200, "guest=1")).text(), />Alice</);
  assert.match(await (await request("/api/news", 200)).text(), />Alice</);
  assert.match(await (await request("/posts/", 200, "guest=1")).text(), />Alice</);
  await request("/api/posts", 200, bob, { ...identity, revision: 2, action: "delete" });
  await request(accounts, 200, "", { action: "delete", id });
  assert.equal((await (await request("/api/session", 200, bob)).json()).signedIn, false);
  for (const status of [401, 401, 429]) await login("unknown", status);
  await login("Alice", 429);
  await db.exec("UPDATE login_attempts SET expires_at = now() - interval '1 second'");
  await login("Alice");
  console.log("Account checks passed");
}
