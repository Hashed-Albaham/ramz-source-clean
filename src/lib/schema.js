// مخطط قاعدة D1.
//
// BASE_SCHEMA هو ما في الترحيل 0001، وهو مطبَّق على قاعدة الإنتاج ولا يُعاد توليده.
// LATER_SCHEMA يحمل ما أُضيف بعده، ويُولَّد كل واحد منهما في ملف ترحيل مرقّم.
// سكربت `npm run migrations:build` يكتب 0001 من BASE_SCHEMA و0005 من LATER_SCHEMA.
//
// أي إضافة جديدة تُوضع في LATER_SCHEMA بترحيل جديد، ولا تُعدَّل 0001.

export const BASE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT    NOT NULL UNIQUE,
    display_name  TEXT    NOT NULL DEFAULT '',
    password_hash TEXT    NOT NULL,
    plan          TEXT    NOT NULL DEFAULT 'free',
    status        TEXT    NOT NULL DEFAULT 'active',
    is_admin      INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT    NOT NULL,
    last_login_at TEXT
  )`,

  `CREATE TABLE IF NOT EXISTS codes (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    slug         TEXT    NOT NULL UNIQUE,
    name         TEXT    NOT NULL,
    type         TEXT    NOT NULL DEFAULT 'link',
    destination  TEXT    NOT NULL DEFAULT '',
    content      TEXT    NOT NULL DEFAULT '{}',
    is_active    INTEGER NOT NULL DEFAULT 1,
    scans_total  INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT    NOT NULL,
    updated_at   TEXT    NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_codes_user ON codes(user_id, id DESC)`,

  `CREATE TABLE IF NOT EXISTS scans (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code_id    INTEGER NOT NULL REFERENCES codes(id),
    scanned_at TEXT    NOT NULL,
    ip_hash    TEXT    NOT NULL DEFAULT '',
    user_agent TEXT    NOT NULL DEFAULT '',
    referer    TEXT    NOT NULL DEFAULT ''
  )`,

  `CREATE INDEX IF NOT EXISTS idx_scans_code ON scans(code_id, scanned_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_scans_time ON scans(scanned_at DESC)`,

  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT    PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT    NOT NULL,
    expires_at TEXT    NOT NULL,
    used_at    TEXT
  )`,

  `CREATE TABLE IF NOT EXISTS plan_requests (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    plan        TEXT    NOT NULL,
    note        TEXT    NOT NULL DEFAULT '',
    status      TEXT    NOT NULL DEFAULT 'pending',
    created_at  TEXT    NOT NULL,
    resolved_at TEXT,
    resolved_by INTEGER
  )`,

  `CREATE INDEX IF NOT EXISTS idx_planreq_status ON plan_requests(status, id DESC)`,

  `CREATE TABLE IF NOT EXISTS outbox (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    to_email   TEXT NOT NULL,
    subject    TEXT NOT NULL,
    body       TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS audit_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at  TEXT    NOT NULL,
    actor_id    INTEGER,
    actor_email TEXT    NOT NULL DEFAULT '',
    action      TEXT    NOT NULL,
    target      TEXT    NOT NULL DEFAULT '',
    detail      TEXT    NOT NULL DEFAULT '',
    ip_hash     TEXT    NOT NULL DEFAULT ''
  )`,

  `CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_log(created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS rate_limits (
    key          TEXT    PRIMARY KEY,
    window_start INTEGER NOT NULL,
    count        INTEGER NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,

];

// جداول طبقة الإساءة والشروط (الترحيل 0003). تُنشأ هنا أيضاً كي يعمل
// ensureSchema على قاعدة محلية جديدة، لكن ملف الترحيل هو المصدر المطبَّق.
export const ABUSE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS abuse_reports (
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
  )`,

  `CREATE INDEX IF NOT EXISTS idx_abuse_status ON abuse_reports(status, id DESC)`,

  `CREATE TABLE IF NOT EXISTS blocklist (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    pattern    TEXT    NOT NULL,
    kind       TEXT    NOT NULL DEFAULT 'host',
    note       TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL,
    created_by INTEGER
  )`,

  `CREATE UNIQUE INDEX IF NOT EXISTS idx_blocklist_unique ON blocklist(kind, pattern)`,
];

// 0005: الجلسات في D1 بدل KV. سبب التغيير أن KV متاح في النهاية (eventually
// consistent)، فكان مستخدم يسجّل الدخول ثم يُطرد في الطلب التالي لأن الكتابة لم
// تصل بعد إلى الموقع الذي خدم الطلب. D1 متسق فوراً.
export const LATER_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash   TEXT    PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    created_at   TEXT    NOT NULL,
    expires_at   TEXT    NOT NULL,
    ip_hash      TEXT    NOT NULL DEFAULT '',
    user_agent   TEXT    NOT NULL DEFAULT ''
  )`,

  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at)`,
];

// 0006: ترحيل المسحات اليومي. الصف الخام في scans يبقى ٩٠ يوماً ثم يُحذف،
// والعدّ اليومي هنا يبقى ١٣ شهراً، فيبقى الإجمالي والتاريخ كاملين للعميل بينما
// لا ينمو الجدول الخام بلا حد. المفتاح (code_id, day) يجعل إعادة الترحيل
// تستبدل القيمة بدل أن تضاعفها.
export const ROLLUP_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS scan_daily (
    code_id  INTEGER NOT NULL REFERENCES codes(id),
    day      TEXT    NOT NULL,
    scans    INTEGER NOT NULL DEFAULT 0,
    devices  TEXT    NOT NULL DEFAULT '{}',
    sources  TEXT    NOT NULL DEFAULT '{}',
    first_at TEXT    NOT NULL DEFAULT '',
    last_at  TEXT    NOT NULL DEFAULT '',
    PRIMARY KEY (code_id, day)
  )`,

  `CREATE INDEX IF NOT EXISTS idx_scandaily_day ON scan_daily(day)`,
];

// 0007: نافذة خمول للجلسة. last_seen_at يُحدَّث عند النشاط (بساعة كأقصى تردد)،
// فجلسة لم تُستخدم ٧ أيام تنتهي ولو بقي عمرها المطلق ٣٠ يوماً.
export const SESSION_IDLE_SCHEMA = [
  `ALTER TABLE sessions ADD COLUMN last_seen_at TEXT NOT NULL DEFAULT ''`,
  `UPDATE sessions SET last_seen_at = created_at WHERE last_seen_at = ''`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_seen ON sessions(last_seen_at)`,
];

// 0008: لوحة التسعير والإدارة.
//
// الأسعار والخطط والخصومات والكوبونات والعروض المؤقتة صارت بيانات لا ثوابت،
// فالسعر الذي يعرضه الموقع هو السعر الذي يُحسب عند الدفع، من مصدر واحد.
// وسجل التدقيق يحمل قبل/بعد كقيم JSON منظّمة، لا جملة وصفية، ليصح الرجوع عن
// أي تغيير لاحقاً.
export const PRICING_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS plans (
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
  )`,

  `CREATE TABLE IF NOT EXISTS discounts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    kind        TEXT    NOT NULL DEFAULT 'percent',
    value       INTEGER NOT NULL DEFAULT 0,
    plan_key    TEXT,
    starts_at   TEXT    NOT NULL,
    ends_at     TEXT,
    is_active   INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT    NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS coupons (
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
  )`,

  `CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    coupon_id    INTEGER NOT NULL REFERENCES coupons(id),
    user_id      INTEGER NOT NULL REFERENCES users(id),
    plan_key     TEXT    NOT NULL DEFAULT '',
    amount_cents INTEGER NOT NULL DEFAULT 0,
    used_at      TEXT    NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_redemptions_coupon ON coupon_redemptions(coupon_id, user_id)`,

  `CREATE TABLE IF NOT EXISTS custom_requests (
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
  )`,

  `CREATE INDEX IF NOT EXISTS idx_custom_requests_status ON custom_requests(status, id DESC)`,

  // المحتوى الذي يحرّره المدير: نص عربي ونص إنجليزي لكل مفتاح، وتوابع اللغة
  // تُعرض من العربي حين يُترك الإنجليزي فارغاً. لا يُفرض على المالك كتابة
  // الشيء مرتين، ولا يظهر فراغ في الصفحة الإنجليزية.
  `CREATE TABLE IF NOT EXISTS content (
    key        TEXT    PRIMARY KEY,
    value_ar   TEXT    NOT NULL DEFAULT '',
    value_en   TEXT    NOT NULL DEFAULT '',
    updated_at TEXT    NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS footer_links (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    label_ar   TEXT    NOT NULL DEFAULT '',
    label_en   TEXT    NOT NULL DEFAULT '',
    url        TEXT    NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active  INTEGER NOT NULL DEFAULT 1
  )`,

  `ALTER TABLE audit_log ADD COLUMN entity TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE audit_log ADD COLUMN entity_id TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE audit_log ADD COLUMN before_json TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE audit_log ADD COLUMN after_json TEXT NOT NULL DEFAULT ''`,
];

// المخطط الكامل الذي يبنيه ensureSchema في التطوير. لا يحوي عبارات ALTER،
// لأنها غير قابلة للتكرار؛ جداول التسعير والمحتوى تأتي من ملف الترحيل.
// جداول قرارات الإدارة (الترحيل 0025). الجدول والفهارس فقط: أعمدة codes
// تأتي من الترحيل وحده، لأن ALTER TABLE لا يُعاد تنفيذه بأمان عند كل عزل.
export const ENFORCEMENT_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS moderation_actions (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_moderation_time ON moderation_actions(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_moderation_target ON moderation_actions(target_type, target_id, id DESC)`,
];

export const SCHEMA = [...BASE_SCHEMA, ...ABUSE_SCHEMA, ...LATER_SCHEMA, ...ROLLUP_SCHEMA, ...ENFORCEMENT_SCHEMA];

// لغة الصفحة المستضافة: يختارها صاحب الرمز، فيراها الزائر بلغته أول مرة
// ويستطيع التبديل. عمود على codes لأن القائمة قد تكون عربية والبطاقة إنجليزية.
export const CODE_LANG_SCHEMA = [
  `ALTER TABLE codes ADD COLUMN lang TEXT NOT NULL DEFAULT 'ar'`,
];

// تصميم الرمز المحفوظ لكل رمز، ونص الإطار الافتراضي لكل حساب.
export const DESIGN_SCHEMA = [
  `ALTER TABLE codes ADD COLUMN design TEXT`,
  `ALTER TABLE users ADD COLUMN frame_text_ar TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN frame_text_en TEXT NOT NULL DEFAULT ''`,
];
