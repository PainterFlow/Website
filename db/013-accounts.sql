CREATE TABLE accounts (
  id bigint PRIMARY KEY CHECK (id < 0),
  username text NOT NULL CHECK (username ~ '^[A-Za-z0-9_]{1,32}$' AND lower(username) <> 'painterflow11'),
  salt text NOT NULL,
  verifier text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}' CHECK (permissions <@ ARRAY['post_creation','dashboard','user_management','post_management'])
);
CREATE UNIQUE INDEX account_handle ON accounts (lower(username));
CREATE TABLE login_attempts (
  address text PRIMARY KEY,
  failures integer NOT NULL,
  expires_at timestamptz NOT NULL
);
-- Existing positive IDs belong to the GitHub owner. Password accounts use negative IDs.
ALTER TABLE pending_uploads ADD COLUMN owner_id bigint;
ALTER TABLE media_files ADD COLUMN owner_id bigint;
CREATE INDEX session_account ON editor_sessions (github_id);
