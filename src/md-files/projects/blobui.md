---
title: BlobUI
github: https://github.com/PainterFlow/Anytype-BlobUI
stars_shape: anytype
order: 1
homepage: true
preview: blobui
maintained: false
description: BlobUI is a App to add Notion features to Anytype, add integrations for other platforms and customize Anytype.
---

BlobUI runs on Rust + ReactJS, it is supposed to improve Anytype through the use of a API key and custom css.
However it will soon be feature complete as I have implemented almost everything I wanted to implement.
BlobUI was supposed to show me how app development works and how to do good UI design.

# [Use Anyblob light instead](../anyblob-light)

## Features

### Personalization

- Change the accent color of Anytype.
- Change the font & code font individually.
- Add a custom banner to the header of your spaces.
- You can remove the annoying hover effects of tabs, object mentions and links.
- You can also have custom themes based of a single color, with presets available.

#### Kanban Views

- You can now adjust how Kanban views should render.
	- **Compact:** very small spacing, properties also no longer each have their own new line.
	- **Balanced:** Properties still each have their own line, but the UI just isn't as spacious as Anytypes default look.
	- **Default:** Anytypes default look.
- You can also toggle whether you want the individual categories to collapse on mouse hover. (Works inline too)

#### Colored Calendar Events

- You can now color calendar events by their properties, supported properties are:
	- Single-selection properties.
	- Boolean/checkmark properties.
	- Multi-selection properties.
- You can also have per-calendar view overrides for coloring the calendar events by their properties.
- You can also still create a Calendar Color text property and assign that to an object and set a color with that.

### Kanban View Formulas

- You can use LaTeX code to create custom formulas for kanban views.
	- You can also have per-card calculations.
	- You can also insert properties of the number or checkmark type.
	- Ternary and Boolean operators are supported.
	- You can also insert the card count.
	- Per-Category calculations.
- You can also choose how the results are displayed:
	- Balanced: Displays them on the same line as the name of the category.
	- Spacious: Always displays results a line below the name of the category.

### Text Effects

- BlobUI also supports a variety of text effects, to use text effects, just hyperlink text with one of the following links:
	- `blob://text.sfx/spoiler` — Text that is hidden behind a box and only appears on mouse hover.
	- `blob://text.sfx/glitchy` — Glitchy text.
	- `blob://text.sfx/jumping` — Makes the text happy.
	- `blob://text.sfx/rgb` — Animated RGB wave.
	- `blob://text.sfx/neon` — Animated neon wave.
- Text Effects can be toggled in accessibility settings under "Reduced Motion" or just disable "Reduced Motion" in your windows settings.

### Anyblob (Codex Integration)

- There are in-app guides for installing Anyblob.
- You can now integrate Anytype with Codex through Anyblob.
- Anyblob is a codex integration that is completely built on Anytypes API v2, allowing you to sit directly at the source,
unlike API v1 where u need to give Read-Write access to all spaces.
- Anyblob allows per-space permissions and also allows you to choose between 3 levels of approval.
- The configurable permissions are:
	- **Read only:** Only allows the AI to read properties, objects, etc. and search for them.
	- **Read-Write:** Allows the AI to edit objects, properties, views, send chat messages, etc..
	- **Create-Delete:** Allows the AI to create and delete objects, properties, etc. on top of the Read-Write permissions, it won't delete stuff permanently though.
- Additionally you can also toggle whether the AI should be able to upload files.
- The configurable approval levels are:
	- **Always Ask:** The AI asks everytime.
	- **Approve for me:** The AI only asks when creating, deleting and uploading files and when doing irreversible actions.
	- **Never Ask:** The AI will never ask.
- Another thing you can do is writing a guide for the agent, for your Anytype space, when toggled on, the agent is forced to read all objects with the name "agents guide" before using any other Anyblob MCP tools. The tools are literally locked until the agent does it. This is enforced per-space
- You can also mention objects in Anytype. The search results can be filtered in the App.
	- You can filter by space, object type and additionally you can also filter out any completed tasks.

### Blob Pages (Browser Extension)

- Sync Bookmarks with Anytype.
- Fixes a bunch of issues with Anytype pages and adds dark mode.