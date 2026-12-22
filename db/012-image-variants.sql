ALTER TABLE media_files
  ADD COLUMN IF NOT EXISTS webp uuid UNIQUE,
  ADD COLUMN IF NOT EXISTS webp_checked boolean NOT NULL DEFAULT false;
