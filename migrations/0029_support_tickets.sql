-- تذاكر الدعم: مشترك يكتب، والإدارة ترد وتغلق. الرد يُرسل بالبريد ويُعرض في صفحته.
CREATE TABLE IF NOT EXISTS support_tickets (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    ref        TEXT    NOT NULL UNIQUE,
    user_id    INTEGER,
    email      TEXT    NOT NULL DEFAULT '',
    subject    TEXT    NOT NULL DEFAULT '',
    message    TEXT    NOT NULL DEFAULT '',
    status     TEXT    NOT NULL DEFAULT 'open',
    reply      TEXT    NOT NULL DEFAULT '',
    replied_at TEXT    NOT NULL DEFAULT '',
    replied_by INTEGER,
    created_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status, id DESC);
