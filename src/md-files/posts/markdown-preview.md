---
title: Markdown preview
date: 2026-12-12
summary: See how the site renders spoilers, code blocks, tables and embedded videos in Markdown posts.
---

# Heading level 1

## Heading level 2

### Heading level 3

#### Heading level 4

- *Italic*, **bold**, ++underline++, and ~~strikethrough~~.
- Inline HTML can use <mark>highlighted text</mark> or <u>underlined text</u>.
- This is a [link to the projects page](/projects/).
  - This is a nested bullet.

1. First ordered item
2. Second ordered item

- [x] Checked task
- [ ] Unchecked task

Here is some inline code with literal markers `-- -> || spoiler ||`.

```js
const message = "Hello from Markdown";
console.log(message);
```

| Media | Reference |
| --- | --- |
| Image | `@preview-elephant` |
| Video | `@preview-flowers` |

---

## Text effects and punctuation

This sentence uses an em dash -- here it is.

The arrow samples are ->, --->, ——->, <->, and <=>. Three dots become ...

|| The hidden message is visible now. ||

[This text glitches]{glitch}

-# This line uses smaller gray text.

## Alerts

> An ordinary blockquote.

> [!NOTE]
> A note adds context.

> [!TIP]
> A tip suggests a shortcut.

> [!IMPORTANT]
> Important information applies before you start.

> [!WARNING]
> A warning describes a consequence worth avoiding.

> [!CAUTION]
> A caution calls out a step that needs extra care.

## Media

### Image from the media registry

@preview-elephant

### Video from the media registry

@preview-flowers

### Standard Markdown image

![MDN logo](/cdn/favicon144.png)

### Direct media mention

@[Grapefruit slices](/cdn/grapefruit-slice.jpg)

[MDN image example](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/figure) and [MDN video example](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video).
