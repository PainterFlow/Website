BEGIN;
ALTER TABLE posts ADD COLUMN preview text NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN long_post boolean GENERATED ALWAYS AS (length(body) > 500) STORED;
-- NULL marks legacy rows. Verify them against rendered Markdown until the next save.
ALTER TABLE attachments ADD COLUMN embedded boolean;
ALTER TABLE attachments ALTER COLUMN embedded SET DEFAULT false;
DROP INDEX published_posts;
CREATE INDEX published_posts ON posts (published_at DESC, slug DESC) WHERE NOT privat;

-- A successful save consumes the reservation. Removed files rejoin the queue.
CREATE TABLE pending_uploads (
  id uuid PRIMARY KEY,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
CREATE INDEX upload_expiry ON pending_uploads (expires_at);
COMMIT;
