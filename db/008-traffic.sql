BEGIN;
ALTER TABLE editor_sessions ADD COLUMN ip inet, ADD COLUMN location text;

CREATE TABLE site_traffic (
  bot boolean PRIMARY KEY,
  hits bigint NOT NULL DEFAULT 0
);
INSERT INTO site_traffic (bot) VALUES (true), (false);
COMMIT;
