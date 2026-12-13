BEGIN;
CREATE TABLE editor_sessions (
  token_hash text PRIMARY KEY,
  github_id bigint NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX session_expiry ON editor_sessions (expires_at);

CREATE TABLE posts (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,99}$' AND slug <> 'drafts'),
  author_id bigint NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  summary text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  privat boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  revision integer NOT NULL DEFAULT 1,
  CHECK (privat OR published_at IS NOT NULL)
);
CREATE INDEX published_posts ON posts (published_at DESC) WHERE NOT privat;

CREATE TABLE attachments (
  id uuid PRIMARY KEY,
  post_slug text NOT NULL REFERENCES posts ON DELETE CASCADE,
  name text NOT NULL CHECK (name ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$'),
  alt text NOT NULL,
  mime text NOT NULL,
  UNIQUE (post_slug, name)
);
COMMIT;
