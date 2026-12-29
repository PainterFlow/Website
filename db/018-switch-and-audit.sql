ALTER TABLE editor_sessions ADD COLUMN switched_from bigint, ADD COLUMN return_hash text,
  ADD CHECK ((switched_from IS NULL) = (return_hash IS NULL)),
  ADD CHECK (switched_from > 0 AND github_id < 0 OR switched_from IS NULL);

-- Keep encrypted issued credentials separate from searchable audit details.
CREATE TABLE issued_changes (
  event bigint PRIMARY KEY REFERENCES audit_log ON DELETE CASCADE,
  old_salt text NOT NULL, old_value text,
  new_salt text NOT NULL, new_value text NOT NULL
);
