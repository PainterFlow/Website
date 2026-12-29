ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS target bigint REFERENCES accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS request_kind text CHECK (request_kind IN ('password', 'username'));
