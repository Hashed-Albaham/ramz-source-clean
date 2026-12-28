-- سياسة الهبوط: مهلة 14 يوماً مرة واحدة في السنة، ثم إيقاف الزائد لا حذفه.
ALTER TABLE users ADD COLUMN grace_started_at TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN grace_ends_at TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN last_grace_at TEXT NOT NULL DEFAULT '';
ALTER TABLE codes ADD COLUMN paused_reason TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_codes_user_active ON codes(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_users_grace ON users(grace_ends_at);
