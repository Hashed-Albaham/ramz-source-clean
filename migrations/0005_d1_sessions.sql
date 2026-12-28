-- ترحيل 0005: الجلسات في D1 بدل KV.
-- السبب: KV متاح في النهاية، فكان مستخدم يسجّل الدخول ثم يُطرد في الطلب التالي.
-- مولَّد من LATER_SCHEMA في src/lib/schema.js.

CREATE TABLE IF NOT EXISTS sessions (
    token_hash   TEXT    PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    created_at   TEXT    NOT NULL,
    expires_at   TEXT    NOT NULL,
    ip_hash      TEXT    NOT NULL DEFAULT '',
    user_agent   TEXT    NOT NULL DEFAULT ''
  );

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
