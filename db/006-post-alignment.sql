ALTER TABLE posts ADD COLUMN alignment text NOT NULL DEFAULT 'left'
  CHECK (alignment IN ('left', 'center', 'right'));
