BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX published_search ON posts USING gin
  ((title || ' ' || summary || ' ' || body) gin_trgm_ops) WHERE NOT privat;

CREATE TABLE request_limits (
  bucket text PRIMARY KEY,
  minute bigint NOT NULL,
  hits integer NOT NULL
);
CREATE INDEX request_limit_expiry ON request_limits (minute);
COMMIT;
