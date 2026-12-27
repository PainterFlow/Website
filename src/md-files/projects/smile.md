---
title: Smile
stars_shape: dynamic island
order: 2
homepage: true
preview:
  type: image
  src: /cdn/smile.png
  alt: Spotlight search and settings below the Smile island
  width: 1088
  height: 612
flag: private
description: Smile ports Dynamic Island and Spotlight to Windows and makes them better.
---

> [!NOTE]
> This project page is not up to date at the moment. I will update it (eventually).

Smile is a private project that ports Dynamic Island and Spotlight from macOS to Windows.
It also modifies Windows to recreate the way Liquid Glass bends light. *More on that later.*
And to top it all off, I built a fully working version of Codex right into Spotlight.

## But why?

There are a few issues with the way we work in Windows.
You see, imagine a room with a desk for every possible job or hobby.
Woodcutting, cooking, programming, engineering and so on.
And then there's you. You're sitting in a chair with wheels, and you gotta roll between the desks.

To save time, we can start by moving the desks we often use together closer to each other.
That's basically what tabs or workspaces on a PC do.

But we can also save time by making the desks themselves easier to work at. That's basically good UI design.
And when we start combining apps, we get great programs like Notion, Slack, Anytype and even Codex.
Apps that can do multiple jobs at once.

But take Codex, for example. We use it at so many different desks, and every time we need it, we gotta roll back to the Codex desk.
Well, what if you had Codex attached to your chair like an iPad?
And that's basically Spotlight and Dynamic Island. You don't even have to switch tabs or waste much RAM.
Dynamic Island is where you read, and Spotlight is where you act.
That was the idea I had when I designed the two. I wanted to copy Apple, but do it my way.

## Features

I had three things in mind when designing Smile.

1. It has to run well. It uses *50 MB when it's doing nothing and about 300 MB when Codex is doing something*.
2. You have to be able to do everything with the keyboard so you don't have to touch your mouse at any point.
3. It has to save everything you type. You should be able to close Spotlight at any point, regardless of what's going on. When you open it again, you're right back where you left off.

A couple of other things are worth mentioning. Spotlight's UI and features are 100% reusable.

Remember how I said I had to modify Windows to get the live Liquid Glass effects?
Windows doesn't give apps access to the backdrop, *the stuff behind your app*. You can only use the default backdrop materials Windows provides.
So I had to modify the Desktop Window Manager, or DWM, to add a new Liquid Glass material.

- Dynamic Island with an expandable clock, media controls and hardware monitoring.
- Spotlight launcher for searching local files and launching applications.
- Native Codex integration with chat history, project selection and model switching.
- Live Codex activity, command previews and usage tracking directly in the island.
- Liquid Glass effects with real-time background rendering.
- Keyboard shortcuts for navigating Spotlight and managing Codex chats.
- Built with Rust, Preact and WebView2.

## Dynamic Island

Hover over the island to expand it. Scroll to switch between the clock, media controls and hardware monitor.

@dynamic-island-clock

@dynamic-island-media

@dynamic-island

## Spotlight

As you type an app or file name, Spotlight shows matching results. Use the arrow keys to move through them.

@spotlight-search

Click the gear to open a ring of settings around the search bar.

@spotlight-settings

## Codex

In Spotlight, press Ctrl + Tab to open your Codex chats.

@spotlight-codex-chats

The reply appears in Dynamic Island. If you want to see what Codex ran, expand the command list.

@dynamic-island-codex-chat

@dynamic-island-bubble

While Codex works in the background, hover over the bubble to see what it's doing.
