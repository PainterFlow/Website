// Match PostgreSQL length(body) in posts.long_post, including emoji and newlines.
export function isLongPost(body: string) {
  const limit = 500;
  if (body.length <= limit) return false;
  if (body.length > limit * 2) return true;
  return Array.from(body).length > limit;
}
