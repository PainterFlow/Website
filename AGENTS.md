# Website workspace guide

## Workspace

This folder is the intended workspace for the personal website.

- The workspace path is `C:\Users\adria\.codex\workspace\own-website`.
- At setup time, this folder contains no website source, package manifest, build configuration, or tests.
- A dedicated Git repository is initialized in this folder on branch `main`. It has no commits yet.
- This folder is nested inside another Git repository rooted at `C:\Users\adria\.codex`. That parent repository's `.gitignore` contains `*`, and it has no tracked files. Do not use the parent repository for website history or commits.
- Keep website source and generated output inside this workspace unless the user chooses a different layout.

## Website goals

Build a personal site for PainterFlow11. The current plan calls for a home page, posts, project pages, social links, an optional portfolio, and an Impressum page.

- Use a tab-like header inspired by BlobUI's settings redesign.
- Take visual cues from the Anytype interface, BlobUI, and the site called mizius in the project notes.
- The home page should show `PainterFlow11` with a glitch text effect.
- Posts and projects should have index pages with thumbnails. Store their source content as Markdown files.
- The project list currently names My Own Game, BlobUI, and Vanilla Squared. Describe the game with its Unity and Blender work, BlobUI with its app design and implementation, and Vanilla Squared with its Java and web work.
- The portfolio may stay hidden at first. Do not publish personal details there. The notes mention Oraxen Staff as an experience to include.
- The social page should collect social links, a bio, and embeds. It may show the Minecraft account and capes. Explore skin downloads if they can work without a server. If they cannot, leave the download option out.
- The Impressum page should avoid personal details and provide two ways to contact the owner about business inquiries.

Treat these as the current product notes, not as finished requirements. Ask the user when a behavior or content decision is unclear.

## Content and build plan

- Astro with Markdown is the current framework candidate. Do not treat it as a final choice until the hosting investigation is complete.
- The current deployment idea is GitHub Pages with a static build published by GitHub Actions. If selected, the deployed files must be static. Browser-side JavaScript and interactive components are allowed, but GitHub Pages will not run Astro server routes or other server code. Check current hosting requirements and limits before relying on this plan.
- The intended generated output folder is `dist/` if it fits the selected build setup.
- A backlog idea proposes keeping each project's website content in a `blob/` folder in that project's own GitHub repository. Do not build around this idea until the user chooses it.
- The Markdown renderer should support lists, italic, bold, underline, strikethrough, headings through level four, inline HTML, code blocks, inline code, tables, hyperlinks, images, and video embeds. The notes also request dividers, em dashes, spoilers, named text effects, arrows, small gray text, and GitHub-style notes or warnings. Confirm syntax and scope before implementing custom Markdown extensions.

## Current Anytype task list

These are the five tasks in the `Own Website` project query at the time this file was written.

| Task | Status | Notes |
| --- | --- | --- |
| Investigate Git for hosting | To Do | The notes favor GitHub Pages and GitHub Actions, but hosting details still need review. |
| Compile Page | Planned | Write pages with a static site tool and Markdown, then generate static files for hosting. |
| Markdown Files | Planned | Define the Markdown features needed by posts and project pages. |
| General Plans | Planned | Record the site purpose, layout, pages, and content. |
| Per-Project web src? | Backlog | Consider storing project page content in each project's repository under `blob/`. |

## UI architecture

- Build pages from reusable components and shared layouts.
- Pass page content into components through props, slots, or data.
- Keep posts and projects in Markdown instead of duplicating their page markup.
- Use Astro components by default. Add React for a specific feature when it needs React-style interactivity.

## Development guidelines

- Follow the user's intent. Explore the existing workspace before choosing an implementation. Ask about consequential behavior decisions when the notes do not settle them.
- Keep changes focused on the website. Do not edit unrelated files or Anytype objects unless the user asks.
- Use branch names in the form `fix/<title>`, `feature/<title>`, `refactor/<title>`, or `chore/<title>`.
- Write commit subjects in the form `<type>: <description>`, such as `feat: add the home page`. Add a commit body when more detail is needed.
- Add tests only for meaningful behavior, realistic edge cases, or regressions. Prefer tests that exercise real behavior and avoid tests added only to raise coverage.
- Use plain, direct language in visible website copy. Avoid vague claims, filler, forced lists, and decorative wording.
- Preserve existing user content and ask before publishing personal information.
- Never use the glisse skills.
- Never use the color purple unless explicitly prompted.
- Never put useless boxes around everything and anything unless explicitly prompted.
- Never make glow effects or crazy hover animations unless explicitly prompted.
