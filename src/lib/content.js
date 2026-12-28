// دمج المحتوى المحرَّر مع النص الافتراضي.
//
// الترتيب: نص المدير بلغة الصفحة، فإن كان فارغاً فنصه باللغة الأخرى (قاعدة
// i18n)، فإن لم يكتب شيئاً فالنص الافتراضي للغة الصفحة. النتيجة أن أي صفحة
// تُعرض كاملة قبل أن يلمس المدير شيئاً، وبعده، ولا تظهر مفاتيح خام للزائر.

import { pick } from './i18n.js';
import { CONTENT_KEYS, defaultFor } from './content-keys.js';

/**
 * خريطة مفتاح ← نص بلغة العرض، من صفوف جدول content.
 * دالة نقية: تُختبر بلا قاعدة بيانات.
 */
export function textsFrom(rows, lang) {
  const written = new Map();
  for (const row of rows || []) {
    if (row && row.key) written.set(row.key, row);
  }
  const out = {};
  for (const entry of CONTENT_KEYS) {
    const row = written.get(entry.key);
    const own = row ? pick(lang, row.value_ar, row.value_en) : '';
    out[entry.key] = own || defaultFor(entry.key, lang);
  }
  // المفاتيح المحفوظة في القاعدة ولم تعد في القائمة تبقى متاحة، لا تُهمل بصمت.
  for (const [key, row] of written) {
    if (!(key in out)) {
      const text = pick(lang, row.value_ar, row.value_en);
      if (text) out[key] = text;
    }
  }
  return out;
}

/** نص واحد: يُستخدم داخل العروض كـ t('hosted.footer.note'). */
export function textGetter(rows, lang) {
  const texts = textsFrom(rows, lang);
  return (key) => texts[key] || defaultFor(key, lang) || '';
}

export async function loadTexts(db, env, lang) {
  let rows = [];
  try {
    // النسخة المخبّأة: قراءة النصوص لم تعد رحلة D1 ثانية في كل فتحة صفحة.
    rows = await db.listContentCached(env);
  } catch {
    rows = []; // القاعدة لم تُهاجَر بعد: الافتراضيات تكفي لتبقى الصفحة كاملة
  }
  return textsFrom(rows, lang);
}
