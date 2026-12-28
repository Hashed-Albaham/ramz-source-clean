# مخطط قاعدة البيانات

قاعدة D1 (SQLite). كل جدول هنا موجود في `src/lib/schema.js` ومطبَّق على الإنتاج عبر `migrations/`.

العمود «بيانات مستخدم» يعني أن الجدول يحمل ما يخص عميلاً حقيقياً، فيدخل في التصدير والنسخ الاحتياطي ويحتاج حماية عند النقل.

## users

بيانات مستخدم: نعم

| العمود |
|---|
| `id            INTEGER PRIMARY KEY AUTOINCREMENT` |
| `email         TEXT    NOT NULL UNIQUE` |
| `display_name  TEXT    NOT NULL DEFAULT ''` |
| `password_hash TEXT    NOT NULL` |
| `plan          TEXT    NOT NULL DEFAULT 'free'` |
| `status        TEXT    NOT NULL DEFAULT 'active'` |
| `is_admin      INTEGER NOT NULL DEFAULT 0` |
| `created_at    TEXT    NOT NULL` |
| `last_login_at TEXT` |

## codes

بيانات مستخدم: نعم

| العمود |
|---|
| `id           INTEGER PRIMARY KEY AUTOINCREMENT` |
| `user_id      INTEGER NOT NULL REFERENCES users(id)` |
| `slug         TEXT    NOT NULL UNIQUE` |
| `name         TEXT    NOT NULL` |
| `type         TEXT    NOT NULL DEFAULT 'link'` |
| `destination  TEXT    NOT NULL DEFAULT ''` |
| `content      TEXT    NOT NULL DEFAULT '{}'` |
| `is_active    INTEGER NOT NULL DEFAULT 1` |
| `scans_total  INTEGER NOT NULL DEFAULT 0` |
| `created_at   TEXT    NOT NULL` |
| `updated_at   TEXT    NOT NULL` |

## scans

بيانات مستخدم: نعم

| العمود |
|---|
| `id         INTEGER PRIMARY KEY AUTOINCREMENT` |
| `code_id    INTEGER NOT NULL REFERENCES codes(id)` |
| `scanned_at TEXT    NOT NULL` |
| `ip_hash    TEXT    NOT NULL DEFAULT ''` |
| `user_agent TEXT    NOT NULL DEFAULT ''` |
| `referer    TEXT    NOT NULL DEFAULT ''` |

## password_resets

بيانات مستخدم: نعم

| العمود |
|---|
| `token_hash TEXT    PRIMARY KEY` |
| `user_id    INTEGER NOT NULL REFERENCES users(id)` |
| `created_at TEXT    NOT NULL` |
| `expires_at TEXT    NOT NULL` |
| `used_at    TEXT` |

## plan_requests

بيانات مستخدم: نعم

| العمود |
|---|
| `id          INTEGER PRIMARY KEY AUTOINCREMENT` |
| `user_id     INTEGER NOT NULL REFERENCES users(id)` |
| `plan        TEXT    NOT NULL` |
| `note        TEXT    NOT NULL DEFAULT ''` |
| `status      TEXT    NOT NULL DEFAULT 'pending'` |
| `created_at  TEXT    NOT NULL` |
| `resolved_at TEXT` |
| `resolved_by INTEGER` |

## outbox

بيانات مستخدم: نعم

| العمود |
|---|
| `id         INTEGER PRIMARY KEY AUTOINCREMENT` |
| `created_at TEXT NOT NULL` |
| `to_email   TEXT NOT NULL` |
| `subject    TEXT NOT NULL` |
| `body       TEXT NOT NULL` |

## audit_log

بيانات مستخدم: لا

| العمود |
|---|
| `id          INTEGER PRIMARY KEY AUTOINCREMENT` |
| `created_at  TEXT    NOT NULL` |
| `actor_id    INTEGER` |
| `actor_email TEXT    NOT NULL DEFAULT ''` |
| `action      TEXT    NOT NULL` |
| `target      TEXT    NOT NULL DEFAULT ''` |
| `detail      TEXT    NOT NULL DEFAULT ''` |
| `ip_hash     TEXT    NOT NULL DEFAULT ''` |

## rate_limits

بيانات مستخدم: لا

| العمود |
|---|
| `key          TEXT    PRIMARY KEY` |
| `window_start INTEGER NOT NULL` |
| `count        INTEGER NOT NULL` |

## settings

بيانات مستخدم: لا

| العمود |
|---|
| `key   TEXT PRIMARY KEY` |
| `value TEXT NOT NULL` |

## abuse_reports

بيانات مستخدم: نعم

| العمود |
|---|
| `id              INTEGER PRIMARY KEY AUTOINCREMENT` |
| `ref             TEXT    NOT NULL UNIQUE` |
| `code_id         INTEGER` |
| `slug            TEXT    NOT NULL DEFAULT ''` |
| `destination     TEXT    NOT NULL DEFAULT ''` |
| `category        TEXT    NOT NULL DEFAULT 'other'` |
| `description     TEXT    NOT NULL DEFAULT ''` |
| `reporter_email  TEXT    NOT NULL DEFAULT ''` |
| `status          TEXT    NOT NULL DEFAULT 'open'` |
| `created_at      TEXT    NOT NULL` |
| `resolved_at     TEXT` |
| `resolved_by     INTEGER` |
| `resolution_note TEXT    NOT NULL DEFAULT ''` |
| `ip_hash         TEXT    NOT NULL DEFAULT ''` |

## blocklist

بيانات مستخدم: لا

| العمود |
|---|
| `id         INTEGER PRIMARY KEY AUTOINCREMENT` |
| `pattern    TEXT    NOT NULL` |
| `kind       TEXT    NOT NULL DEFAULT 'host'` |
| `note       TEXT    NOT NULL DEFAULT ''` |
| `created_at TEXT    NOT NULL` |
| `created_by INTEGER` |

## sessions

بيانات مستخدم: نعم

| العمود |
|---|
| `token_hash   TEXT    PRIMARY KEY` |
| `user_id      INTEGER NOT NULL REFERENCES users(id)` |
| `created_at   TEXT    NOT NULL` |
| `expires_at   TEXT    NOT NULL` |
| `ip_hash      TEXT    NOT NULL DEFAULT ''` |
| `user_agent   TEXT    NOT NULL DEFAULT ''` |

## scan_daily

بيانات مستخدم: نعم

| العمود |
|---|
| `code_id INTEGER NOT NULL REFERENCES codes(id)` |
| `day     TEXT    NOT NULL` |
| `scans   INTEGER NOT NULL DEFAULT 0` |
| `PRIMARY KEY (code_id, day)` |

## plans

بيانات مستخدم: لا

| العمود |
|---|
| `key           TEXT    PRIMARY KEY` |
| `name_ar       TEXT    NOT NULL` |
| `name_en       TEXT    NOT NULL` |
| `price_monthly INTEGER NOT NULL DEFAULT 0` |
| `price_annual  INTEGER NOT NULL DEFAULT 0` |
| `currency      TEXT    NOT NULL DEFAULT 'USD'` |
| `limits_json   TEXT    NOT NULL DEFAULT '{}'` |
| `features_json TEXT    NOT NULL DEFAULT '[]'` |
| `features_en_json TEXT NOT NULL DEFAULT '[]'` |
| `blurb_ar      TEXT    NOT NULL DEFAULT ''` |
| `blurb_en      TEXT    NOT NULL DEFAULT ''` |
| `is_active     INTEGER NOT NULL DEFAULT 1` |
| `is_custom     INTEGER NOT NULL DEFAULT 0` |
| `sort_order    INTEGER NOT NULL DEFAULT 0` |
| `created_at    TEXT    NOT NULL` |
| `updated_at    TEXT    NOT NULL` |

## discounts

بيانات مستخدم: لا

| العمود |
|---|
| `id          INTEGER PRIMARY KEY AUTOINCREMENT` |
| `name        TEXT    NOT NULL` |
| `kind        TEXT    NOT NULL DEFAULT 'percent'` |
| `value       INTEGER NOT NULL DEFAULT 0` |
| `plan_key    TEXT` |
| `starts_at   TEXT    NOT NULL` |
| `ends_at     TEXT` |
| `is_active   INTEGER NOT NULL DEFAULT 1` |
| `created_at  TEXT    NOT NULL` |

## coupons

بيانات مستخدم: لا

| العمود |
|---|
| `id              INTEGER PRIMARY KEY AUTOINCREMENT` |
| `code            TEXT    NOT NULL UNIQUE` |
| `discount_id     INTEGER NOT NULL REFERENCES discounts(id)` |
| `usage_cap       INTEGER` |
| `per_account_cap INTEGER NOT NULL DEFAULT 1` |
| `used_count      INTEGER NOT NULL DEFAULT 0` |
| `starts_at       TEXT    NOT NULL` |
| `ends_at         TEXT` |
| `is_active       INTEGER NOT NULL DEFAULT 1` |
| `created_at      TEXT    NOT NULL` |

## coupon_redemptions

بيانات مستخدم: نعم

| العمود |
|---|
| `id           INTEGER PRIMARY KEY AUTOINCREMENT` |
| `coupon_id    INTEGER NOT NULL REFERENCES coupons(id)` |
| `user_id      INTEGER NOT NULL REFERENCES users(id)` |
| `plan_key     TEXT    NOT NULL DEFAULT ''` |
| `amount_cents INTEGER NOT NULL DEFAULT 0` |
| `used_at      TEXT    NOT NULL` |

## custom_requests

بيانات مستخدم: نعم

| العمود |
|---|
| `id         INTEGER PRIMARY KEY AUTOINCREMENT` |
| `ref        TEXT    NOT NULL UNIQUE` |
| `name       TEXT    NOT NULL DEFAULT ''` |
| `business   TEXT    NOT NULL DEFAULT ''` |
| `need       TEXT    NOT NULL DEFAULT ''` |
| `note       TEXT    NOT NULL DEFAULT ''` |
| `email      TEXT    NOT NULL DEFAULT ''` |
| `user_id    INTEGER REFERENCES users(id)` |
| `status     TEXT    NOT NULL DEFAULT 'new'` |
| `handled_at TEXT` |
| `handled_by INTEGER` |
| `ip_hash    TEXT    NOT NULL DEFAULT ''` |
| `created_at TEXT    NOT NULL` |

## content

بيانات مستخدم: لا

| العمود |
|---|
| `key        TEXT    PRIMARY KEY` |
| `value_ar   TEXT    NOT NULL DEFAULT ''` |
| `value_en   TEXT    NOT NULL DEFAULT ''` |
| `updated_at TEXT    NOT NULL` |

## footer_links

بيانات مستخدم: لا

| العمود |
|---|
| `id         INTEGER PRIMARY KEY AUTOINCREMENT` |
| `label_ar   TEXT    NOT NULL DEFAULT ''` |
| `label_en   TEXT    NOT NULL DEFAULT ''` |
| `url        TEXT    NOT NULL DEFAULT ''` |
| `sort_order INTEGER NOT NULL DEFAULT 0` |
| `is_active  INTEGER NOT NULL DEFAULT 1` |
