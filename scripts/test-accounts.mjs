import nodemailer from "nodemailer";
import { createHash } from "node:crypto";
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
  const login = async (username, status = 200, secret = password) => {
    const response = await request("/api/login", status, "guest=1", new URLSearchParams({ username, password: secret }));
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
  await request(accounts, 200, "", { action: "create", username: "Testificate", password, permissions: ["post_creation"] });
  const profiles = async () => (await request("/api/profiles", 200, "guest=1")).json();
  assert.ok((await profiles()).includes("testificate"));
  const page = await request(profile, 200, "guest=1");
  const profileHtml = await page.text();
  assert.match(profileHtml, /data-shape="horizon"/);
  assert.match(profileHtml, /https:\/\/astro.build\/favicon.svg/);
  assert.equal(parse(profileHtml).querySelector("a.user-mention").text, "@PainterFlow11");
  assert.match(profileHtml, /src="\/testificate.png"/);
  assert.match(page.headers.get("cache-control"), /no-store/);
  assert.match(await (await request("/profile-tests/", 200, "guest=1")).text(), /href="\/testificate\/"/);
  const testificate = await login("testificate");
  await request("/api/settings", 200, testificate, { setting: "private", value: true });
  assert.ok(!(await profiles()).includes("testificate"));
  await request(profile, 404, "guest=1");
  await request(profile, 200, testificate);
  assert.ok((await (await request("/api/profiles", 200, testificate)).json()).includes("testificate"));
  assert.equal((await (await request("/api/session", 200, testificate)).json()).profile, profile);
  await request("/api/settings", 200, testificate, { setting: "private", value: false });
  await request("/dashboard/logs", 403, testificate);
  const legacy = await request("/dashboard/?tab=audit&q=change", 302);
  assert.equal(legacy.headers.get("location"), "/dashboard/logs?q=change");
  const settingsPage = parse(await (await request("/dashboard/settings", 200)).text());
  const nav = settingsPage.querySelector('nav[aria-label="Dashboard"]');
  const links = nav.querySelectorAll("a").map(link => link.getAttribute("href"));
  assert.deepEqual(links, ["/", "/dashboard/settings", "/dashboard/stats", "/dashboard/users", "/dashboard/logs"]);
  assert.ok(settingsPage.querySelector('.settings a[href="/painterflow11/"] img.site-avatar.inline'));
  for (const href of links.slice(1)) {
    const page = parse(await (await request(href, 200)).text());
    assert.equal(page.querySelector('nav a[aria-current="page"]').getAttribute("href"), href);
  }
  await request("/socials/", 200, "guest=1");
  const ownerHtml = await (await request("/painterflow11/", 200, "guest=1")).text();
  for (const folder of ["painterflow11/mc-skins", "capes"]) {
    assert.ok(ownerHtml.includes(`data-src="/cdn/socials/${folder}/`), `Missing ${folder} on owner profile`);
  }
  for (const username of ["Alice", "Bob"]) {
    await request(accounts, 200, "", { action: "create", username, password, permissions: ["post_creation"] });
  }
  const alice = await login("alice");
  await request("/alice/", 404, "guest=1");
  const bob = await login("Bob");
  const reveal = "/api/issued-password";
  await request(reveal, 403, alice, { username: "Bob" });
  assert.equal((await (await request(reveal, 200, alice, {})).json()).password, password);
  assert.equal((await (await request(reveal, 200, "", { username: "Bob" })).json()).password, password);
  const grid = await (await request("/dashboard/users", 200)).text();
  assert.match(grid, /data-name="Alice"/);
  assert.match(grid, /No socials page/);
  const id = "Bob";
  const grant = { action: "update", id, permissions: ["post_management"] };
  await request(accounts, 403, alice, grant);
  await request(accounts, 400, "", { ...grant, permissions: ["admin"] });
  await request("/dashboard/stats", 403, bob);
  await request(accounts, 200, "", { ...grant, permissions: ["dashboard", "post_creation"] });
  await db.exec("UPDATE editor_sessions SET device = 'Owner device' WHERE github_id = 1");
  const dashboard = await (await request("/dashboard/settings", 200, bob)).text();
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
  const list = async user => (await (await request("/api/editor-posts", 200, user)).json()).posts;
  assert.deepEqual(await list(alice), [{ slug: "mine", title: "Mine", privat: true }]);
  const preview = await request("/api/posts", 200, alice, { action: "preview", slug: "mine", body: "Preview @u:Testificate" });
  assert.match((await preview.json()).html, /href="\/testificate\/">@Testificate/);
  await own({ body: "Revised draft" });
  assert.match(await (await request("/posts/drafts/mine/", 200, alice)).text(), /Revised draft/);
  await own({ privat: false });
  await own({ privat: false, body: "Published edit" });
  const published = parse(await (await request("/posts/mine/", 200, "guest=1")).text());
  assert.match(published.text, /Published edit/);
  assert.equal(published.querySelector("span.author").text, "Alice");
  assert.ok(published.querySelector('span.profile img[src="/account.svg"]'));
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

  await request("/api/posts", 200, testificate, post);
  const identity = (await db.query("SELECT slug, revision, extract(epoch FROM created_at)::text AS created FROM posts")).rows[0];
  assert.deepEqual(await list(bob), []);
  await request("/api/posts", 409, bob, { ...post, ...identity, body: "Wrong author" });
  await request("/posts/drafts/test/", 404, bob);
  await request("/admin/posts/?edit=test", 404, bob);
  await request("/api/posts", 409, bob, { ...identity, action: "delete" });
  await request(accounts, 200, "", grant);
  assert.deepEqual(await list(bob), [{ slug: "test", title: "Test", privat: true }]);
  const checkAuthor = async (path, viewer) => {
    const html = parse(await (await request(path, 200, viewer)).text());
    assert.equal(html.querySelector('a.author[href="/testificate/"]').text.trim(), "Testificate");
    assert.ok(html.querySelector('a[href="/testificate/"] img[src="/testificate.png"]'));
  };
  await checkAuthor("/posts/drafts/test/", bob);
  await request("/api/posts", 200, bob, { ...identity, ...post, privat: false,
    body: "#sample @u:PainterFlow11 @u:Bob `@u:Testificate`" });
  for (const path of ["/posts/test/", "/api/news", "/posts/"]) await checkAuthor(path, "guest=1");
  const results = async q => parse(await (await request("/posts/?q=" + encodeURIComponent(q), 200, "guest=1")).text());
  const match = await results("@TESTIFICATE #sample");
  assert.equal(match.querySelector('a.user-mention[href="/painterflow11/"]').text, "@PainterFlow11");
  assert.equal(match.querySelector("span.user-mention").text, "@Bob");
  assert.equal(match.querySelector("code").text, "@u:Testificate");
  assert.equal((await results("@Bob #sample")).querySelector(".author"), null);
  assert.deepEqual(await list(alice), []);
  assert.deepEqual(await list(bob), [{ slug: "test", title: "Test", privat: false }]);
  assert.deepEqual(await list(testificate), await list(bob));
  await request("/admin/posts/?edit=test", 404, alice);
  await request("/api/posts", 409, alice, { ...post, ...identity, revision: 2 });
  const remove = { ...identity, revision: 2, action: "delete" };
  await request("/api/posts", 409, alice, remove);
  await request("/api/posts", 200, bob, remove);

  // The local admin uses the real reservation, upload and registration routes.
  const paperclip = async (path, user) => parse(await (await request(path, 200, user)).text()).querySelector("#attach");
  for (const path of ["/posts/", "/admin/posts/"]) {
    assert.ok((await paperclip(path, alice)).hasAttribute("disabled"));
    assert.ok(!(await paperclip(path, "")).hasAttribute("disabled"));
  }
  const upload = { action: "upload", mime: "application/octet-stream", size: 4 };
  const file = await (await request("/api/posts", 200, "", upload)).json();
  const put = cookie => fetch(origin + "/api/media/" + file.id, {
    method: "PUT", headers: { origin, cookie, "Content-Type": upload.mime }, body: "test",
  });
  assert.equal((await put(alice)).status, 403);
  assert.equal((await put("")).status, 204);
  const register = { action: "register", id: file.id, filename: "test.bin", mime: upload.mime, name: "sampleFile", alt: "Test" };
  await request("/api/posts", 200, "", register);
  const deleteFile = { action: "deleteFile", id: file.id };
  for (const user of [alice, bob]) {
    await request("/api/library", 403, user);
    await request("/cdn/posts/" + file.id, 404, user);
    for (const action of [upload, register, { ...register, action: "editFile" }, deleteFile])
      await request("/api/posts", 403, user, action);
    await request("/api/posts", 403, user, { action: "preview", body: "@sampleFile" });
  }
  for (const body of ["@sampleFile", "@blobui", "![file](/cdn/posts/" + file.id + ")"])
    await request("/api/posts", 403, alice, { ...post, body });
  await request("/api/posts", 200, alice, { action: "preview", body: "Code: `@sampleFile`" });
  const attached = { ...post, title: "Attached", body: "@sampleFile" };
  await request("/api/posts", 200, "", attached);
  assert.ok((await paperclip("/admin/posts/?edit=attached", bob)).hasAttribute("disabled"));
  const saved = (await db.query("SELECT slug, revision, extract(epoch FROM created_at)::text AS created FROM posts")).rows[0];
  await request("/api/posts", 403, bob, { ...attached, ...saved, body: "Removed" });
  await request("/api/posts", 403, bob, { ...attached, ...saved, privat: false });
  await request("/api/posts", 200, bob, { ...attached, ...saved, body: "Edited @sampleFile" });
  await request("/api/posts", 200, "", { ...attached, ...saved, revision: 2, privat: false });
  await request("/cdn/posts/" + file.id, 200, "guest=1");
  await request("/api/posts", 200, "", { ...saved, revision: 3, action: "delete" });
  await request("/api/posts", 200, "", deleteFile);
  await request("/api/posts", 200, bob, { ...post, title: "Managed draft" });

  await request(accounts, 200, "", { action: "delete", id: "Testificate" });
  await request(profile, 404, "guest=1");
  assert.ok(!(await profiles()).includes("testificate"));
  await request(accounts, 200, "", { ...grant, username: "Bobby" });
  assert.equal((await (await request("/api/session", 200, bob)).json()).renamed, "Bobby");
  await request(accounts, 200, "", { ...grant, id: "Bobby", username: "Bob" });
  const reset = { ...grant, password: crypto.randomUUID() };
  await request(accounts, 403, "guest=1", reset);
  await request(accounts, 400, "", { ...reset, password: "short" });
  await request(accounts, 200, "", reset);
  assert.equal((await (await request("/api/session", 200, bob)).json()).signedIn, false);
  await login("Bob", 401);
  await login("Bob", 200, reset.password);
  await request(accounts, 200, "", { action: "delete", id });
  assert.equal((await (await request("/api/session", 200, bob)).json()).signedIn, false);
  for (const status of [401, 401, 429]) await login("unknown", status);
  await login("Alice", 429);
  await db.exec("UPDATE login_attempts SET expires_at = now() - interval '1 second'");
  await login("Alice");
  const history = await (await request("/dashboard/logs?q=%40Alice+%23draft_edit", 200)).text();
  const diff = parse(history);
  assert.ok(diff.querySelectorAll('[data-mark="+"] code').some(line => line.text === "Revised draft"));
  assert.ok(diff.querySelectorAll('[data-mark="-"] code').some(line => line.text === "Private @photo"));
  assert.doesNotMatch(history, /@Bob/);
  const event = (await db.query("SELECT id::text FROM audit_log WHERE action = 'draft_creation' ORDER BY audit_log.id DESC LIMIT 1")).rows[0].id;
  await request("/api/audit", 403, alice, { event, action: "delete" });
  await request("/api/audit", 200, "", { event, action: "delete" });
  await request("/api/audit", 409, "", { event, action: "delete" });
  const aliceId = (await db.query("SELECT id::text FROM accounts WHERE username = 'Alice'")).rows[0].id;
  const switchUser = { action: "login", id: "Alice" };
  await request(accounts, 404, "", { action: "login", id: "1" });
  await request(accounts, 404, "", { action: "login", id });
  await request(accounts, 403, "guest=1", switchUser);
  assert.match(await (await request("/dashboard/users", 200)).text(), /id="login-user"/);
  const switched = await request(accounts, 200, "", switchUser);
  const session = switched.headers.getSetCookie().find(value => value.startsWith("editor=")).split(";")[0];
  assert.equal((await (await request("/api/session", 200)).json()).signedIn, false);
  await db.query("UPDATE accounts SET permissions = ARRAY['user_management'] WHERE id = $1", [aliceId]);
  assert.doesNotMatch(await (await request("/dashboard/users", 200, session)).text(), /id="login-user"/);
  await request(accounts, 403, session, { action: "login", id });
  await request(accounts, 404, session, reset);
  await request(accounts, 200, session, { action: "create", username: "Temp", password, permissions: [] });
  const managerGrid = await (await request("/dashboard/users", 200, session)).text();
  assert.ok(!managerGrid.includes(password));
  assert.equal((await (await request(reveal, 200, session, { username: "Temp" })).json()).password, password);
  await request(accounts, 200, session, { action: "delete", id: "Temp" });
  const removed = (await db.query("SELECT event::text FROM removed_accounts")).rows[0];
  await db.exec("UPDATE accounts SET permissions = ARRAY['user_management','audit_log']");
  await request("/api/audit", 200, session, { ...removed, action: "restore", password });
  await request("/api/settings", 200, session, { setting: "alerts", value: true });
  const actor = await login("Temp");
  await request("/api/settings", 403, actor, { setting: "alerts", value: true });
  await request("/api/settings", 200, actor, { request: "username" });
  await request("/api/settings", 200, actor, { request: "password" });
  const inbox = await (await request("/dashboard/settings", 200, session)).text();
  assert.match(inbox, /Change username/);
  assert.match(inbox, /Change password/);
  assert.doesNotMatch(await (await request("/dashboard/settings", 200, actor)).text(), /change=password/);
  const temp = (await db.query("SELECT id FROM accounts WHERE username = 'Temp'")).rows[0];
  const transport = nodemailer.createTransport;
  process.env.ICLOUD_APP_PASSWORD = "test-only";
  process.env.ICLOUD_SMTP_USER = "private-login@example.com";
  process.env.ICLOUD_EMAIL = "public-sender@example.com";
  let message, config;
  nodemailer.createTransport = options => {
    config = options;
    return { sendMail: async mail => { message = mail; } };
  };
  try {
    await request("/api/email", 200, actor, { email: "temp@example.com" });
    assert.equal(message.to.address, "temp@example.com");
    assert.equal(config.auth.user, "private-login@example.com");
    assert.equal(message.from.address, "public-sender@example.com");
    assert.deepEqual(message.envelope, { from: "public-sender@example.com", to: "temp@example.com" });
    assert.ok(!JSON.stringify(message).includes("private-login@example.com"));
    const token = message.text.split("/email-verify/")[1].slice(0, 43);
    assert.ok(message.html.includes(origin + "/email-verify/" + token));
    assert.match(token, /^[\w-]{43}$/);
    const page = await request("/email-verify/" + token, 200, actor);
    assert.equal(page.headers.get("referrer-policy"), "no-referrer");
    await request("/api/email", 400, session, { token });
    await request("/api/email", 200, actor, { token });
    await request("/api/email", 400, actor, { token });
    await request("/api/email", 200, actor, { email: "change@example.com" });
    const settings = await (await request("/dashboard/settings", 200, actor)).text();
    assert.match(settings, /value="temp@example.com"/);
    await request("/api/email", 200, actor, { token: message.text.split("/email-verify/")[1].slice(0, 43) });
    assert.match(await (await request("/dashboard/users", 200, session)).text(), /data-email="change@example.com"/);
    assert.match(await (await request("/dashboard/settings", 200, actor)).text(), /Your email address has changed/);
    const logs = async q => (await request("/dashboard/logs?q=" + q, 200, actor)).text();
    await db.exec("UPDATE accounts SET permissions = ARRAY['audit_log'] WHERE username = 'Temp'");
    for (const action of ["email_verified", "email_changed"]) {
      const masked = await logs("%23" + action);
      assert.match(masked, /••••••••/);
      assert.doesNotMatch(masked, /(?:temp|change)@example.com/);
    }
    assert.match(await logs("change%40example.com"), /No events found/);
    await db.exec("UPDATE accounts SET permissions = ARRAY[]::text[] WHERE username = 'Temp'");
    assert.match(await (await request("/dashboard/logs?q=%23email_changed", 200, session)).text(), /change@example.com/);
  } finally {
    nodemailer.createTransport = transport;
  }
  const options = await request("/api/passkeys", 200, actor, { action: "register" });
  assert.equal((await options.json()).rp.id, new URL(origin).hostname);
  assert.match(options.headers.get("set-cookie"), /passkey-register=/);
  const bucket = createHash("sha256").update("account:user:" + temp.id).digest("hex");
  await db.query("UPDATE request_limits SET hits = 25, minute = minute + 1 WHERE bucket = $1", [bucket]);
  await request("/api/settings", 429, actor, { request: "password" });
  assert.match(await (await request("/dashboard/settings", 200, session)).text(), /@Temp hit the account rate limit/);
  const token = createHash("sha256").update(crypto.randomUUID()).digest("base64url");
  const digest = createHash("sha256").update(token).digest("base64url");
  await db.query("INSERT INTO backup_downloads(account, token_hash, expires_at) VALUES ($1, $2, now())", [temp.id, digest]);
  const downloadPage = await request("/security-keys/" + token, 200, "guest=1");
  assert.equal(downloadPage.headers.get("referrer-policy"), "no-referrer");
  const download = (status) => request("/api/backup-download", status, "guest=1", { token });
  await download(400);
  await db.query("UPDATE backup_downloads SET expires_at = DEFAULT WHERE account = $1", [temp.id]);
  const attachment = await download(200);
  assert.match(attachment.headers.get("content-disposition"), /attachment;.*\.txt/);
  const codes = (await attachment.text()).trim().split("\r\n");
  assert.equal(new Set(codes).size, 8);
  await download(400);
  const recovery = { action: "backup", code: codes[0] };
  const recovered = await request("/api/passkeys", 200, "guest=1", recovery);
  const recoveredCookie = recovered.headers.getSetCookie().find(value => value.startsWith("editor=")).split(";")[0];
  assert.match(await (await request("/dashboard/settings", 200, recoveredCookie)).text(), /@Temp</);
  await request("/api/passkeys", 401, "guest=1", recovery);
  await request(accounts, 200, session, { action: "update", id: "Temp", password: crypto.randomUUID(), permissions: [] });
  const updatedInbox = await (await request("/dashboard/settings", 200, session)).text();
  assert.doesNotMatch(updatedInbox, /Change password/);
  assert.match(updatedInbox, /Change username/);
  const notices = await db.query("SELECT message FROM notifications WHERE recipient = $1", [temp.id]);
  assert.ok(notices.rows.some(row => row.message.includes("reset your password")));
  const proof = switched.headers.getSetCookie().find(value => value.startsWith("switch-proof="));
  assert.match(proof, /HttpOnly/i);
  const pair = session + "; " + proof.split(";")[0];
  assert.equal((await (await request("/api/session", 200, session)).json()).switched, true);
  assert.doesNotMatch(updatedInbox, /Owner device|This device/);
  const change = (await db.query("SELECT event::text FROM issued_changes ORDER BY event DESC LIMIT 1")).rows[0];
  const historyRequest = { action: "passwords", event: change.event };
  const values = await (await request("/api/audit", 200, session, historyRequest)).json();
  assert.equal(values.before, password);
  assert.ok(values.after && values.after !== password);
  await db.exec("UPDATE accounts SET permissions = ARRAY['audit_log'] WHERE username = 'Alice'");
  await request("/api/audit", 403, session, historyRequest);
  await request("/api/switch-back", 403, session, {});
  await request("/api/switch-back", 403, alice + "; " + proof.split(";")[0], {});
  const back = await request("/api/switch-back", 303, pair, {});
  const restored = back.headers.getSetCookie().find(value => value.startsWith("editor=")).split(";")[0];
  assert.match(await (await request("/dashboard/users", 200, restored)).text(), /id="login-user"/);
  await request("/api/switch-back", 403, pair, {});
  console.log("Account checks passed");
}
