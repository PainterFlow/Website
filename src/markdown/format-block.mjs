// Keep surrounding paragraphs out of Markdown's lazy blockquote continuations.
export function formatBlock(source, start, end, kinds, kind) {
  const lines = source.split("\n");
  let first = source.slice(0, start).split("\n").length - 1;
  let last = source.slice(0, end).split("\n").length - 1;
  if (end > start && source[end - 1] === "\n") last--;

  let top = first;
  while (top > 0 && lines[top].startsWith(">") && lines[top - 1].startsWith(">")) top--;
  let bottom = last;
  while (bottom + 1 < lines.length && lines[bottom + 1].startsWith(">")) bottom++;
  const marker = lines[top].match(/^>\s*\[!([A-Z]+)\]$/)?.[1];
  const existing = kinds.includes(marker) && lines.slice(top, bottom + 1).every(line => line.startsWith(">"));
  if (existing) {
    first = top;
    last = bottom;
  } else if (kind === "remove") return;

  const content = lines.slice(first, last + 1);
  const original = content.join("\n");
  const offset = first ? lines.slice(0, first).join("\n").length + 1 : 0;
  if (existing) content.shift();
  const plain = existing ? content.map(line => line.replace(/^> ?/, "")) : content;
  const block = kind === "remove" ? plain.join("\n")
    : `> [!${kind}]\n> ${plain.join("\n> ")}`;
  const before = lines[first - 1]?.trim() ? "\n" : "";
  const after = lines[last + 1]?.trim() ? "\n" : "";
  return { offset, end: offset + original.length, value: before + block + after, caret: offset + before.length + block.length };
}
