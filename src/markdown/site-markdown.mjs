const symbols = new Map([
  ["<->", "↔"],
  ["<=>", "⇔"],
  ["->", "→"],
  ["--", "—"],
  ["...", "…"],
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
const inlineSyntax = /\|\|([^|\n]+)\|\||\[([^\[\]\n]+)\]\{(glitch)\}|\+\+([^+\n]+)\+\+|<->|<=>|[-—]{2,}>|->|--|\.\.\./g;

const text = (value) => ({ type: "text", value });
const element = (tagName, properties, children = []) => ({
  type: "element", tagName, properties, children,
});

function inlineNodes(value) {
  if (!value) return [];
  const nodes = [];
  let end = 0;

  for (const match of value.matchAll(inlineSyntax)) {
    const [token, spoiler, effectText, effectName, underline] = match;
    if (match.index > end) nodes.push(text(value.slice(end, match.index)));
    if (spoiler?.trim()) {
      nodes.push(element("span", { className: ["md-spoiler"] }, [
        element("button", { type: "button", ariaExpanded: "false" }, [text("Show spoiler")]),
        element("span", { hidden: true }, [text(spoiler.trim())]),
      ]));
    } else if (effectName) {
      nodes.push(element("span", { className: [`md-effect-${effectName}`] }, [text(effectText)]));
    } else if (underline) {
      nodes.push(element("u", {}, [text(underline)]));
    } else {
      nodes.push(text(symbols.get(token) ?? (token.endsWith(">") ? "⟶" : token)));
    }
    end = match.index + token.length;
  }

  if (end < value.length) nodes.push(text(value.slice(end)));
  return nodes;
}

function mediaMention(link) {
  const { href } = link.properties;
  if (!href || !/^(?:https?:\/\/|\/(?!\/))/i.test(href)) return;

  let url;
  try {
    url = new URL(href, "https://example.invalid");
  } catch {
    return;
  }

  const label = link.children.map((child) => child.value ?? "").join("");
  if (link.children.some((child) => child.type !== "text")) return;
  if (/\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(url.pathname)) {
    return element("img", { src: href, alt: label, loading: "lazy" });
  }

  if (/\.(?:mp4|webm|ogv)$/i.test(url.pathname)) {
    return element("video", { src: href, controls: true, preload: "metadata", ariaLabel: label }, [link]);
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
}

function transformChildren(children) {
  const result = [];
  for (let index = 0; index < children.length; index += 1) {
    const node = children[index];
    if (node.type !== "text") {
      result.push(transform(node));
      continue;
    }

    const next = children[index + 1];
    const media = node.value.endsWith("@") && next?.tagName === "a" && mediaMention(next);
    if (media) {
      result.push(...inlineNodes(node.value.slice(0, -1)), media);
      index += 1;
    } else {
      result.push(...inlineNodes(node.value));
    }
  }
  return result;
}

function alert(node) {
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
    ...transformChildren(children),
  ]);
}

function transform(node) {
  if (node.type !== "element" || literalElements.has(node.tagName)) return node;
  if (node.tagName === "blockquote") {
    const callout = alert(node);
    if (callout) return callout;
  }

  const first = node.children[0];
  if (node.tagName === "p" && first?.type === "text" && /^-#[ \t]+/.test(first.value)) {
    const children = [text(first.value.replace(/^-#[ \t]+/, "")), ...node.children.slice(1)];
    return { ...node, children: [element("small", { className: ["md-muted"] }, transformChildren(children))] };
  }

  return { ...node, children: transformChildren(node.children) };
}

export const siteMarkdown = {
  name: "site-markdown",
  before(root, context) {
    for (const node of root.children) {
      const replacement = transform(node);
      if (replacement !== node) context.replaceNode(node, replacement);
    }
  },
};
