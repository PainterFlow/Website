import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { mediaURL } from "./media-url.mjs";

export const mediaFile = new URL("../md-files/md-media.yml", import.meta.url);

function isMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function readMedia(source = readFileSync(mediaFile, "utf8")) {
  const registry = parse(source) ?? {};
  if (!isMapping(registry) || Object.keys(registry).some((key) => key !== "images" && key !== "videos" && key !== "files")) {
    throw new Error("md-media.yml expects images, videos and files mappings.");
  }

  const entries = new Map();
  for (const [section, type, labelKey] of [["images", "image", "alt"], ["videos", "video", "title"], ["files", "file", "title"]]) {
    const group = registry[section] ?? {};
    if (!isMapping(group)) throw new Error(`md-media.yml: ${section} must be a mapping.`);

    for (const [id, entry] of Object.entries(group)) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id) || entries.has(id)) {
        throw new Error(`md-media.yml: invalid or duplicate media ID "${id}".`);
      }
      if (!isMapping(entry) || !mediaURL(entry.src) || typeof entry[labelKey] !== "string") {
        throw new Error(`md-media.yml: ${section}.${id} requires a URL or root-relative src and a ${labelKey} string.`);
      }
      const poster = type === "video" && mediaURL(entry.poster) ? entry.poster : undefined;
      entries.set(id, { type, poster, width: entry.width, height: entry.height, src: entry.src, label: entry[labelKey], autoplay: type === "video" && entry.autoplay === true });
    }
  }
  return [...entries];
}
