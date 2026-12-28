# بيانات العرض التجريبي لرمز

مجلد `demo/` + `scripts/seed-demo.mjs`: حساب تجريبي كامل (14 رمزاً بالعربية والإنجليزية، 150 صنفاً بصور).

## خطوات التركيب (ثلاث نسخ)

1. `demo/` → جذر المشروع.
2. `scripts/seed-demo.mjs` → `scripts/`.
3. `demo/public/menu.pdf` و`demo/public/notes.html` → **`public/demo/`** (المسار `public/demo/menu.pdf` و`public/demo/notes.html`).
   هذان الملفان يُخدَمان من أصول المشروع نفسها، ورمزا «ملف PDF» و«نص» يشيران إليهما.
   ملاحظة: Cloudflare تخدم `notes.html` على `/demo/notes` (بلا امتداد)، و`/demo/notes.html` يعيد 307. السكربت يستخدم المسار الصحيح.

## التشغيل

```bash
node scripts/seed-demo.mjs --preview --upload    # المعاينة + رفع الصور
node scripts/seed-demo.mjs --prod --upload       # الإنتاج بعد الموافقة
```

خيارات: `--dry-run`، `--skip-verify`، `--media-limit=N`، `--local`، `--password=...`.

## الرموز التي يُنشئها (14)

| النوع في المنتج | slug | المسار |
| --- | --- | --- |
| كتالوج (menu) | `demomenu` | `/p/demomenu` |
| كتالوج (menu) | `demomenuen` | `/p/demomenuen` |
| بطاقة تعريف (card) | `democard` | `/p/democard` |
| بطاقة تعريف (card) | `democarden` | `/p/democarden` |
| صفحة روابط (links) | `demolinks` | `/p/demolinks` |
| صفحة روابط (links) | `demolinksen` | `/p/demolinksen` |
| واي فاي (wifi) | `demowifi` | `/p/demowifi` |
| واي فاي (wifi) | `demowifien` | `/p/demowifien` |
| vCard (vcard) | `demovcard` | `/p/demovcard` |
| vCard (vcard) | `demovcarden` | `/p/demovcarden` |
| رابط (link) | `demopdf` | `/r/demopdf` → `/demo/menu.pdf` |
| رابط (link) | `demopdfen` | `/r/demopdfen` → `/demo/menu.pdf` |
| رابط (link) | `demotext` | `/r/demotext` → `/demo/notes` |
| رابط (link) | `demotexten` | `/r/demotexten` → `/demo/notes` |

الأنواع الستة في المنتج هي: link, menu, card, links, wifi, vcard — ولا يوجد نوع «ملف» ولا «نص».
الملف والنص هنا ملفان حقيقيان نستضيفهما بأنفسنا، ويُفتحان من رمزَي «رابط».

## ما يفعله السكربت

- مستخدم واحد `demo@ramz.page` باسم «مطعم بيت الشام (تجريبي)»، خطة `pro`، كلمة مرور في `demo/demo-password.txt` (أو `--password=` أو `DEMO_PASSWORD`). لا يلمس أي مستخدم آخر.
- upsert على `slug` (تشغيل متكرر بلا تكرار)، ويحذف أي رمز للحساب التجريبي خارج الخطة، ويحفظ `scans_total`.
- تحقق بعد البذر: 200 لكل صفحة مستضافة، ولكل رابط تحويل ثم 200 من الهدف بنوع المحتوى المتوقع (`application/pdf` / `text/html`)، وHEAD لكل صورة (200 + image/jpeg).
- يكتب ويطبع `demo/links.md`.

## ملاحظات

- مفاتيح الصور `menu/demo-<hash>.jpg` والمسارات `/media/menu/demo-<hash>.jpg`؛ البادئة تمنع التصادم مع صور المستخدمين.
- رقم الواتساب وهمي مقصود (`+966500000000`).
- لا حقل «مميز» في البيانات: الوسم يرسمه المنتج لأول صنف له صورة في القسم الأول.
