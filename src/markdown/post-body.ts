import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import rehype from "remark-rehype";
import sanitize from "rehype-sanitize";
import stringify from "rehype-stringify";
import { transformPost } from "./site-markdown.mjs";

export type Attachment = { id: string; name: string; alt: string; mime: string };
export type MediaRegistry = [string, { type: "image" | "video"; src: string; label: string }][];

const markdown = unified().use(parse).use(gfm).use(rehype).use(sanitize).use(stringify);

export function renderBody(body: string, media: Attachment[], shared: MediaRegistry) {
  const registry = new Map(shared);
  for (const file of media) {
    registry.set(file.name, {
      type: file.mime.startsWith("image/") ? "image" : "video",
      src: "/api/media/" + file.id, label: file.alt,
    });
  }
  const tree = markdown.runSync(markdown.parse(body));
  transformPost(tree, registry);
  return markdown.stringify(tree);
}
