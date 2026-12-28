// أرقام التواصل: جدول مفاتيح محلي، بلا أي طلب شبكة وبلا خدمة تحقق خارجية.
// الدولة تُحفظ كـISO والرقم الوطني منفصلين، والرقم الدولي يُشتق عند الحاجة.

import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import COUNTRIES_JSON from './countries.js';

// 245 منطقة من قاعدة libphonenumber نفسها (المولّدة في src/lib/countries.json)،
// بلا أي طلب شبكة: الجدول يُبنى في الأصول.
export const COUNTRIES = COUNTRIES_JSON;

export const DEFAULT_ISO = 'US';

const byDial = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);

export function dialOf(iso) {
  const found = COUNTRIES.find((c) => c.iso === iso);
  return found ? found.dial : '';
}

export function countryOf(iso) {
  return COUNTRIES.find((c) => c.iso === iso) || COUNTRIES.find((c) => c.iso === DEFAULT_ISO);
}

// أرقام لاتينية فقط، والصفر البادئ يُزال لأن الصيغة الدولية لا تحمله.
export function nationalDigits(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  return digits.replace(/^0+/, '');
}

// الرقم الدولي: مفتاح الدولة + الوطني بلا صفر بادئ. لا يُكرَّر المفتاح لو
// كتبه التاجر داخل الخانة الوطنية.
export function intlDigits(iso, rawNational) {
  const dial = dialOf(iso);
  let national = nationalDigits(rawNational);
  if (!dial || !national) return '';
  if (national.startsWith(dial) && national.length > dial.length + 3) national = national.slice(dial.length).replace(/^0+/, '');
  const full = dial + national;
  // الحد الأدنى 10 أرقام للرقم الدولي كاملاً: رقم وطني من 5 أرقام لا يصبح رقماً.
  if (national.length < 7 || full.length < 10 || full.length > 15) return '';
  return full;
}

// لصق رقم دولي: أطول تطابق مع جدول المفاتيح، لا أول ثلاثة أرقام.
// يعيد { iso, national } أو null حين لا يبدأ الرقم بمفتاح معروف.
export function parseInternational(raw) {
  const text = String(raw || '');
  let digits = text.replace(/[^0-9]/g, '');
  const prefixed = /^\s*(\+|00)/.test(text);
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!digits) return null;
  // بلا + أو 00 يبقى الرقم محلياً إلا إن كان طويلاً بما يكفي (11 رقماً فأكثر).
  if (!prefixed && digits.length < 11) return null;
  // المكتبة تحسم الدولة من نمط الرقم نفسه: +1 قد تكون أمريكا أو كندا أو غيرهما.
  const parsed = parsePhoneNumberFromString('+' + digits);
  if (!parsed || !parsed.country) return null;
  return { iso: parsed.country, national: parsed.nationalNumber };
}

// تحقّق حقيقي من الرقم بمفتاح الدولة: صالح/غير صالح بطول المنطقة وقاعدتها.
// لا يمنع الحفظ، ويمنع بناء رابط wa.me فقط.
export function isValidNumber(iso, national) {
  const digits = nationalDigits(national);
  if (!digits) return false;
  const parsed = parsePhoneNumberFromString(digits, iso);
  return Boolean(parsed && parsed.isValid());
}

export function formatIntl(digits) {
  const value = String(digits || '');
  if (!value) return '';
  return '+' + value;
}
