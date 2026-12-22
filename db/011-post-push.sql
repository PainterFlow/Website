CREATE TABLE IF NOT EXISTS post_push (
  origin text NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  PRIMARY KEY (origin, endpoint)
);
