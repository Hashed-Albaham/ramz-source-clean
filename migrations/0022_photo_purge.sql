-- مسح الصور بعد ستة أشهر من الإخفاء: سجل لكل مسح، وتحذيران مسبقان.
ALTER TABLE users ADD COLUMN photo_warned_30 TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN photo_warned_7 TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS photo_purges (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  code_id    INTEGER NOT NULL,
  objects    INTEGER NOT NULL DEFAULT 0,
  purged_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photo_purges_user ON photo_purges(user_id, purged_at);
