import { getCollection } from "astro:content";

export function getPosts() {
  const files = import.meta.glob("../../md-files/posts/**/*.md", { query: "?url" });
  return Object.keys(files).length ? getCollection("posts") : Promise.resolve([]);
}
