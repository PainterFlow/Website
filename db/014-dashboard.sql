-- Usernames identify accounts publicly. Keep a stable foreign key across renames.
CREATE SEQUENCE account_keys AS bigint INCREMENT -1 MAXVALUE -1 START -1;
ALTER TABLE accounts ALTER COLUMN id SET DEFAULT nextval('account_keys'),
  ADD COLUMN issued_password text,
  DROP CONSTRAINT accounts_permissions_check,
  ADD CONSTRAINT accounts_permissions_check CHECK (permissions <@ ARRAY['post_creation','dashboard','user_management','post_management','audit_log']);
CREATE TABLE preferences (
  account bigint PRIMARY KEY,
  private boolean NOT NULL DEFAULT false,
  notifications boolean NOT NULL DEFAULT false,
  alerts boolean NOT NULL DEFAULT false
);
CREATE TABLE dashboard_push (
  token_hash text PRIMARY KEY REFERENCES editor_sessions ON DELETE CASCADE,
  endpoint text UNIQUE NOT NULL, p256dh text NOT NULL, auth text NOT NULL
);
CREATE TABLE rename_notices (token_hash text PRIMARY KEY, username text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE notifications (
  id bigserial PRIMARY KEY, recipient bigint NOT NULL, security_alert boolean NOT NULL DEFAULT false, message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inbox ON notifications (recipient, id DESC);
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY, actor text NOT NULL, action text NOT NULL,
  details jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_actor ON audit_log (lower(actor), id DESC);
CREATE INDEX audit_action ON audit_log (action, id DESC);
CREATE TABLE removed_accounts (
  event bigint PRIMARY KEY REFERENCES audit_log ON DELETE CASCADE,
  account bigint UNIQUE NOT NULL, username text NOT NULL, permissions text[] NOT NULL
);
