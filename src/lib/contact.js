// مسار التواصل: الطريق الوحيد لطلب حساب أو ترقية ما دام الدفع مطفأ.
//
// الرابط ليس ثابتاً في الكود: المشغّل يغيّره من /admin/settings، ويقبل أي وجهة
// آمنة (رقم آخر، بريد، نموذج، صفحة). لا تُكتب قيمة الرابط في أي صفحة بيدها،
// ولا في البيانات المنظمة ولا في llms.txt: يظهر لمن يفتح الصفحة فقط.
//
// القاعدة: قيمة غير آمنة أو فارغة لا تُرسم كرابط. الفارغة تعني «لا مسار
// تواصل» فيعود النص إلى صيغته القديمة، ولا يظهر رابط ميت.

import { getSettingCached } from './db.js';

export const DEFAULT_CONTACT_URL = 'https://wa.me/967773180974';

// لغة الصفحة تحدد التسمية، فلا تظهر كلمة عربية فوق صفحة إنجليزية.
export const DEFAULT_CONTACT_LABELS = {
  ar: 'تواصل على واتساب',
  en: 'Contact us on WhatsApp',
};

const SAFE_SCHEME = /^(https?:\/\/|mailto:)/i;

/**
 * يقبل http و https و mailto فقط، ويرفض ما قد ينفّذ شيئاً في href.
 * @param {unknown} raw
 * @returns {string} رابط آمن أو نص فارغ
 */
export function safeContactUrl(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  if (!SAFE_SCHEME.test(value)) return '';
  try {
    const url = new URL(value);
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.hostname) return '';
    if (url.protocol === 'mailto:' && !url.pathname) return '';
    return url.href;
  } catch {
    return '';
  }
}

/**
 * المسار الفعّال لهذه الصفحة.
 * @returns {Promise<{url:string,label:string}|null>} null يعني: لا رابط، اعرض النص القديم
 */
export async function contactPath(ctx) {
  const lang = ctx?.lang === 'en' ? 'en' : 'ar';
  const stored = await getSettingCached(ctx.env, 'contact_url');
  // لا صف بعد = القيمة الافتراضية. صف فارغ = المشغّل مسحه عمداً، فلا رابط.
  const url = stored === null ? DEFAULT_CONTACT_URL : safeContactUrl(stored);
  if (!url) return null;
  const labelStored = String((await getSettingCached(ctx.env, `contact_label_${lang}`)) || '').trim();
  return { url, label: labelStored || DEFAULT_CONTACT_LABELS[lang] };
}
