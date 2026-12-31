CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'red',
  salt TEXT NOT NULL,
  pass TEXT NOT NULL,
  recovery TEXT NOT NULL,
  units TEXT NOT NULL DEFAULT 'lb',
  tz TEXT NOT NULL DEFAULT 'UTC',
  share TEXT NOT NULL DEFAULT 'highlights',
  plan TEXT,
  crew_id TEXT,
  since TEXT NOT NULL,
  stats TEXT NOT NULL DEFAULT '{}',
  widget TEXT UNIQUE,
  created INTEGER NOT NULL
);
CREATE INDEX users_crew ON users (crew_id);

CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE crews (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL,
  plan TEXT,
  created INTEGER NOT NULL
);

-- One row per user per day. data is the private log, pub is the most a crew could ever see.
CREATE TABLE days (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  data TEXT NOT NULL,
  pub TEXT NOT NULL,
  updated INTEGER NOT NULL,
  synced INTEGER NOT NULL,
  PRIMARY KEY (user_id, date)
) WITHOUT ROWID;

CREATE TABLE reactions (
  to_id TEXT NOT NULL, date TEXT NOT NULL, from_id TEXT NOT NULL, emoji TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (to_id, date, from_id, emoji)
) WITHOUT ROWID;
CREATE TABLE nudges (
  to_id TEXT NOT NULL, date TEXT NOT NULL, from_id TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (to_id, date, from_id)
) WITHOUT ROWID;

CREATE TABLE attempts (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX attempts_key ON attempts (key, at);
