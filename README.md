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
summary or description if the page has no paragraphs.
If Discord falls back to Open Graph, it may show the same image as Bluesky.

## Writing posts and projects

Put each post in `src/md-files/posts/` and each project in `src/md-files/projects/`.
Give each file a `title` in YAML frontmatter. For example, `src/md-files/posts/first-post.md` becomes `/posts/first-post/`.

Set `privat: true` to hide a post or project from site listings and project preview buttons. It defaults to `false`. Anyone with the direct link can still read the page.

```markdown
---
title: First post
date: 2026-12-12
---

This is the body of the post.
```

Posts appear newest first. Undated posts come last. The feed shows the full post when the Markdown body has 500 characters or fewer, excluding front matter. For these posts, only link embeds use the optional `summary`. Longer posts appear in full if they fit within eight lines. Otherwise, the feed shows the `summary` or the first eight lines, followed by a "Read more" link. Replace `public/avatar.png` to change the avatar on every post.

Use standard Markdown for bullets, emphasis, headings, links, images and code. Astro also supports GitHub-flavored Markdown tables and strikethrough. Inline HTML works in repository-authored content. [Astro Markdown guide](https://docs.astro.build/en/guides/markdown-content/)

| Syntax | Result |
| --- | --- |
| `++underlined++` or `<u>underlined</u>` | Underlined text |
| `---` on its own line after a blank line | Divider |
| `--` | Em dash |
| `\|\| spoiler \|\|` | Click or press Enter to reveal the spoiler |
| `[glitchy text]{glitch}` | Glitch effect |
| `->`, `--->`, `——->`, `<->`, `<=>`, `...` | →, ⟶, ⟶, ↔, ⇔, … |
| `-# Smaller text` | Small gray paragraph |
| `@[Image description](/cdn/example.webp)` | Image with alt text |
| `@[Video title](/videos/example.mp4)` | Video player |

`glitch` is the available text effect. Use plain text inside the custom inline markers. Use inline code to show the markers literally.

Media mentions accept root-relative paths and HTTP or HTTPS URLs. Put site media in `public/` and omit `public` from the URL. Video mentions support MP4, WebM, OGV and YouTube watch or share links. Image mentions use the file extension to recognize images.

Store images in `public/cdn/` and use `/cdn/` paths in `src/md-files/md-media.yml`.
Set `stars_shape: anytype` in project front matter to choose the header. The options are `blob face`, `circle`, `raining stars`, `twitter bird`, `eleven`, `vsq`, and `anytype`. Projects default to `eleven`.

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

Write `@blobui-settings` or `@blobui-tour` in a post or project to embed the corresponding file. IDs are case-sensitive and can contain letters, digits, hyphens and underscores. Each ID must start with a letter or digit and be unique across both sections. Unknown mentions stay as text. Use `alt: ""` for a decorative image.

Start a blockquote with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` to create a GitHub-style alert.

```markdown
> [!NOTE]
> Add the alert text here.
```
