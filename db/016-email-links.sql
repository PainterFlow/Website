CREATE TABLE backup_downloads (
  account bigint PRIMARY KEY REFERENCES account_security ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
