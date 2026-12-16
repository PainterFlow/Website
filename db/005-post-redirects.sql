BEGIN;
ALTER TABLE post_media DROP CONSTRAINT post_media_post_slug_fkey;
ALTER TABLE post_media ADD CONSTRAINT post_media_post_slug_fkey
  FOREIGN KEY (post_slug) REFERENCES posts ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE attachments DROP CONSTRAINT attachments_post_slug_fkey;
ALTER TABLE attachments ADD CONSTRAINT attachments_post_slug_fkey
  FOREIGN KEY (post_slug) REFERENCES posts ON UPDATE CASCADE ON DELETE CASCADE;

CREATE TABLE post_redirects (
  source_slug text PRIMARY KEY CHECK (source_slug ~ '^[a-z0-9][a-z0-9-]{0,99}$' AND source_slug <> 'drafts'),
  target_slug text NOT NULL REFERENCES posts ON UPDATE CASCADE ON DELETE CASCADE,
  deployment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX redirect_expiry ON post_redirects (expires_at);
COMMIT;
