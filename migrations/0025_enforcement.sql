-- ترحيل 0025: فرض القرار الإداري.
--
-- المشكلة التي يحلها: الإيقاف الإداري كان يكتب is_active = 0 وحده، وهو نفس
-- العمود الذي يكتبه صاحب الرمز، فكان يستطيع رفع الإيقاف بضغطة من لوحته.
-- الآن القرار يُسجَّل في moderation_actions ويُشار إليه من صف الرمز، وكل مسار
-- كتابة من المشترك يفحص enforce_action_id قبل أن يكتب.
--
-- كل الإضافات أعمدة بقيم افتراضية وجداول جديدة: لا صف قائم يُعاد كتابته.

ALTER TABLE codes ADD COLUMN enforce_action_id INTEGER;
ALTER TABLE codes ADD COLUMN enforce_at TEXT NOT NULL DEFAULT '';
ALTER TABLE codes ADD COLUMN enforce_final INTEGER NOT NULL DEFAULT 0;
ALTER TABLE codes ADD COLUMN enforce_prev_active INTEGER NOT NULL DEFAULT 0;
ALTER TABLE codes ADD COLUMN enforce_prev_reason TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS moderation_actions (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    ref                  TEXT    NOT NULL UNIQUE,
    target_type          TEXT    NOT NULL DEFAULT '',
    target_id            INTEGER NOT NULL DEFAULT 0,
    action               TEXT    NOT NULL DEFAULT '',
    reason_code          TEXT    NOT NULL DEFAULT '',
    reason_ar            TEXT    NOT NULL DEFAULT '',
    reason_en            TEXT    NOT NULL DEFAULT '',
    final                INTEGER NOT NULL DEFAULT 0,
    report_ref           TEXT    NOT NULL DEFAULT '',
    appeal_ref           TEXT    NOT NULL DEFAULT '',
    actor_id             INTEGER,
    actor_email          TEXT    NOT NULL DEFAULT '',
    created_at           TEXT    NOT NULL,
    ip_hash              TEXT    NOT NULL DEFAULT '',
    reverses_action_id   INTEGER,
    destination_snapshot TEXT    NOT NULL DEFAULT '',
    slug_snapshot        TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_moderation_time ON moderation_actions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_target ON moderation_actions(target_type, target_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_codes_enforced ON codes(enforce_action_id);
