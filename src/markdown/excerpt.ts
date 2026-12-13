import { parse } from "node-html-parser";

export function excerpt(html = "", fallback = "") {
  const root = parse(html);
  for (const node of root.querySelectorAll(".md-spoiler, [hidden], script, style, .md-alert-label")) {
    node.remove();
  }
  const paragraphs = root.querySelectorAll("p").map(p => p.text).join(" ");
  const text = paragraphs.replace(/\s+/g, " ").trim() || fallback;
  if (text.length <= 180) return text;
  return text.slice(0, 180).replace(/\s+\S*$/, "") + "…";
}
