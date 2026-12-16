import { mediaURL } from "./media-url.mjs";

const symbols = new Map([
  ["--", "-"],
  ["...", "."],
]);

const alertLabels = new Map([
  ["NOTE", "Note"],
  ["TIP", "Tip"],
  ["IMPORTANT", "Important"],
  ["WARNING", "Warning"],
  ["CAUTION", "Caution"],
]);

const literalElements = new Set([
  "a", "button", "code", "kbd", "pre", "samp", "script", "style", "textarea",
]);
const inlineSyntax = /\[([^\[\]\n]+)\]\{(glitch)\}|\+\+([^+\n]+)\+\+|(?<![\p{L}\p{N}_.@/+-])@([a-zA-Z0-9][a-zA-Z0-9_-]*)(?![\p{L}\p{N}_-])|<->|<=>|[--]{2,}>|->|--|\.\.\./gu;

const text = (value) => ({ type: "text", value });
const element = (tagName, properties, children = []) => ({
  type: "element", tagName, properties, children,
});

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

function mediaElement({ src, label, type }, link) {
  const url = mediaURL(src);
  if (!url) return;
  if (type === "file") {
    return element("span", { className: ["md-file"] }, [
      element("span", {}, [text(label)]),
      element("a", { href: src, download: true, className: ["md-download"] }, [text("Download")]),
    ]);
  }
  if (type === "image" || (!type && /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(url.pathname))) {
    return element("img", { src, alt: label, loading: "lazy" });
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
    const fallback = link ?? element("a", { href: src }, [text(label)]);
    return element("video", { src, controls: true, preload: "metadata", ariaLabel: label }, [fallback]);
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

function alert(node, registry) {
  const first = node.children.find((child) => child.type !== "text" || child.value.trim());
  if (first?.tagName !== "p" || first.children[0]?.type !== "text") return;
  const [marker, kind, remainder] = first.children[0].value.match(/^\[!([A-Z]+)\](?:\n|$)([\s\S]*)/) ?? [];
  if (!marker || !alertLabels.has(kind)) return;

  const body = [...first.children.slice(1)];
  if (remainder) body.unshift(text(remainder));
  const children = node.children.flatMap((child) => (
    child === first ? (body.length ? [{ ...first, children: body }] : []) : [child]
  ));
  return element("aside", { className: ["md-alert", `md-alert-${kind.toLowerCase()}`] }, [
    element("p", { className: ["md-alert-label"] }, [text(alertLabels.get(kind))]),
    ...transformChildren(children, registry),
  ]);
}

function transform(node, registry) {
  if (node.type !== "element" || literalElements.has(node.tagName)) return node;
  if (node.tagName === "img" && !mediaURL(node.properties.src)) return text(node.properties.alt ?? "");
  if (node.tagName === "blockquote") {
    const callout = alert(node, registry);
    if (callout) return callout;
  }

  const first = node.children[0];
  if (node.tagName === "p" && first?.type === "text" && /^-#[ \t]+/.test(first.value)) {
    const children = [text(first.value.replace(/^-#[ \t]+/, "")), ...node.children.slice(1)];
    return { ...node, children: [element("small", { className: ["md-muted"] }, transformChildren(children, registry))] };
  }

  return { ...node, children: transformChildren(node.children, registry) };
}

export function siteMarkdown(media) {
  const registry = new Map(media);
  return {
    name: "site-markdown",
    version: 3,
    // Include the entries in Astro's config digest so registry edits rerender existing pages.
    media,
    before(root, context) {
      for (const node of root.children) {
        const replacement = transform(node, registry);
        if (replacement !== node) context.replaceNode(node, replacement);
      }
    },
  };
}

export function transformPost(root, registry) {
  root.children = root.children.map(node => transform(node, registry));
}
