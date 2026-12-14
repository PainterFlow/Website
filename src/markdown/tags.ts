export const tagPattern = /(?<![\w#])#(?=\w*[a-zA-Z])\w{3,}/g;

export function tagParts(value: string) {
  const parts: { text: string; href?: string }[] = [];
  let start = 0;
  for (const match of value.matchAll(tagPattern)) {
    if (match.index > start) parts.push({ text: value.slice(start, match.index) });
    parts.push({ text: match[0], href: "/posts/?q=" + encodeURIComponent(match[0]) });
    start = match.index + match[0].length;
  }
  if (start < value.length) parts.push({ text: value.slice(start) });
  return parts;
}
