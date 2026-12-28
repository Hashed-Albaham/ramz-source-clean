-- ترحيل 0008: لوحة التسعير والإدارة. مولَّد من PRICING_SCHEMA في src/lib/schema.js.

CREATE TABLE IF NOT EXISTS plans (
    key           TEXT    PRIMARY KEY,
    name_ar       TEXT    NOT NULL,
    name_en       TEXT    NOT NULL,
    price_monthly INTEGER NOT NULL DEFAULT 0,
    price_annual  INTEGER NOT NULL DEFAULT 0,
    currency      TEXT    NOT NULL DEFAULT 'USD',
    limits_json   TEXT    NOT NULL DEFAULT '{}',
    features_json TEXT    NOT NULL DEFAULT '[]',
    features_en_json TEXT NOT NULL DEFAULT '[]',
    blurb_ar      TEXT    NOT NULL DEFAULT '',
    blurb_en      TEXT    NOT NULL DEFAULT '',
    is_active     INTEGER NOT NULL DEFAULT 1,
    is_custom     INTEGER NOT NULL DEFAULT 0,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT    NOT NULL,
    updated_at    TEXT    NOT NULL
  );

CREATE TABLE IF NOT EXISTS discounts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    kind        TEXT    NOT NULL DEFAULT 'percent',
    value       INTEGER NOT NULL DEFAULT 0,
    plan_key    TEXT,
    starts_at   TEXT    NOT NULL,
    ends_at     TEXT,
    is_active   INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT    NOT NULL
  );

CREATE TABLE IF NOT EXISTS coupons (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    code            TEXT    NOT NULL UNIQUE,
    discount_id     INTEGER NOT NULL REFERENCES discounts(id),
    usage_cap       INTEGER,
    per_account_cap INTEGER NOT NULL DEFAULT 1,
    used_count      INTEGER NOT NULL DEFAULT 0,
    starts_at       TEXT    NOT NULL,
    ends_at         TEXT,
    is_active       INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT    NOT NULL
  );

CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    coupon_id    INTEGER NOT NULL REFERENCES coupons(id),
    user_id      INTEGER NOT NULL REFERENCES users(id),
    plan_key     TEXT    NOT NULL DEFAULT '',
    amount_cents INTEGER NOT NULL DEFAULT 0,
    used_at      TEXT    NOT NULL
  );

CREATE INDEX IF NOT EXISTS idx_redemptions_coupon ON coupon_redemptions(coupon_id, user_id);

CREATE TABLE IF NOT EXISTS custom_requests (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    ref        TEXT    NOT NULL UNIQUE,
    name       TEXT    NOT NULL DEFAULT '',
    business   TEXT    NOT NULL DEFAULT '',
    need       TEXT    NOT NULL DEFAULT '',
    note       TEXT    NOT NULL DEFAULT '',
    email      TEXT    NOT NULL DEFAULT '',
    user_id    INTEGER REFERENCES users(id),
    status     TEXT    NOT NULL DEFAULT 'new',
    handled_at TEXT,
    handled_by INTEGER,
    ip_hash    TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL
  );

CREATE INDEX IF NOT EXISTS idx_custom_requests_status ON custom_requests(status, id DESC);

CREATE TABLE IF NOT EXISTS content (
    key        TEXT    PRIMARY KEY,
    value_ar   TEXT    NOT NULL DEFAULT '',
    value_en   TEXT    NOT NULL DEFAULT '',
    updated_at TEXT    NOT NULL
  );

CREATE TABLE IF NOT EXISTS footer_links (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    label_ar   TEXT    NOT NULL DEFAULT '',
    label_en   TEXT    NOT NULL DEFAULT '',
    url        TEXT    NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active  INTEGER NOT NULL DEFAULT 1
  );

ALTER TABLE audit_log ADD COLUMN entity TEXT NOT NULL DEFAULT '';

ALTER TABLE audit_log ADD COLUMN entity_id TEXT NOT NULL DEFAULT '';

ALTER TABLE audit_log ADD COLUMN before_json TEXT NOT NULL DEFAULT '';

ALTER TABLE audit_log ADD COLUMN after_json TEXT NOT NULL DEFAULT '';
