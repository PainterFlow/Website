export function mediaURL(src) {
  if (typeof src !== "string" || !/^(?:https?:\/\/|\/(?![/\\]))/i.test(src)) return;
  return URL.canParse(src, "https://example.invalid")
    ? new URL(src, "https://example.invalid")
    : undefined;
}
