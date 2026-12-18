import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import rehype from "remark-rehype";
import sanitize from "rehype-sanitize";
import stringify from "rehype-stringify";
import { markdownEditorBreaks, markdownSmallText, transformPost } from "./site-markdown.mjs";

import type { RootContent, ElementContent } from "hast";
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

export function renderBody(body: string, media: Attachment[], shared: MediaRegistry, used?: Set<Attachment>) {
  const registry = new Map(shared);
  for (const file of media) {
    registry.set(file.name, {
      type: file.mime.startsWith("image/") ? "image" : file.mime.startsWith("video/") ? "video" : "file",
      poster: file.poster ? "/cdn/posts/" + file.poster : undefined,
      onUse: () => used?.add(file),
      src: "/cdn/posts/" + file.id, label: file.alt,
    });
  }
  const tree = markdown.runSync(markdownEditorBreaks(markdown.parse(markdownSmallText(body))));
  transformPost(tree, registry);
  linkTags(tree);
  return markdown.stringify(tree);
}
