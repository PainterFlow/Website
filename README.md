# painterflow.github.io
My Own Website

## Sharing links

Run `npm run dev` and open [Embed tests](http://localhost:3000/embed-tests/).
The browser fetches each local page and checks the preview data and images.
Refresh after edits. The cards approximate each platform's layout. They cannot
test crawler access, cached previews or the platform's own rendering.
The production build excludes this route.

Bluesky uses the 1200 by 630 Open Graph image in `public/blob-face-preview.jpg`.
X uses the original `public/blob-face.jpg`.
Discord reads the Components V2 preview in `src/components/LinkPreview.astro`.
Posts and projects use the first 180 characters of paragraph text, or the
summary or description if the page has no paragraphs. Without either, they use
the remaining text, such as lists and headings.
If Discord falls back to Open Graph, it may show the same image as Bluesky.

## Email and passkeys

The preview branch build applies migrations 013 through 017. Other environments need `db/015-passkeys.sql`, `db/016-email-links.sql` and `db/017-notification-actions.sql` once after migration 014.
Set `SITE_URL` to the exact sign-in origin. Use HTTPS outside localhost.
Each hostname has its own passkeys.

Set `ICLOUD_EMAIL` to the public sender (a regular iCloud Mail alias) and
`ICLOUD_SMTP_USER` to the private iCloud Mail login. They must be distinct.
Set `ICLOUD_APP_PASSWORD` to an app-specific password. Keep the login and password
in the ignored `.env` or deployment's server environment; never expose them in client code.
The sender needs outbound STARTTLS access to smtp.mail.me.com on port 587.
Run `npm run test:emails -- --dry-run` to inspect both templates without sending mail.
To send samples, set `TEST_EMAIL_RECIPIENT` to an explicit controlled test inbox and
run `npm run test:emails`. Sample links never work. Inspect received message headers
before enabling mail for other users to verify the private address is not exposed.

Verify an email in dashboard settings before adding a passkey. Verification links
work once in the requesting session and expire after ten minutes.
Each registration invalidates previous codes and emails a one-time download link
valid for 24 hours. Opening it generates eight single-use codes in a text file.
Both links require JavaScript. Only hashes are stored in the database.
If SMTP rejects the message, registration rolls back. The sign-in page accepts one
backup code without a username or password.

## Testing the editor locally

Run `npm run dev:dashboard` for a [local dashboard](http://localhost:3002/dashboard/) with three fake devices and a year of sample traffic. Use `npm run dev:dashboard -- --empty` to test without views. Restart to reset the temporary database.

Run `npm run dev:editor` and open [the local editor](http://localhost:3001/admin/posts/). This command starts an empty, temporary PostgreSQL database and signs you in as a test editor. Posts and uploads stay in memory until the process exits. Use `npm run dev` for the regular GitHub login flow.

## Setting up publishing

Vercel runs the Astro server routes. GitHub Pages can only host static files.
Use a separate database and private Blob store for development. Keep production credentials out of untrusted previews.

1. Connect PostgreSQL to Vercel. Run [001](db/001-posts.sql), [002](db/002-post-maintenance.sql), [003](db/003-search-and-limits.sql), [004](db/004-attachment-library.sql), [005](db/005-post-redirects.sql), [006](db/006-post-alignment.sql), [007](db/007-session-device.sql), [008](db/008-traffic.sql), [009](db/009-daily-traffic.sql), [010](db/010-hourly-traffic.sql) and [011](db/011-post-push.sql) in order in the database SQL console. Apply only missing migrations. Migration 010 adds hourly counters and aggregates non-bot views by country using Vercel country codes. Hourly and country data start with this migration. Migration 009 records daily traffic in UTC starting when you apply it. Earlier counts remain in the all-time totals. Migration 008 adds aggregate public page and bot view counters and stores the IP address and approximate location at sign-in until the session is deleted. Counts include page loads that request the tracking image. Bot detection uses the user agent. Pause editor writes during migration 004. It copies existing uploads into the shared library and preserves handles in saved posts. Older public pages work before migration 004, but the new editor requires it. Migration 005 lets post slugs change without breaking attachment links and stores temporary redirects. Migration 003 requires pg_trgm and enables indexed substring searches and shared request limits. Until then the site uses per-instance limits. Set DATABASE_URL to the pooled connection string with TLS enabled.
2. Connect a private Vercel Blob store and set BLOB_READ_WRITE_TOKEN. Use a separate private store for each database. Enable the read-write token when connecting the store and redeploy. PostgreSQL holds metadata and links. Vercel Blob holds the file bytes. The /cdn/posts/<id> route checks visibility before streaming the file. The public/cdn directory is for static assets only. Preview cleans up expired uploads on subsequent uploads and deletions.
3. Set SITE_URL to the exact site origin, without a path. Create a GitHub OAuth app with that origin followed by /api/github as its callback URL. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.
4. Set EDITOR_GITHUB_IDS to the numeric id at https://api.github.com/users/PainterFlow. GitHub sign-in requires the PainterFlow account and this single ID. An empty value or a list denies access.
5. Redeploy after changing variables. Locally, copy .env.example to .env and use a separate OAuth app with http://localhost:3000/api/github as its callback. Enable access to System Environment Variables in the Vercel project. Redirects use VERCEL_DEPLOYMENT_ID, VERCEL_GIT_COMMIT_SHA or VERCEL_URL to end on the next deployment. Without those values, only the one-week expiry applies.
6. Set CRON_SECRET to a long random value on Vercel. The daily job in vercel.json calls /api/maintenance at 03:15 UTC. It deletes expired sessions and up to 500 expired upload records and their files per run. It retries failed storage deletions on the next run. Uploads abandoned before migration 002 have no records and need a separate storage review.

The application limits requests per client IP per minute on each Vercel instance. It allows 20 login requests, 120 editor writes, 120 page requests and 600 media requests. Configure Vercel Firewall for limits across instances.

Run [migration 012](db/012-image-variants.sql) as the table owner before deploying. Vercel builds on main and preview retry unfinished conversions. The editor keeps originals in private Blob storage and creates smaller WebP copies for static JPEG, PNG and GIF uploads and video posters when possible.

Vercel caches public images for 60 seconds after a visibility check. Post edits and deletions purge the post-images tag. If a purge fails or you edit PostgreSQL directly, previously public images may remain available until expiry. Draft responses use no-store.

The feed shows 12 posts per page. Posts longer than 500 characters use a summary or a generated excerpt. Save older posts again to generate missing excerpts and store media visibility. Until then, the server checks older media against the rendered post on each request.

## Writing posts and projects

## Accounts and profiles

Apply [migration 013](db/013-accounts.sql) and [migration 014](db/014-dashboard.sql) after 012 before deploying accounts. The Vercel preview branch runs both migrations on its own preview database during the build. Production requires a separate migration.

Sign in at /login/. PainterFlow11 uses GitHub. The local editor and PainterFlow11 have permanent admin access. A user manager can create password accounts, grant any non-admin permission and remove other accounts. Deletion signs out all devices and leaves posts under "Deleted user". Sessions last 12 hours. Three consecutive password failures within an hour of each other block sign-in from that IP for one hour.

Every signed-in account can open Settings and manage devices. Use `dashboard` for traffic, `user_management` for Users and `audit_log` for audit history. Audit history includes draft content and previous post revisions. Only grant it to people who can read private drafts. Grant `post_creation` for writing and editing your own posts. The editor lists only your own drafts and published posts unless you have `post_management`, which includes post creation and lets you manage other authors' work too. Managers can reset other password accounts and rename them. Either change ends active sessions. Account actions use the username. An internal sequence keeps post ownership stable across renames.

By default, the server stores only salted scrypt verifiers. Setting `ISSUED_PASSWORD_KEY` to a separate random 32-byte key encoded as 64 hex digits enables reversible storage of newly issued passwords. This lets users and user managers view those passwords. Anyone with the key and database access can recover them. Existing hashes cannot be displayed. Changing the key leaves sign-in working but requires a reset to view an older password. The temporary editor generates its own key on startup.

Dashboard messages appear in Settings. Browser delivery uses the existing VAPID settings and requires an active session on the subscribed device. The audit bell covers signed-in account limits and admin sign-ins where the device and IP combination differs from previous sessions.

To add a profile, copy [painterflow11.md](src/md-files/socials/painterflow11.md) to a lowercase username in the same folder. Set the title, local icon path, description and links. Use `git`, `discord`, `bluesky`, `x`, `youtube` or `minecraft` as the type and supply a handle and HTTPS URL.

Write `@u:username` in posts, project Markdown and project descriptions. Readers see `@username` with a link when the account has a socials page. Search posts with `@username #tag` to filter by author and hashtag. Plain `@filename` in Markdown still refers to media.

The new user dialog previews the matching icon as you type. A deployed profile returns 404 until an account matches its filename, ignoring case. Deleting the account hides the page immediately. PainterFlow11 uses the built-in GitHub account. The [Testificate sample](src/md-files/socials/testificate.md) has its own copy of the favicon and does not create an account.

Run `npm run test:accounts` with an isolated local database. Development and preview builds include /account-tests/ for checking the current session and /profile-tests/ for comparing bylines.

## Writing posts

Only admins can browse the post file library, add or change file mentions and embeds, upload files, edit file details or delete files. Post managers can edit text around existing attachments. An admin must publish drafts containing private uploads. Readers can access files on published posts.

Sign in at /admin/posts/. Save a draft to read it at /posts/drafts/SLUG/ or publish to /posts/SLUG/. The first save sets the URL using the title. Saving a changed title updates the URL. An old public URL redirects only in the deployment that created it and for at most one week. Choose a post below the editor to edit it. Moving a public post to drafts removes public access. It cannot revoke copies or old deployments.

Open the paperclip to search the shared library. Click a handle to insert it or copy it to the clipboard. Uploads up to 100 MiB enter the library immediately. Before uploading a static PNG, JPEG or WebP, the editor tries a full-resolution WebP in a browser worker. If necessary, it also tries re-encoding a PNG as PNG. It keeps only smaller results that pass a decoded pixel comparison. PNG and WebP require an exact match. JPEG allows small differences. Unsupported images and failed conversions keep the original file. You can rename a handle or change its description across posts. Saved posts keep their old handles. Every post can reference up to 50 files.

Only files used in published posts are public. Removing the last public mention makes the file private. Deleting a post leaves the file in the library. Remove all saved references before deleting a file. The cleanup job removes deleted files and abandoned uploads. Posts render supported images and videos inline and offer other files as downloads. The first inline attachment outside a spoiler supplies the social preview. For videos, the editor tries to capture a JPEG for image cards.

Preview and published posts use the same Markdown rules. Raw HTML is disabled for database posts.

Projects still use Markdown files with a title in YAML frontmatter under src/md-files/projects/. Setting privat to true hides a project from listings but anyone with its link can read it.

Posts appear newest first. The feed shows the full post when the Markdown body has 500 characters or fewer, excluding surrounding whitespace. For these posts, only link embeds use the optional `summary`. Longer posts appear in full if they fit within eight lines. Otherwise, the feed shows the `summary` or the first eight lines, followed by a "Read more" link. Replace `public/avatar.png` to change the avatar on every post.

Use standard Markdown for bullets, emphasis, headings, links, images and code. Astro also supports GitHub-flavored Markdown tables and strikethrough. Inline HTML works in repository-authored content. [Astro Markdown guide](https://docs.astro.build/en/guides/markdown-content/)

| Syntax | Result |
| --- | --- |
| `__underlined__` in posts or `<u>underlined</u>` in static Markdown | Underlined text |
| `---` on its own line after a blank line | Divider |
| `--` or `---` inside text | Em dash |
| `\|\| spoiler \|\|` | Click or press Enter to reveal the spoiler |
| `->`, `--->`, `——->`, `<->`, `<=>`, `...` | →, ⟶, ⟶, ↔, ⇔, … |
| `-# Smaller text` | Small gray paragraph |
| `@[Image description](/cdn/example.webp)` | Image with alt text |
| `@[Video title](/videos/example.mp4)` | Video player |

Use inline code to show the markers literally.

Media mentions accept root-relative paths and HTTPS URLs. Put site media in `public/` and omit `public` from the URL. Video mentions support MP4, WebM, OGV and YouTube watch or share links. Image mentions use the file extension to recognize images.

Store images in `public/cdn/` and use `/cdn/` paths in `src/md-files/md-media.yml`.
Set `stars_shape` in project or socials Markdown front matter. Choose `blob face`, `red blobface`, `circle`, `raining stars` (`horizon`), `twitter bird` (`bird`), `eleven`, `vsq`, `anytype`, `question`, `dynamic island`, `404`, `mizius`, `critism`, `settings`, `users`, `stats` or `audit`. Projects default to `eleven` and profiles to `circle`. The public stats effect uses sample curves.

Set `preview: blobui-settings` in project front matter to reuse the image and alt text below on the homepage.

```yaml
images:
  blobui-settings:
    src: /cdn/blobui-settings.webp
    alt: BlobUI settings panel
videos:
  blobui-tour:
    src: /videos/blobui-tour.mp4
    title: BlobUI settings tour
```

For a download, add a files section to the same registry. Use a same-origin path for the browser download attribute.

```yaml
files:
  sample:
    src: /cdn/sample.zip
    title: Sample project.zip
```

Write `@sample` to display a download link. Write `@blobui-settings` or `@blobui-tour` in a post or project to embed the corresponding file. IDs are case-sensitive and can contain letters, digits, hyphens and underscores. Each ID must start with a letter or digit and be unique across all sections. Unknown mentions stay as text. Use `alt: ""` for a decorative image.

Start a blockquote with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` to create a GitHub-style alert.

```markdown
> [!NOTE]
> Add the alert text here.
```

Use the alignment menu beside the paperclip to align the entire post body. Migration 006 stores this setting separately from Markdown.

For projects and other Markdown files, set `alignment: center` or `alignment: right` in the YAML frontmatter. The default is `left`.

## Post notifications

Apply migration 011. Run `npx web-push generate-vapid-keys` once per environment. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel and set VAPID_SUBJECT to a public HTTPS contact URL or a mailto address. Keep the private key secret and stable. Redeploy and use the HTTPS origin configured in SITE_URL. The bell registers this browser for the first publication of each post. Click it again to unsubscribe. On iPhone and iPad, notifications need iOS 16.4 or later and only work after adding the site to the Home Screen. `public/site.webmanifest` makes that possible.
