-- إشعار المشترك عند إيقاف رمزه، ومسار التظلّم. الملاحظة الداخلية تُخزَّن في
-- عمود لا يُقرأ إلا في لوحة الإدارة، ولا يدخل في أي عرض للمشترك.
CREATE TABLE IF NOT EXISTS account_notices (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    code_id       INTEGER,
    kind          TEXT    NOT NULL DEFAULT 'code_paused',
    title_ar      TEXT    NOT NULL DEFAULT '',
    title_en      TEXT    NOT NULL DEFAULT '',
    body_ar       TEXT    NOT NULL DEFAULT '',
    body_en       TEXT    NOT NULL DEFAULT '',
    action_href   TEXT    NOT NULL DEFAULT '',
    internal_note TEXT    NOT NULL DEFAULT '',
    read_at       TEXT    NOT NULL DEFAULT '',
    created_at    TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notices_user ON account_notices(user_id, id DESC);

CREATE TABLE IF NOT EXISTS appeals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ref         TEXT    NOT NULL UNIQUE,
    user_id     INTEGER NOT NULL,
    code_id     INTEGER,
    notice_id   INTEGER,
    slug        TEXT    NOT NULL DEFAULT '',
    message     TEXT    NOT NULL DEFAULT '',
    status      TEXT    NOT NULL DEFAULT 'open',
    decided_at  TEXT,
    decided_by  INTEGER,
    decision    TEXT    NOT NULL DEFAULT '',
    created_at  TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appeals_user ON appeals(user_id, id DESC);
