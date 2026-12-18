---
title: Windows Arse
stars_shape: search
order: 2
homepage: true
preview:
  type: image
  src: /cdn/windows-arse.png
  alt: Spotlight search and settings below the Windows Arse island
  width: 1088
  height: 612
flag: private
description: Windows Arse pots MacOS dynamic island and spotlight to windows and makes it better.
---

Windows Arse is a private project that ports the dynamic island and spotlight feature from MacOS to Windows.
It also implements faithful liquid glass bending effects, by modifying Windows(*more on that later*).
And to top it all of, it also implements a fully functioning codex version into spotlight.

## But why?

There are a variety of issues with the current workflow of windows.
You see imagine a room with a desk for every possible job/hobby.
Woodcutting, cooking, programming, engineering and so on.
And then there is you, you are sitting on a chair with rolls and you gotta roll between the desks.

To save time, we can first of all move desks that are commonly used together, closer to each other.
That's basically tabs or workspaces on a PC.

But we can also save time working at desks by improving them, which effectively is good UI design.
And when we start combining apps, we get great programs like Notion, Slack, Anytype and even Codex.
Apps that can do multiple jobs at once.

But take codex for example, codex is used in so many groups of desks, we always have to go to codex.
Well what if codex was attached to your chair, like an iPad.
And thats spotlight & the dynamic island basically, you don't even have to switch tab, waste much RAM or anything similar.
The dynamic island is designed to be the place where you read, spotlight is the space where you act.
That is the idea I had when designing these 2, I wanted to copy apple, but copy them in my way.

## Features

There are 3 important principles for Windows Arse:

1. Good performance (*50mb when it's doing nothing and ~300mb when codex is doing something*).
2. Keyboard control for everything so you don't have to touch your mouse at any point.
3. All input has to be always saved, the user should be able to close spotlight at any point regardless of what is happening right now and when they open it, they are just back at where they last left off.

A few other things to note are that spotlights UI and features are 100% re-usable.
The live liquid glass effects required a DWM(*Desktop Window Manager*) to provide a new liquid glass material, as Windows does not provide the backdrop(*the stuff behind your app*) to apps and you are only able to use the default backdrop materials that windows provides.

