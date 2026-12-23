import { mediaURL } from "./media-url.mjs";

const symbols = new Map([
  ["--", "—"],
  ["...", "…"],
]);

const alerts = new Map([
  ["NOTE", ["Note", "M12 2a10 10 0 1 1 0 20a10 10 0 1 1 0-20ZM12 11v5M12 7.5v.1"]],
  ["TIP", ["Tip", "M9 17c0-4-4-4-4-8a7 7 0 0 1 14 0c0 4-4 4-4 8ZM10 21h4"]],
  ["IMPORTANT", ["Important", "M3 3h18v14H9l-6 5ZM12 7v4m0 3v.1"]],
  ["WARNING", ["Warning", "M12 2 1 21h22ZM12 9v5m0 3v.1"]],
  ["CAUTION", ["Caution", "M8 2h8l6 6v8l-6 6H8l-6-6V8ZM12 7v6m0 4v.1"]],
]);

const literalElements = new Set([
  "a", "button", "code", "kbd", "pre", "samp", "script", "style", "textarea",
]);
const inlineSyntax = /\[([^\[\]\n]+)\]\{(glitch)\}|\+\+([^+\n]+)\+\+|(?<![\p{L}\p{N}_.@/+-])@([a-zA-Z0-9][a-zA-Z0-9_-]*)(?![\p{L}\p{N}_-])|<->|<=>|[-—]{2,}>|->|--|\.\.\./gu;

const smallTextToken = "\uE000";
const smallTextLine = /^((?:(?:[ \t]{0,3}>[ \t]?)|(?:[ \t]{0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+))*[ \t]{0,3})-#[ \t]+/;
const fenceLine = /^((?:(?:[ \t]{0,3}>[ \t]?)|(?:[ \t]{0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+))*[ \t]{0,3})(`{3,}|~{3,})(.*)$/;
// A closing fence can sit inside a list item or quote, but cannot start one.
const fenceEnd = /^([ \t>]*)(`{3,}|~{3,})[ \t]*$/;

export function markdownSmallText(source) {
  let fence;
  return source.split(/(\r\n|\n|\r)/).map((part, index) => {
    if (index % 2) return part;
    if (fence) {
      const [, indent, marker] = part.match(fenceEnd) ?? [];
      if (marker?.startsWith(fence.char) && marker.length >= fence.length && indent.length <= fence.indent + 3) {
        fence = undefined;
      }
      return part;
    }
    const [, indent, marker, info] = part.match(fenceLine) ?? [];
    if (marker && !(marker.startsWith("`") && info.includes("`"))) {
      fence = { char: marker[0], length: marker.length, indent: indent.length };
      return part;
    }
    return part.replace(smallTextLine, `$1###### ${smallTextToken}`);
  }).join("");
}

const text = (value) => ({ type: "text", value });
const element = (tagName, properties, children = []) => ({
  type: "element", tagName, properties, children,
});

function classList(node) {
  const value = node.properties?.className;
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === "string");
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}

function withClass(node, name) {
  const classes = classList(node);
  if (classes.includes(name)) return node;
  return { ...node, properties: { ...node.properties, className: [...classes, name] } };
}

function compactNode(node) {
  return node.type === "element"
    && (/^h[123]$/.test(node.tagName) || classList(node).includes("md-footer"));
}

function compactSpacing(children) {
  const blocks = children.filter((child) => child.type === "element" && child.tagName !== "br");
  const replacements = new Map();
  const mark = (node, name) => replacements.set(node, withClass(replacements.get(node) ?? node, name));

  for (let index = 1; index < blocks.length; index += 1) {
    const before = blocks[index - 1];
    const after = blocks[index];
    if (compactNode(after)) mark(before, "md-compact-before");
    if (compactNode(before)) mark(after, "md-compact-after");
  }

  return children.map((child) => replacements.get(child) ?? child);
}

function blankLines(before, after) {
  const end = before.position?.end?.line;
  const start = after.position?.start?.line;
  if (typeof end !== "number" || typeof start !== "number") return 0;
  return Math.max(0, start - end - 1);
}

function hasSmallTextMarker(children) {
  const first = children[0];
  return first?.type === "text" && first.value.startsWith(smallTextToken);
}

function smallTextChildren(children) {
  const first = children[0];
  const content = first.value.slice(smallTextToken.length);
  return [...(content ? [{ ...first, value: content }] : []), ...children.slice(1)];
}

function compactMdastNode(node) {
  if (node.type === "heading") return node.depth <= 3 || (node.depth === 6 && hasSmallTextMarker(node.children));
  return false;
}

function markdownBreak() {
  return {
    type: "md-line-break",
    children: [],
    data: { hName: "br" },
  };
}

export function markdownEditorBreaks(root) {
  const breaks = new Map();

  for (let index = 1; index < root.children.length; index += 1) {
    const before = root.children[index - 1];
    const after = root.children[index];
    if (!compactMdastNode(before) && !compactMdastNode(after)) continue;
    breaks.set(after, blankLines(before, after));
  }

  return {
    ...root,
    children: root.children.flatMap((child) => {
      const output = [];
      for (let count = breaks.get(child) ?? 0; count > 0; count -= 1) output.push(markdownBreak());
      output.push(child);
      return output;
    }),
  };
}

const arrows = {
  "->": ["Right arrow", "M4 12h16m-7-7 7 7-7 7"],
  "<->": ["Bidirectional arrow", "M2 12h20M8 6l-6 6 6 6m8-12 6 6-6 6"],
  "<=>": ["Double bidirectional arrow", "M1 12l7-7v4h8V5l7 7-7 7v-4H8v4Z"],
};

function arrowIcon(token) {
  const [label, d] = arrows[token] ?? ["Long right arrow", "M3 12h30m-7-7 7 7-7 7"];
  const width = arrows[token] ? 24 : 36;
  return element("svg", {
    role: "img", ariaLabel: label, viewBox: `0 0 ${width} 24`,
    width: `${width / 20}em`, height: "1.2em", style: "vertical-align: -.22em",
    fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
  }, [element("path", { d })]);
}

function inlineNodes(value, registry) {
  if (!value) return [];
  const nodes = [];
  let end = 0;

  for (const match of value.matchAll(inlineSyntax)) {
    const [token, effectText, effectName, underline, mediaId] = match;
    const media = registry.get(mediaId);
    if (match.index > end) nodes.push(text(value.slice(end, match.index)));
    if (effectName) {
      nodes.push(element("span", { className: [`md-effect-${effectName}`] }, [text(effectText)]));
    } else if (underline) {
      nodes.push(element("u", {}, [text(underline)]));
    } else if (media) {
      media.onUse?.();
      nodes.push(mediaElement(media) ?? text(token));
    } else {
      nodes.push(token.endsWith(">") ? arrowIcon(token) : text(symbols.get(token) ?? token));
    }
    end = match.index + token.length;
  }

  if (end < value.length) nodes.push(text(value.slice(end)));
  return nodes;
}

function findDelimiter(nodes, startIndex = 0, startOffset = 0) {
  for (let index = startIndex; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node.type !== "text") continue;
    const offset = node.value.indexOf("||", index === startIndex ? startOffset : 0);
    if (offset >= 0) return { index, offset };
  }
}

function splitText(node, parts) {
  return parts.filter(Boolean).map(text);
}

function splitSpoiler(nodes, open, close) {
  const before = [];
  const inner = [];
  const after = [];

  nodes.forEach((node, index) => {
    if (index < open.index) {
      before.push(node);
    } else if (index > close.index) {
      after.push(node);
    } else if (open.index === close.index) {
      before.push(...splitText(node, [node.value.slice(0, open.offset)]));
      inner.push(...splitText(node, [node.value.slice(open.offset + 2, close.offset)]));
      after.push(...splitText(node, [node.value.slice(close.offset + 2)]));
    } else if (index === open.index) {
      before.push(...splitText(node, [node.value.slice(0, open.offset)]));
      inner.push(...splitText(node, [node.value.slice(open.offset + 2)]));
    } else if (index === close.index) {
      inner.push(...splitText(node, [node.value.slice(0, close.offset)]));
      after.push(...splitText(node, [node.value.slice(close.offset + 2)]));
    } else {
      inner.push(node);
    }
  });

  return { before, inner, after };
}

function trimInline(nodes, start) {
  const result = [...nodes];
  while (result.length) {
    const index = start ? 0 : result.length - 1;
    const edge = result[index];
    if (edge.type !== "text") break;
    const value = start ? edge.value.replace(/^\s+/, "") : edge.value.replace(/\s+$/, "");
    if (value) {
      result[index] = { ...edge, value };
      break;
    }
    result.splice(index, 1);
  }
  return result;
}

function hasInlineContent(nodes) {
  return nodes.some(node => node.type !== "text" || node.value.trim());
}

function spoilerElement(children) {
  return element("span", { className: ["md-spoiler"] }, [
    element("button", {
      type: "button",
      className: ["md-spoiler-toggle"],
      ariaExpanded: "false",
      ariaLabel: "Show spoiler",
    }),
    element("span", { className: ["md-spoiler-content"] }, children),
  ]);
}

export function summaryNodes(nodes) {
  return spoilerNodes(nodes.flatMap(node => {
    if (node.type === "element" && !literalElements.has(node.tagName)) {
      node.children = summaryNodes(node.children);
    }
    if (node.type !== "text") return [node];
    return node.value.split(/\+\+([^+\n]+)\+\+/).map((part, index) =>
      index % 2 ? element("u", {}, [text(part)]) : text(part));
  }));
}

function spoilerNodes(nodes) {
  const output = [];
  let remaining = nodes;

  while (true) {
    const open = findDelimiter(remaining);
    if (!open) return [...output, ...remaining];
    const close = findDelimiter(remaining, open.index, open.offset + 2);
    if (!close) return [...output, ...remaining];

    const parts = splitSpoiler(remaining, open, close);
    const inner = trimInline(trimInline(parts.inner, true), false);
    if (!hasInlineContent(inner)) {
      output.push(...parts.before, text("||"));
      remaining = [
        ...splitText(remaining[open.index], [remaining[open.index].value.slice(open.offset + 2)]),
        ...remaining.slice(open.index + 1),
      ];
      continue;
    }

    output.push(...parts.before, spoilerElement(inner));
    remaining = parts.after;
  }
}

function mediaMention(link) {
  if (link.children.some((child) => child.type !== "text")) return;
  const label = link.children.map((child) => child.value).join("");
  return mediaElement({ src: link.properties.href, label }, link);
}

function mediaElement({ src, label, type, autoplay, poster, width, height }, link) {
  const url = mediaURL(src);
  if (!url) return;
  if (type === "file") {
    return element("span", { className: ["md-file"] }, [
      element("span", {}, [text(label)]),
      element("a", { href: src, download: true, className: ["md-download"] }, [text("Download")]),
    ]);
  }
  if (type === "image" || (!type && /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(url.pathname))) {
    return element("img", { src, width, height, alt: label, loading: "lazy", decoding: "async" });
  }

  let videoId;
  if (url.hostname === "youtu.be") videoId = url.pathname.slice(1);
  if (["youtube.com", "www.youtube.com"].includes(url.hostname) && url.pathname === "/watch") {
    videoId = url.searchParams.get("v");
  }
  if (videoId && /^[\w-]{11}$/.test(videoId)) {
    return element("iframe", {
      src: `https://www.youtube-nocookie.com/embed/${videoId}`,
      title: label || "YouTube video",
      className: ["md-video-frame"],
      loading: "lazy",
      allowFullScreen: true,
    });
  }

  if (type === "video" || /\.(?:mp4|webm|ogv)$/i.test(url.pathname)) {
    const video = element("video", {
      src, width, height, poster, muted: autoplay, loop: autoplay, playsInline: true,
      preload: autoplay || poster ? "none" : "metadata", loading: "lazy",
      className: [autoplay ? "loop-video" : "post-video"], role: "button", tabIndex: 0,
      ariaLabel: label || "Play or pause video",
    }, [link ?? element("a", { href: src }, [text(label)])]);
    return element("span", { className: ["video-player", "inline-clip"] }, [
      video, element("span", { className: ["clip-feedback"], ariaHidden: "true" }, []),
    ]);
  }
}

function transformChildren(children, registry) {
  const result = [];
  for (let index = 0; index < children.length; index += 1) {
    const node = children[index];
    if (node.type !== "text") {
      result.push(transform(node, registry));
      continue;
    }

    const next = children[index + 1];
    const media = node.value.endsWith("@") && next?.tagName === "a" && mediaMention(next);
    if (media) {
      result.push(...inlineNodes(node.value.slice(0, -1), registry), media);
      index += 1;
    } else {
      result.push(...inlineNodes(node.value, registry));
    }
  }
  return spoilerNodes(result);
}

function markedQuote(node, registry) {
  const first = node.children.find((child) => child.type !== "text" || child.value.trim());
  if (first?.tagName !== "p" || first.children[0]?.type !== "text") return;
  const [marker, kind, remainder] = first.children[0].value.match(/^\[!([A-Z]+)\](?:\n|$)([\s\S]*)/) ?? [];
  const alert = alerts.get(kind);
  if (!marker || (!alert && !["LEFT", "CENTER", "RIGHT"].includes(kind))) return;

  const body = [...first.children.slice(1)];
  if (remainder) body.unshift(text(remainder));
  const children = node.children.flatMap((child) => (
    child === first ? (body.length ? [{ ...first, children: body }] : []) : [child]
  ));
  if (!alert) {
    return element("div", { className: [`md-align-${kind.toLowerCase()}`] }, transformChildren(children, registry));
  }
  const [label, d] = alert;
  const icon = element("svg", {
    ariaHidden: "true", viewBox: "0 0 24 24", width: "1em", height: "1em",
    fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
  }, [element("path", { d })]);
  return element("aside", { className: ["md-alert", `md-alert-${kind.toLowerCase()}`] }, [
    element("p", { className: ["md-alert-label"] }, [icon, text(label)]),
    ...transformChildren(children, registry),
  ]);
}

function transform(node, registry) {
  if (node.type !== "element" || literalElements.has(node.tagName)) return node;
  if (node.tagName === "img") {
    if (!mediaURL(node.properties.src)) return text(node.properties.alt ?? "");
    node.properties.loading ??= "lazy";
    node.properties.decoding ??= "async";
  }
  if (node.tagName === "blockquote") {
    const callout = markedQuote(node, registry);
    if (callout) return callout;
  }

  if (node.tagName === "h6") {
    if (!hasSmallTextMarker(node.children)) return { ...node, children: transformChildren(node.children, registry) };
    return element("p", { className: ["md-footer"] }, [
      element("small", { className: ["md-muted"] }, transformChildren(smallTextChildren(node.children), registry)),
    ]);
  }

  return { ...node, children: transformChildren(node.children, registry) };
}

function transformRoot(root, registry) {
  return {
    ...root,
    children: compactSpacing(root.children.map((node) => transform(node, registry))),
  };
}

export function siteMarkdownBreaks() {
  return {
    name: "site-markdown-breaks",
    version: 3,
    options: { position: true },
    before(root, context) {
      context.replaceNode(root, markdownEditorBreaks(root));
    },
  };
}

// Both Markdown parsers resolve ** and __ to strong. Check the original delimiter.
export function applyUnderlines(node, source) {
  if (!node.children) return node;
  const result = { ...node, children: node.children.map(child => applyUnderlines(child, source)) };
  const offset = node.position?.start?.offset;
  if (node.tagName === "strong" && offset != null && source.startsWith("__", offset)) {
    result.tagName = "u";
  }
  return result;
}

export function siteMarkdown(media) {
  const registry = new Map(media);
  return {
    name: "site-markdown",
    version: 13,
    options: { position: true },
    // Include the entries in Astro's config digest so registry edits rerender existing pages.
    media,
    before(root, context) {
      context.replaceNode(root, transformRoot(applyUnderlines(root, context.source), registry));
    },
  };
}

export function transformPost(root, registry) {
  root.children = transformRoot(root, registry).children;
}
