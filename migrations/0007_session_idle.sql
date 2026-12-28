-- ترحيل 0007: نافذة الخمول للجلسات. مولَّد من SESSION_IDLE_SCHEMA في src/lib/schema.js.

ALTER TABLE sessions ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT '';

UPDATE sessions SET last_seen_at = created_at WHERE last_seen_at = '';

CREATE INDEX IF NOT EXISTS idx_sessions_seen ON sessions(last_seen_at);
