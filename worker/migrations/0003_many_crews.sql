-- People can be in several crews, and choose what each one sees.
CREATE TABLE memberships (
  user_id TEXT NOT NULL,
  crew_id TEXT NOT NULL,
  share TEXT NOT NULL DEFAULT 'highlights',
  joined INTEGER NOT NULL,
  PRIMARY KEY (user_id, crew_id)
) WITHOUT ROWID;
CREATE INDEX memberships_crew ON memberships (crew_id);
INSERT INTO memberships (user_id, crew_id, share, joined)
  SELECT id, crew_id, share, created FROM users WHERE crew_id IS NOT NULL AND crew_id IN (SELECT id FROM crews);

-- Which crew's plan to train by when you have no plan of your own. Empty means the first one you joined.
ALTER TABLE users ADD COLUMN follow TEXT;
