-- GitHub owners have positive IDs and no accounts row.
CREATE TABLE account_security (
  account bigint PRIMARY KEY,
  local_account bigint GENERATED ALWAYS AS (CASE WHEN account < 0 THEN account END) STORED
    REFERENCES accounts(id) ON DELETE CASCADE,
  handle uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  email text NOT NULL
);

CREATE TABLE email_verifications (
  session_hash text PRIMARY KEY REFERENCES editor_sessions(token_hash) ON DELETE CASCADE,
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);

CREATE TABLE passkeys (
  id text PRIMARY KEY,
  account bigint NOT NULL REFERENCES account_security ON DELETE CASCADE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL
);
CREATE INDEX account_passkeys ON passkeys(account);

CREATE TABLE backup_codes (
  code_hash text PRIMARY KEY,
  account bigint NOT NULL REFERENCES account_security ON DELETE CASCADE
);
CREATE INDEX account_codes ON backup_codes(account);

-- A null session denotes a sign-in challenge.
CREATE TABLE passkey_challenges (
  token_hash text PRIMARY KEY,
  session_hash text REFERENCES editor_sessions(token_hash) ON DELETE CASCADE,
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX challenge_expiry ON passkey_challenges(expires_at);
