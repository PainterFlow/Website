import assert from "node:assert/strict";
import test from "node:test";
import { unified } from "unified";
import parse from "remark-parse";
import rehype from "remark-rehype";
import stringify from "rehype-stringify";
import { markdownSmallText, transformPost } from "./site-markdown.mjs";

test("a quoted fence inside code does not disable subsequent small text", () => {
  const markdown = unified().use(parse).use(rehype).use(stringify);
  const source = "```\n> ```\n-# literal\n```\n-# outside";
  const tree = markdown.runSync(markdown.parse(markdownSmallText(source)));
  transformPost(tree, new Map());
  const html = markdown.stringify(tree);
  assert.match(html, /-# literal\n<\/code>/);
  assert.match(html, /<small class="md-muted">outside<\/small>/);
});
