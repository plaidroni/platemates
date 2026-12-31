-- Shared workouts. A person is in at most one session, and a session is just the people in it.
CREATE TABLE live_members (
  user_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  crew_id TEXT NOT NULL,
  date TEXT NOT NULL,
  card TEXT NOT NULL,
  joined INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX live_members_session ON live_members (session_id);
CREATE INDEX live_members_crew ON live_members (crew_id);

-- Sets someone else logged for you. Your own phone adds them to your log, in order,
-- and remembers the last seq it used, so nothing is lost or counted twice.
CREATE TABLE live_ops (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  to_id TEXT NOT NULL,
  from_id TEXT NOT NULL,
  date TEXT NOT NULL,
  op TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX live_ops_to ON live_ops (to_id, seq);

CREATE TABLE habits (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  creatine INTEGER NOT NULL DEFAULT 0,
  water INTEGER NOT NULL DEFAULT 0,
  ids TEXT NOT NULL DEFAULT '[]',
  synced INTEGER NOT NULL,
  PRIMARY KEY (user_id, date)
) WITHOUT ROWID;

ALTER TABLE users ADD COLUMN habits TEXT;
-- Keys made before this were promised to be read-only, so they stay that way.
ALTER TABLE users ADD COLUMN widget_rw INTEGER NOT NULL DEFAULT 0;
