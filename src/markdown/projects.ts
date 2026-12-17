import { getCollection } from "astro:content";
import { readMedia } from "../markdown/media-registry.mjs";

import registry from "../md-files/md-media.yml?raw";

const media = new Map(readMedia(registry));

export async function getProjects({ homepageOnly = false } = {}) {
  return (await getCollection("projects", ({ data }) => !data.privat && (!homepageOnly || data.homepage))).sort((a, b) =>
    (a.data.maintained ? 0 : 1) - (b.data.maintained ? 0 : 1) ||
    (a.data.order ?? Infinity) - (b.data.order ?? Infinity) || a.id.localeCompare(b.id)
  ).map(({ id, data: { title, shortTitle, description, maintained, preview } }) => {
    if (typeof preview !== "string") return { id, title, shortTitle, description, maintained, preview };
    const entry = media.get(preview);
    if (!entry) throw new Error(`Unknown preview for ${id}: ${preview}`);
    return { id, title, shortTitle, description, maintained, preview: { ...entry, alt: entry.label } };
  });
}
