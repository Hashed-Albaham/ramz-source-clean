-- ترحيل 0002: التحقق بالبريد، ودخول جوجل.
--
-- مكتوب يدوياً، وليس مولَّداً من src/lib/schema.js. لا تشغّل
-- `npm run migrations:build` بعد إضافة هذا الملف: سكربت التوليد يعيد كتابة
-- 0001 من schema.js، و0001 مطبَّق على قاعدة الإنتاج بالاسم، فتغيّره يعني
-- انحراف القاعدة عن المصدر بصمت.

-- 1) أعمدة التحقق على جدول المستخدمين.
--    verification_required يعني: هذا الحساب أُنشئ في وقت كان البريد موصولاً به،
--    فيجب أن يثبت بريده. الحسابات التي سبقت هذا الترحيل لا تُطلب منها إثبات،
--    فلا يُقفل أحد خارج خدمته.
ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN email_verified_at TEXT;
ALTER TABLE users ADD COLUMN verification_required INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN google_sub TEXT;

-- معرّف جوجل الثابت. القيم الفارغة لا تتعارض في فهرس UNIQUE في SQLite.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);

-- 2) ترحيل لمرة واحدة: كل حساب موجود قبل هذا الترحيل يُعدّ مُتحقَّقاً.
--    في قاعدة الإنتاج اليوم صفّ واحد فقط (حساب المالك)، وهذا ما يُبقيه داخلاً.
UPDATE users SET email_verified = 1, email_verified_at = created_at WHERE email_verified = 0;

-- 3) أكواد التحقق بالبريد. يُحفظ الهاش فقط، والكود نفسه لا يُخزَّن أبداً.
CREATE TABLE IF NOT EXISTS email_codes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    email       TEXT    NOT NULL,
    code_hash   TEXT    NOT NULL,
    created_at  TEXT    NOT NULL,
    expires_at  TEXT    NOT NULL,
    consumed_at TEXT,
    attempts    INTEGER NOT NULL DEFAULT 0,
    ip_hash     TEXT    NOT NULL DEFAULT ''
  );

CREATE INDEX IF NOT EXISTS idx_email_codes_user ON email_codes(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_email_codes_email ON email_codes(email, id DESC);

-- 4) حالات OAuth لدخول جوجل: تُستهلك مرة واحدة، وتحمل code_verifier لـ PKCE.
CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash    TEXT    PRIMARY KEY,
    code_verifier TEXT    NOT NULL,
    nonce         TEXT    NOT NULL DEFAULT '',
    created_at    TEXT    NOT NULL,
    expires_at    TEXT    NOT NULL,
    consumed_at   TEXT,
    ip_hash       TEXT    NOT NULL DEFAULT ''
  );

CREATE INDEX IF NOT EXISTS idx_oauth_states_created ON oauth_states(created_at DESC);
