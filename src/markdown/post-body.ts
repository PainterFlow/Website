import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import rehype from "remark-rehype";
import sanitize from "rehype-sanitize";
import stringify from "rehype-stringify";
import { applyUnderlines, markdownEditorBreaks, markdownSmallText, summaryNodes, transformPost } from "./site-markdown.mjs";

import type { Root, RootContent, ElementContent } from "hast";
import { tagParts } from "./tags";

function linkTags(node: { children: RootContent[] }) {
  for (const child of node.children) {
    if (child.type === "element" && !["a", "pre", "code", "button"].includes(child.tagName)) linkTags(child);
  }
  node.children = node.children.flatMap<RootContent>(child => {
    if (child.type !== "text" || !child.value.includes("#")) return [child];
    return tagParts(child.value).map<ElementContent>(({ text, href }) => href
      ? { type: "element", tagName: "a", properties: { href, className: ["post-tag"] }, children: [{ type: "text", value: text }] }
      : { type: "text", value: text });
  });
}

export type Attachment = { id: string; name: string; alt: string; mime: string; poster?: string | null };
export type MediaRegistry = [string, { type: "image" | "video" | "file"; src: string; poster?: string; label: string; onUse?: () => void }][];

const markdown = unified().use(parse).use(gfm).use(rehype).use(sanitize).use(stringify);

const summaryMarkdown = unified().use(parse).use(gfm).use(rehype).use(sanitize, {
  tagNames: ["p", "strong", "em", "del", "code", "a", "br"],
}).use(stringify);

export function renderSummary(source: string, generated = false) {
  if (generated) {
    // Excerpts are plain text. Parsing them again would drop literal tags and create spoilers.
    const tree: Root = { type: "root", children: [{
      type: "element", tagName: "p", properties: {}, children: [{ type: "text", value: source }],
    }] };
    linkTags(tree);
    return summaryMarkdown.stringify(tree);
  }
  const tree = applyUnderlines(summaryMarkdown.runSync(summaryMarkdown.parse(source)), source);
  tree.children = summaryNodes(tree.children);
  linkTags(tree);
  return summaryMarkdown.stringify(tree);
}

function bodyTree(body: string, media: Attachment[], shared: MediaRegistry, used?: Set<Attachment>) {
  const registry = new Map(shared);
  for (const file of media) {
    registry.set(file.name, {
      type: file.mime.startsWith("image/") ? "image" : file.mime.startsWith("video/") ? "video" : "file",
      poster: file.poster ? "/cdn/posts/" + file.poster + "?webp" : undefined,
      onUse: () => used?.add(file),
      src: "/cdn/posts/" + file.id + (file.mime.startsWith("image/") ? "?webp" : ""), label: file.alt,
    });
  }
  const source = markdownSmallText(body);
  const tree = applyUnderlines(markdown.runSync(markdownEditorBreaks(markdown.parse(source))), source);
  transformPost(tree, registry);
  linkTags(tree);
  return tree;
}

export function renderBody(...args: Parameters<typeof bodyTree>) {
  return markdown.stringify(bodyTree(...args));
}

// News reserves a separate slot for the first attachment.
export function renderPreview(body: string, media: Attachment[] = [], shared: MediaRegistry = []) {
  const tree = bodyTree(body, media, shared);
  function stripMedia(node: { children: RootContent[] }) {
    node.children = node.children.filter(child => {
      if (child.type !== "element") return true;
      if (["img", "video", "iframe"].includes(child.tagName)) return false;
      const classes = child.properties.className;
      if (Array.isArray(classes) && classes.includes("video-player")) return false;
      stripMedia(child);
      if (Array.isArray(classes) && classes.includes("md-spoiler") &&
          !child.children.some(node => node.type === "element" && node.tagName !== "button" && node.children.length)) return false;
      return child.children.length > 0 || !["p", "a"].includes(child.tagName);
    });
  }
  stripMedia(tree);
  return markdown.stringify(tree);
}
