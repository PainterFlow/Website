import { readFileSync } from "node:fs";
import { parse } from "yaml";

export const mediaFile = new URL("../md-files/md-media.yml", import.meta.url);

function isMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function mediaURL(src) {
  if (typeof src !== "string" || !/^(?:https?:\/\/|\/(?![/\\]))/i.test(src)) return;
  return URL.canParse(src, "https://example.invalid")
    ? new URL(src, "https://example.invalid")
    : undefined;
}

export function readMedia(source = readFileSync(mediaFile, "utf8")) {
  const registry = parse(source) ?? {};
  if (!isMapping(registry) || Object.keys(registry).some((key) => key !== "images" && key !== "videos")) {
    throw new Error("md-media.yml expects images and videos mappings.");
  }

  const entries = new Map();
  for (const [section, type, labelKey] of [["images", "image", "alt"], ["videos", "video", "title"]]) {
    const group = registry[section] ?? {};
    if (!isMapping(group)) throw new Error(`md-media.yml: ${section} must be a mapping.`);

    for (const [id, entry] of Object.entries(group)) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id) || entries.has(id)) {
        throw new Error(`md-media.yml: invalid or duplicate media ID "${id}".`);
      }
      if (!isMapping(entry) || !mediaURL(entry.src) || typeof entry[labelKey] !== "string") {
        throw new Error(`md-media.yml: ${section}.${id} requires a URL or root-relative src and a ${labelKey} string.`);
      }
      entries.set(id, { type, src: entry.src, label: entry[labelKey] });
    }
  }
  return [...entries];
}
