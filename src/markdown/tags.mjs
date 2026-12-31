export const tagPattern = /(?<![\w#/])#(?=\w*[a-zA-Z])\w{3,}/g;
const mention = /(?<![\w@/])@u:(\w{1,32})(?!\w)/g;
const author = /(?<![\w@/])@(\w{1,32})(?!\w)/g;
const combined = pattern => new RegExp(tagPattern.source + "|" + pattern.source, "g");
const markdown = combined(mention);
const search = combined(author);

export function displayText(value) {
  return value.replace(mention, "@$1");
}

export function tagParts(value, mode = "markdown") {
  const pattern = mode === "search" ? search : mode === "project" ? mention : markdown;
  const parts = [];
  let start = 0;
  for (const match of value.matchAll(pattern)) {
    if (match.index > start) parts.push({ text: value.slice(start, match.index) });
    const text = match[1] && mode !== "editor" ? "@" + match[1] : match[0];
    if (match[1]) parts.push({ text, username: match[1].toLowerCase() });
    else parts.push({ text, href: "/posts/?q=" + encodeURIComponent(text) });
    start = match.index + match[0].length;
  }
  if (start < value.length) parts.push({ text: value.slice(start) });
  return parts;
}

export function linkTags(node, profiles = new Set(), mode = "markdown") {
  node.children = node.children.flatMap(child => {
    if (child.type === "element" && !["a", "pre", "code", "button", "script", "style", "textarea", "kbd", "samp"].includes(child.tagName))
      linkTags(child, profiles, mode);
    if (child.type !== "text" || !/[#@]/.test(child.value)) return [child];
    return tagParts(child.value, mode).map(({ text, href, username }) => {
      const content = { type: "text", value: text };
      if (!username && !href) return content;
      if (username && profiles.has(username)) href = "/" + username + "/";
      const properties = { className: [username ? "user-mention" : "post-tag"] };
      if (href) properties.href = href;
      return { type: "element", tagName: href ? "a" : "span", properties, children: [content] };
    });
  });
  return node;
}
