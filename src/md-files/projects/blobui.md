---
title: BlobUI
github: https://github.com/PainterFlow/Anytype-BlobUI
stars_shape: anytype
order: 1
homepage: true
preview: blobui
flag: outdated
description: BlobUI is an app that lets you add Notion features to Anytype, add integrations for other platforms and customize Anytype.
---

BlobUI runs on Rust and React. It's supposed to improve Anytype using an API key and custom CSS.
However, it will soon be feature complete as I have implemented almost everything I wanted to implement.
BlobUI was supposed to show me how app development works and how to design a good UI.

# [Use Anyblob Light instead](../anyblob-light)

## Features

### Personalization

- Change the accent color of Anytype.
- Change the regular font and the code font separately.
- Add a custom banner to the header of your spaces.
- You can remove the annoying hover effects on tabs, object mentions and links.
- You can also have custom themes based on a single color, with presets available.

#### Kanban views

- You can now adjust how Kanban views should render.
	- **Compact** uses very little spacing, and properties no longer get a line each.
	- **Balanced** still gives each property its own line, but the UI just isn't as spacious as Anytype's default look.
	- **Default** is Anytype's usual look.
- You can also toggle whether you want the individual categories to collapse when you hover over them. This works inline too.

#### Colored calendar events

- You can now color calendar events based on the following property types.
	- Single-selection properties.
	- Boolean/checkmark properties.
	- Multi-selection properties.
- You can also override the color settings for each calendar view.
- You can still create a Calendar Color text property, assign it to an object and use it to set a color.

### Kanban view formulas

- You can use LaTeX code to create custom formulas for Kanban views.
	- You can also have per-card calculations.
	- You can also insert properties of the number or checkmark type.
	- Ternary and Boolean operators are supported.
	- You can also insert the card count.
	- You can run calculations per category.
- You can also choose how the results are displayed.
	- **Balanced** displays them on the same line as the name of the category.
	- **Spacious** always displays results one line below the name of the category.

### Text effects

- BlobUI also supports a variety of text effects. To use one, just turn your text into a link using one of these URLs.
	- `blob://text.sfx/spoiler` hides the text behind a box until you hover over it.
	- `blob://text.sfx/glitchy` makes the text glitchy.
	- `blob://text.sfx/jumping` makes the text happy.
	- `blob://text.sfx/rgb` adds an animated RGB wave.
	- `blob://text.sfx/neon` adds an animated neon wave.
- You can toggle text effects in the accessibility settings under "Reduced Motion" or just disable "Reduced Motion" in your Windows settings.

### Anyblob integration with Codex

- There are in-app guides for installing Anyblob.
- You can now integrate Anytype with Codex through Anyblob.
- I built Anyblob entirely on Anytype's API v2. With API v1, you had to give Codex read and write access to all your spaces.
- Anyblob lets you set permissions for each space and choose between three levels of approval.
- Here's what each permission lets the AI do.
	- **Read only** lets the AI read and search for properties, objects and so on.
	- **Read-Write** lets the AI edit objects, properties and views, send chat messages and more.
	- **Create-Delete** allows the AI to create and delete objects, properties, etc. on top of the Read-Write permissions. It won't delete stuff permanently, though.
- You can also choose whether the AI should be able to upload files.
- Here's when the AI asks for approval.
	- **Always Ask** means the AI asks every time.
	- **Approve for me** means the AI only asks before creating, deleting or uploading files or doing anything irreversible.
	- **Never Ask** means the AI will never ask.
- Another thing you can do is write a guide for the agent in your Anytype space. If you turn this on, the agent has to read all objects named "agents guide" before using any other Anyblob MCP tools. The tools are literally locked until the agent does it. This applies to each space separately.
- You can also mention objects in Anytype. The search results can be filtered in the app.
	- You can filter by space and object type. You can also filter out any completed tasks.

### Blob Pages browser extension

- Syncs bookmarks with Anytype.
- Fixes a bunch of issues with Anytype pages and adds dark mode.

---

-# Special thanks to @u:the_jan_craft for his big contributions to the project.

