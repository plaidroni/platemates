-- Training blocks laid over the weekly plan
ALTER TABLE users ADD COLUMN blocks TEXT;
-- The last local date an evening reminder went out
ALTER TABLE users ADD COLUMN reminded TEXT;

-- Phones and browsers that asked for the evening creatine reminder
CREATE TABLE push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX push_subs_user ON push_subs (user_id);
-- The key pair that signs notifications, made by the server itself the first time
CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
