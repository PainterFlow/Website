import { parse } from "node-html-parser";

// Arrows are icons in rendered posts, so excerpts need a text version.
const arrows = new Map([
  ["Right arrow", "→"], ["Long right arrow", "⟶"],
  ["Bidirectional arrow", "↔"], ["Double bidirectional arrow", "⇔"],
]);

export function excerpt(html = "", fallback = "", preserveMentions = false) {
  const root = parse(html);
  for (const node of root.querySelectorAll(".md-spoiler, [hidden], script, style, .md-alert-label, .md-download")) {
    node.remove();
  }
  for (const icon of root.querySelectorAll("svg")) {
    icon.replaceWith(arrows.get(icon.getAttribute("aria-label") ?? "") ?? "");
  }
  if (preserveMentions) {
    for (const mention of root.querySelectorAll(".user-mention")) {
      mention.replaceWith("@u:" + mention.text.slice(1));
    }
  }
  const paragraphs = root.querySelectorAll("p").map(p => p.text).join(" ");
  const text = paragraphs.replace(/\s+/g, " ").trim() || fallback || root.text.replace(/\s+/g, " ").trim();
  if (text.length <= 180) return text;
  return text.slice(0, 180).replace(/\s+\S*$/, "") + "…";
}
