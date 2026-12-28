// يكتب وقت البناء وأحدث تعديل في ملفات المحتوى إلى src/lib/build.js قبل النشر.
// sitemap يستعمل CONTENT_UPDATED لا وقت البناء: تاريخ يتغيّر مع كل نشرة لا يقول
// شيئاً عن المحتوى، والزاحف يتعلّم تجاهله. نشر بلا تعديل لا يحرّكه، وتعديل نص
// في صفحة عامة يحرّكه.
import { writeFileSync, statSync, readFileSync } from 'node:fs';

const CONTENT_FILES = [
  'src/views/public.js',
  'src/views/pages.js',
  'src/views/legal.js',
  'src/lib/i18n.js',
  'src/lib/content.js',
  'src/lib/content-keys.js',
  'src/lib/content-map.js',
  'src/lib/config.js',
  'public/assets/site.css',
];

const build = new Date().toISOString();
let newest = 0;
for (const file of CONTENT_FILES) {
  try {
    const stat = statSync(file);
    if (stat.mtimeMs > newest) newest = stat.mtimeMs;
  } catch {
    // ملف غير موجود في هذه النسخة: لا يشارك في الحساب
  }
}
const content = new Date(newest || Date.now()).toISOString();

// عناوين الخطوط داخل CSS: كانت بلا ?v= بينما preload في HTML يحمله، فصار
// للملف الواحد عنوانان ومفتاحان في الكاش، فيُنزَّل مرتين (٤٢ كيلوبايت في كل
// فتحة صفحة). التوحيد هنا يجعل الاثنين عنواناً واحداً، ويبقى الكاش يعمل بعد
// كل بصمة. الكتابة idempotent: ?v= قديم يُستبدل لا يُكرَّر.
const stamp = build.replace(/[^0-9]/g, '').slice(0, 14);
for (const file of ['public/assets/site.css', 'public/assets/pages.css', 'public/assets/menu.css', 'public/assets/public.css']) {
  let css;
  try { css = readFileSync(file, 'utf8'); } catch { continue; }
  const next = css.replace(/(url\("\/assets\/fonts\/[^"?]+\.woff2)(\?v=[0-9]+)?(")/g, `$1?v=${stamp}$3`);
  if (next !== css) writeFileSync(file, next);
}

writeFileSync('src/lib/build.js', `// وقت البناء: يكتبه scripts/stamp-build.mjs قبل كل نشر، ويُقرأ في sitemap
// كـ lastmod. لا يُحسب وقت الطلب: تاريخ يتغيّر مع كل زيارة ليس خبراً عن المحتوى.
export const BUILD_TIME = '${build}';

// أحدث تعديل في ملفات المحتوى العام. هذا ما يعلنه sitemap، فيتغيّر حين يتغيّر
// المحتوى ويبقى ثابتاً حين لا يتغيّر.
export const CONTENT_UPDATED = '${content}';

// نسخة الأصول: تُشتق من وقت البناء وتُكتب هنا (لا في ملف ثابت)، فتحمل كل روابط
// CSS/JS ?v=<الطابع> وتتغيّر مع كل نشر. بدونها يبقى ?v= ثابتاً فتتجمّد الأصول
// سنة كاملة في متصفح الزائر مهما نُشر من تعديل.
export const ASSET_VERSION = BUILD_TIME.replace(/[^0-9]/g, '').slice(0, 14);
`);
console.log(`stamped build=${build} content=${content}`);

// رمز البطاقة في الرئيسية أصل ثابت، فيُعاد توليده مع كل نشر كي لا يشيخ:
// لو تغيّر رسم الرمز في src/lib/qr.js ولم يُعد التوليد، بقيت الصورة القديمة.
// الوجهة ثابتة إلى قائمة العرض في الإنتاج، والأصل الثابت لا يفرّع بحسب البيئة.
const { qrPng } = await import('../src/lib/qr.js');
const demoPng = await qrPng(process.env.DEMO_TARGET || 'https://ramz.page/r/demomenu', { scale: 8 });
writeFileSync(new URL('../public/qr-demo.png', import.meta.url), Buffer.from(demoPng));
console.log(`demo png=${demoPng.length}b`);
