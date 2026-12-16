BEGIN;
CREATE TABLE media_files (
  id uuid PRIMARY KEY,
  name text UNIQUE NOT NULL CHECK (name ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$'),
  alt text NOT NULL,
  mime text NOT NULL,
  filename text,
  poster uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Keep the handle used in each post even when two old posts used the same name.
CREATE TABLE post_media (
  post_slug text REFERENCES posts ON DELETE CASCADE,
  name text NOT NULL,
  id uuid NOT NULL REFERENCES media_files,
  embedded boolean,
  PRIMARY KEY (post_slug, name)
);
CREATE INDEX media_usage ON post_media (id, post_slug);
INSERT INTO media_files (id, name, alt, mime)
SELECT id, CASE WHEN row_number() OVER (PARTITION BY name ORDER BY id) = 1 THEN name
  ELSE 'file-' || gen_random_uuid() END, alt, mime FROM attachments;
INSERT INTO post_media SELECT post_slug, name, id, embedded FROM attachments WHERE embedded IS DISTINCT FROM false;
-- Retain the old table for deployments that are still draining requests.
CREATE INDEX post_media_name ON post_media (name);
CREATE INDEX library_order ON media_files (created_at DESC, name);
COMMIT;
