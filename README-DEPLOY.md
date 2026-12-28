# رمز (Ramz) — نسخة قابلة للنقل

منصة رموز QR ديناميكية: روابط، كتالوج أصناف للمطاعم، بطاقة تعريف، صفحة روابط، شبكة واي فاي، وبطاقة جهة اتصال.
تعمل اليوم على Cloudflare Workers + D1 + R2. هذا الملف يشرح إعادة بنائها على حسابك.

---

## 1. ما في هذه الحزمة

| المسار | المحتوى |
|---|---|
| `src/` | كامل شيفرة العامل: `index.js` (الموجّه والمسارات)، `lib/` (البيانات، المصادقة، التسعير، البريد، التصميم)، `views/` (كل صفحة) |
| `public/` | الأصول الثابتة: CSS، JS في المتصفح، الخطوط، الشعار |
| `migrations/` | ملفات الترحيل بالترتيب (`0001_init.sql` …). تُطبَّق بالترتيب مرة واحدة |
| `scripts/` | `stamp-build.mjs` (يكتب وقت البناء ونسخة الأصول **قبل كل نشر**)، وأدوات أخرى |
| `wrangler.jsonc` | إعداد الإنتاج (اسم العامل، D1، R2، المتغيّرات العامة) |
| `wrangler.preview.jsonc` | إعداد نسخة المعاينة (قاعدة ومساحة منفصلتان) |
| `package.json` | الاعتماديات: `wrangler` فقط |
| `docs/` | مستندات القرارات والتصميم |
| `test/` | فحوص الوحدة والتكامل |
| `ramz-d1.sql` | تصدير كامل لقاعدة D1 الحيّة: المخطط + البيانات (SQLite) |
| `ramz-mysql.sql` | نفس القاعدة بصيغة MySQL 8: الأنواع، المفاتيح، الفهارس، المشغّلات، والبيانات |

---

## 2. النشر على Cloudflare (بالعربية)

### المتطلبات
- حساب Cloudflare (الخطة المجانية تكفي للبداية).
- Node.js 20+ و`npx wrangler`.

### الخطوات
1. **الاعتماديات**
   ```bash
   npm install
   npx wrangler login
   ```
2. **قاعدة D1**
   ```bash
   npx wrangler d1 create ramz-db
   ```
   انسخ `database_id` من الخرج وضعه في `wrangler.jsonc` مكان `database_id` الحالي.
3. **مساحة R2** (الصور المرفوعة)
   ```bash
   npx wrangler r2 bucket create ramz-media
   ```
   واربطها في `wrangler.jsonc` تحت `r2_buckets`.
4. **الترحيلات** — طبّقها بالترتيب على القاعدة البعيدة:
   ```bash
   for f in migrations/*.sql; do
     npx wrangler d1 execute DB --remote --config wrangler.jsonc --file "$f"
   done
   ```
   أو استورد التصدير الكامل مباشرة:
   ```bash
   npx wrangler d1 execute DB --remote --config wrangler.jsonc --file ramz-d1.sql
   ```
5. **الأسرار** — أسماؤها فقط (القيم تُدخل في اللحظة، ولا تُكتب في أي ملف):
   ```bash
   npx wrangler secret put RESEND_API_KEY      # بريد: إعادة التعيين، رموز التحقق، إشعارات البلاغ
   npx wrangler secret put GOOGLE_CLIENT_ID    # اختياري: الدخول بجوجل
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```
   المتغيّرات غير السرّية في `wrangler.jsonc` تحت `vars`: `MAIL_FROM`، `SITE_URL`، وأمثالها.
6. **البناء والنشر**
   ```bash
   node scripts/stamp-build.mjs     # إلزامي: يكتب وقت البناء ونسخة الأصول (?v=)
   npx wrangler deploy --config wrangler.jsonc
   ```
   بلا هذا السكربت تبقى روابط CSS/JS على نسخة قديمة في الكاش، فيرى الزائر تصميماً سابقاً.
7. **أول حساب إداري**
   - سجّل حساباً عادياً من `/signup`، ثم:
     ```bash
     npx wrangler d1 execute DB --remote --config wrangler.jsonc \
       --command "UPDATE users SET is_admin=1 WHERE email='you@example.com'"
     ```
   - لوحة الإدارة على `/admin`.
8. **الدومين**
   - من لوحة Cloudflare: أضف النطاق، ثم في `wrangler.jsonc` أضف `routes`:
     ```jsonc
     "routes": [{ "pattern": "example.com/*", "zone_name": "example.com" }]
     ```
   - وانشر من جديد. أول طلب بعد الربط يُنشئ الشهادة تلقائياً.
9. **المعاينة** (اختياري لكن مستحسن): كرّر الخطوات 2–4 بـ`wrangler.preview.jsonc` مع قاعدة وبكت منفصلين، وانشر بـ`--config wrangler.preview.jsonc`.

### ما يجب أن تراه بعد النشر
- `/` = 200، `/pricing` = 200، `/plan` = 200، `/faq` = 200.
- `/sitemap.xml` فيه ١٨ عنواناً، و`/robots.txt` يشير إليه.
- `/api/plan-quote` يعيد `{"ok":true,"price":3,…}`.

---

## 3. Deploy on Cloudflare (English)

1. `npm install && npx wrangler login`
2. `npx wrangler d1 create ramz-db` → paste the `database_id` into `wrangler.jsonc`.
3. `npx wrangler r2 bucket create ramz-media` → wire it under `r2_buckets`.
4. Apply migrations in order (`wrangler d1 execute DB --remote --file migrations/00xx.sql`), or import `ramz-d1.sql` in one go.
5. Secrets (names only): `RESEND_API_KEY`, optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
6. `node scripts/stamp-build.mjs && npx wrangler deploy --config wrangler.jsonc`.
   The stamp step is mandatory: it rewrites `?v=` on every asset so browsers pick up new CSS/JS.
7. Create an account at `/signup`, then `UPDATE users SET is_admin=1` for it, and open `/admin`.
8. Add your domain under `routes` in `wrangler.jsonc` and deploy again.

---

## 4. MySQL 8

`ramz-mysql.sql` is a full conversion of the live database: 27 tables, 30 indexes, 2 triggers, all rows.
Import:

```bash
mysql -u root -p -e "CREATE DATABASE ramz CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p ramz < ramz-mysql.sql
```

Notes on the conversion:
- `INTEGER PRIMARY KEY AUTOINCREMENT` → `BIGINT NOT NULL AUTO_INCREMENT`.
- Every SQLite `TEXT` column → `LONGTEXT`; indexes on those columns use a `(191)` prefix, which MySQL requires and which fits inside the 3072-byte index limit at `utf8mb4`.
- SQLite `RAISE(ABORT, …)` triggers → MySQL `SIGNAL SQLSTATE '45000'`.
- No foreign keys were declared in the source schema; the application enforces relations in SQL. If you want them enforced by MySQL, add them after the import.
- Timestamps are stored as ISO-8601 text (`2026-12-28T17:31:00Z`), mapped to `DATETIME`. A PHP layer reading them should parse with `DateTimeImmutable`.

---

## 5. ملاحظات لمن يبني نسخة PHP

- الشيفرة الحالية مقسومة عمداً: `src/lib` منطق بلا HTML، و`src/views` قوالب نصية. كل استعلام في `src/lib/db.js`، فيسهل نقله إلى PDO.
- المسارات كلها في `src/index.js` بنمط `get(/^…$/)` و`post(/^…$/)`؛ خريطة كاملة للـ endpoints تُقرأ من هناك مباشرة.
- الأسرار تُقرأ من البيئة لا من الشيفرة: `RESEND_API_KEY`، `GOOGLE_CLIENT_ID`، `GOOGLE_CLIENT_SECRET`.
- لا تستعمل `sessionStorage` للسلة في نسخة PHP إن أردت حفظها بين الأجهزة: السلة اليوم في المتصفح فقط (لا تُرسل إلى الخادم).
