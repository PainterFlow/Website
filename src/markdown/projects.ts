import { getCollection } from "astro:content";
import { readMedia } from "../markdown/media-registry.mjs";

import registry from "../md-files/md-media.yml?raw";

const media = new Map(readMedia(registry));

export async function getProjects() {
  return (await getCollection("projects", ({ data }) => !data.privat)).sort((a, b) =>
    (a.data.order ?? Infinity) - (b.data.order ?? Infinity) || a.id.localeCompare(b.id)
  ).map(({ id, data: { title, shortTitle, description, preview } }) => {
    if (typeof preview !== "string") return { id, title, shortTitle, description, preview };
    const entry = media.get(preview);
    if (!entry) throw new Error(`Unknown preview for ${id}: ${preview}`);
    return { id, title, shortTitle, description, preview: { ...entry, alt: entry.label } };
  });
}
