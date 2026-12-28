-- ترحيل 0003: طبقة البلاغات وقائمة الحجب.
-- كل الجداول جديدة، فالتطبيق على قاعدة قائمة لا يمسّ أي صف موجود.

CREATE TABLE IF NOT EXISTS abuse_reports (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    ref             TEXT    NOT NULL UNIQUE,
    code_id         INTEGER,
    slug            TEXT    NOT NULL DEFAULT '',
    destination     TEXT    NOT NULL DEFAULT '',
    category        TEXT    NOT NULL DEFAULT 'other',
    description     TEXT    NOT NULL DEFAULT '',
    reporter_email  TEXT    NOT NULL DEFAULT '',
    status          TEXT    NOT NULL DEFAULT 'open',
    created_at      TEXT    NOT NULL,
    resolved_at     TEXT,
    resolved_by     INTEGER,
    resolution_note TEXT    NOT NULL DEFAULT '',
    ip_hash         TEXT    NOT NULL DEFAULT ''
  );

CREATE INDEX IF NOT EXISTS idx_abuse_status ON abuse_reports(status, id DESC);

CREATE TABLE IF NOT EXISTS blocklist (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    pattern    TEXT    NOT NULL,
    kind       TEXT    NOT NULL DEFAULT 'host',
    note       TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL,
    created_by INTEGER
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_blocklist_unique ON blocklist(kind, pattern);
