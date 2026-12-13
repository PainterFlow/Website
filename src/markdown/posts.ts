import { getCollection, type CollectionEntry } from "astro:content";

export function isShortPost(post: CollectionEntry<"posts">) {
  return (post.body?.trim().length ?? Infinity) <= 500;
}

export function getPosts({ includePrivat = false } = {}) {
  const files = import.meta.glob("../md-files/posts/**/*.md", { query: "?url" });
  if (!Object.keys(files).length) return Promise.resolve([]);
  return getCollection("posts", ({ data }) => includePrivat || !data.privat);
}
