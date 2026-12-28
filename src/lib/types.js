// أنواع رموز QR الستة: التحقق، الحمولة، والملخص.
//
// كل نوع يحدد ثلاثة أشياء فقط: كيف تُقرأ بياناته، وماذا يُكتب داخل الرمز،
// وسطر ملخص. القشرة (إنشاء، نشر، تنزيل، عدّاد) مشتركة بين الجميع.

import { COUNTRIES, DEFAULT_ISO, countryOf, nationalDigits, intlDigits, isValidNumber } from './phone.js';
import { countText } from './i18n.js';

export const TYPE_ORDER = ['link', 'menu', 'card', 'links', 'wifi', 'vcard'];

export const TYPES = {
  link: {
    key: 'link',
    name: 'رابط',
    nameEn: 'Link',
    blurb: 'رابط واحد يفتح مباشرة عند المسح.',
    hosted: false,
    counts: true,
    icon: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  },
  menu: {
    key: 'menu',
    name: 'كتالوج أصناف',
    nameEn: 'Items catalogue',
    blurb: 'كتالوج أصناف بأقسام وأسعار وصور، تُستضاف عندك.',
    hosted: true,
    counts: true,
    icon: '<path d="M4 3v7a3 3 0 0 0 6 0V3"/><path d="M7 10v11"/><path d="M17 3c-1.5 2-2 4-2 6 0 2 1 3 2 3s2-1 2-3c0-2-.5-4-2-6z"/><path d="M17 12v9"/>',
  },
  card: {
    key: 'card',
    name: 'بطاقة تعريف',
    nameEn: 'Digital card',
    blurb: 'بطاقة أعمال رقمية: اتصال وبريد وروابط بضغطة.',
    hosted: true,
    counts: true,
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M6 17c0-2 1.5-3 3-3s3 1 3 3"/><path d="M15 9h3"/><path d="M15 13h3"/>',
  },
  links: {
    key: 'links',
    name: 'صفحة روابط',
    nameEn: 'Links page',
    blurb: 'صفحة روابط متعددة، للمتجر أو صانع المحتوى.',
    hosted: true,
    counts: true,
    icon: '<path d="M9 6h9a2 2 0 0 1 2 2v9"/><path d="M15 18H6a2 2 0 0 1-2-2V7"/><path d="M8 12h8"/>',
  },
  wifi: {
    key: 'wifi',
    name: 'شبكة واي فاي',
    nameEn: 'Wi-Fi',
    blurb: 'يدخل الضيف على الشبكة بمسح واحد، بلا كتابة كلمة مرور.',
    hosted: true,
    counts: false,
    icon: '<path d="M2 8.5a16 16 0 0 1 20 0"/><path d="M5 12a11 11 0 0 1 14 0"/><path d="M8.5 15.5a6 6 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  },
  vcard: {
    key: 'vcard',
    name: 'بطاقة جهة اتصال',
    nameEn: 'vCard',
    blurb: 'ملف جهة اتصال يُضاف إلى هاتف من يمسح الرمز.',
    hosted: true,
    counts: false,
    icon: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8 18c0-2.2 1.8-3.5 4-3.5s4 1.3 4 3.5"/>',
  },
};

export const CURRENCIES = [
  ['SAR', 'ريال سعودي'],
  ['YER', 'ريال يمني'],
  ['AED', 'درهم إماراتي'],
  ['USD', 'دولار'],
  ['EUR', 'يورو'],
];

export const MAX_SECTIONS = 12;
export const MAX_ITEMS = 200;
export const MAX_LINKS = 50;
export const MAX_SOCIALS = 8;
export const MEDIA_PREFIX = '/media/';

const URL_RE = /^https?:\/\/[^\s<>"']{1,2000}$/;
const PRICE_RE = /^\d{1,6}([.,]\d{1,2})?$/;
const PHONE_RE = /^[0-9+()\-\s]{4,25}$/;
const EMAIL_RE = /^[^@\s]{1,64}@[^@\s.]+(\.[^@\s.]+)+$/;

export function getType(key) {
  return TYPES[key] || null;
}

export function countsScans(key) {
  const type = TYPES[key];
  return type ? Boolean(type.counts) : true;
}

export function hasHostedPage(key) {
  const type = TYPES[key];
  return type ? Boolean(type.hosted) : false;
}

function text(value, limit) {
  return String(value ?? '').trim().slice(0, limit);
}

function url(value) {
  const candidate = String(value ?? '').trim();
  if (!candidate) return '';
  return URL_RE.test(candidate) ? candidate.slice(0, 2000) : null;
}

// صورة الصنف من رفعنا فقط. الرابط الخارجي مرفوض: المحتوى الذي لا نستطيع حذفه
// ولا مراقبته لا يُعرض على صفحة تحمل اسم المنصة، وسياسة الصور في CSP
// (img-src 'self') تقول الشيء نفسه، فلا يتعارض المتحقق مع الرأس.
function imageValue(value) {
  const candidate = String(value ?? '').trim();
  if (!candidate) return '';
  return candidate.startsWith(MEDIA_PREFIX) ? candidate : null;
}

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

function price(value) {
  const candidate = String(value ?? '').trim()
    .replace(/[٠-٩۰-۹]/g, (digit) => AR_DIGITS[digit] || digit)
    .replace(/٫/g, '.');
  if (!candidate) return '';
  // فاصل عشري واحد فقط: «1.234,56» ملتبسة فتُرفض بدل تخمينها
  if ((candidate.match(/\./g) || []).length > 1) return null;
  if (candidate.includes(',') && candidate.includes('.')) return null;
  if (!PRICE_RE.test(candidate)) return null;
  return candidate.replace(/,/g, '.');
}

function phone(value) {
  const candidate = String(value ?? '').trim();
  if (!candidate) return '';
  return PHONE_RE.test(candidate) ? candidate : null;
}

function email(value) {
  const candidate = String(value ?? '').trim();
  if (!candidate) return '';
  return EMAIL_RE.test(candidate) ? candidate.slice(0, 200) : null;
}

// يقرأ صفوفاً متكررة بترتيب ظهورها في النموذج: `section[id][name]` أو `item[sid][iid][name]`.
function orderedRows(fields, prefix) {
  const pattern = new RegExp(`^${prefix}\\[([\\w-]+)\\](?:\\[([\\w-]+)\\])?\\[(\\w+)\\]$`);
  const rows = [];
  const index = new Map();
  for (const [key, value] of Object.entries(fields)) {
    const match = pattern.exec(key);
    if (!match) continue;
    const [, outer, inner, field] = match;
    const rowKey = inner === undefined ? outer : `${outer}|${inner}`;
    if (!index.has(rowKey)) {
      const row = {};
      index.set(rowKey, row);
      rows.push({ outer, inner, row });
    }
    index.get(rowKey)[field] = value;
  }
  return rows;
}

// ---------------------------------------------------------------- التحقق

export function validate(kind, fields, options = {}) {
  const validator = VALIDATORS[kind];
  if (!validator) return { data: {}, errors: ['نوع الرمز غير معروف.'] };
  return validator(fields, options);
}

function validateLink(fields) {
  const destination = url(fields.destination);
  if (!destination) {
    return {
      data: { destination: text(fields.destination, 2000) },
      errors: ['الوجهة يجب أن تكون رابطاً كاملاً يبدأ بـ http:// أو https://.'],
    };
  }
  return { data: { destination }, errors: [] };
}

function validateMenu(fields) {
  const errors = [];
  const title = text(fields.title, 80);
  if (!title) errors.push('اسم القائمة مطلوب.');
  const subtitle = text(fields.subtitle, 120);
  const currency = CURRENCIES.some(([code]) => code === fields.currency) ? fields.currency : 'SAR';

  // رقم واتساب الطلب: دولة من الجدول المحلي + رقم وطني كما يكتبه الناس.
  // الصفر البادئ يُزال، والرقم يُركَّب على مفتاح الدولة. لا تحقق شبكي ولا خدمة خارجية.
  const phoneCountry = countryOf(String(fields.phone_country ?? DEFAULT_ISO)).iso;
  const phoneNational = nationalDigits(fields.phone_national ?? '');
  const phoneValid = phoneNational ? isValidNumber(phoneCountry, phoneNational) : false;
  const builtPhone = phoneValid ? intlDigits(phoneCountry, phoneNational) : '';
  // رقم غير صالح لا يمنع الحفظ: يُحفظ كما كتبه التاجر ويُمنع بناء رابط wa.me.
  const orderPhone = builtPhone ? `+${builtPhone}` : '';

  const byId = new Map();
  const sections = [];
  for (const { outer, row } of orderedRows(fields, 'section')) {
    const name = text(row.name, 60);
    if (!name) continue;
    const entry = { name, items: [] };
    byId.set(outer, entry);
    sections.push(entry);
  }

  let totalItems = 0;
  for (const { outer, row } of orderedRows(fields, 'item')) {
    const target = byId.get(outer);
    if (!target) continue;
    const name = text(row.name, 80);
    if (!name) continue;
    let itemPrice = price(row.price);
    if (itemPrice === null) {
      errors.push(`السعر في «${name}» غير صالح. اكتب رقماً مثل 12 أو 12.50.`);
      itemPrice = '';
    }
    const itemImage = imageValue(row.image);
    if (itemImage === null) errors.push(`رابط صورة «${name}» غير صالح.`);
    // رقم صفّ الرخصة في /credits (اختياري)، يُكتب مع الصنف وقت البذر.
    const creditNum = Number(row.credit);
    const credit = Number.isFinite(creditNum) && creditNum > 0 ? Math.trunc(creditNum) : 0;
    target.items.push({
      name,
      desc: text(row.desc, 200),
      price: itemPrice,
      image: itemImage || '',
      ...(credit ? { credit } : {}),
    });
    totalItems += 1;
  }

  if (!sections.length) errors.push('أضف قسماً واحداً على الأقل (مثل: المقبلات).');
  if (!totalItems) errors.push('أضف صنفاً واحداً على الأقل.');
  if (sections.length > MAX_SECTIONS) errors.push(`الحد الأقصى ${MAX_SECTIONS} قسماً.`);
  if (totalItems > MAX_ITEMS) errors.push(`الحد الأقصى ${MAX_ITEMS} صنفاً.`);

  // صورة الغلاف تمرّ من مسار الرفع نفسه الذي ترفع منه صورة البطاقة (حقل `photo`)،
  // فتُخزَّن في R2 بحدّ ٢ ميجابايت ونفس فحص البايتات. الحصة تحسبها أصلاً:
  // `countMenuImages` يعدّ `photo` صورةً من حصة الخطة.
  const coverValue = imageValue(fields.photo);
  if (coverValue === null) errors.push('صورة الغلاف غير صالحة.');

  return {
    data: {
      title, subtitle, currency, phone: orderPhone, phoneCountry, phoneNational, phoneInvalid: Boolean(phoneNational) && !phoneValid,
      photo: coverValue || '',
      cart: fields.cart === undefined ? true : String(fields.cart) === 'on' || String(fields.cart) === '1',
      askCustomer: fields.askCustomer === undefined ? true : String(fields.askCustomer) === 'on' || String(fields.askCustomer) === '1',
      sections: sections.slice(0, MAX_SECTIONS),
    },
    errors,
  };
}

function validateCard(fields) {
  const errors = [];
  const fullName = text(fields.full_name, 80);
  if (!fullName) errors.push('الاسم مطلوب.');
  let phoneValue = phone(fields.phone);
  if (phoneValue === null) { errors.push('رقم الهاتف غير صالح.'); phoneValue = ''; }
  let emailValue = email(fields.email);
  if (emailValue === null) { errors.push('البريد الإلكتروني غير صالح.'); emailValue = ''; }
  let website = url(fields.website);
  if (website === null) { errors.push('رابط الموقع غير صالح.'); website = ''; }

  const socials = [];
  for (const { row } of orderedRows(fields, 'social')) {
    const label = text(row.label, 30);
    const link = url(row.url);
    if (!label && !String(row.url ?? '').trim()) continue;
    if (!link) { errors.push(`رابط التواصل «${label || 'بلا اسم'}» غير صالح.`); continue; }
    socials.push({ label: label || 'رابط', url: link });
  }
  if (socials.length > MAX_SOCIALS) errors.push(`الحد الأقصى ${MAX_SOCIALS} روابط تواصل.`);

  // صورة البطاقة تمرّ من مسار الرفع نفسه: مسار داخلي فقط، وتُحسب من حصة الصور.
  const photoValue = imageValue(fields.photo);
  if (photoValue === null) errors.push('صورة البطاقة غير صالحة.');
  return {
    data: {
      full_name: fullName,
      photo: photoValue || '',
      title: text(fields.title, 80),
      company: text(fields.company, 80),
      phone: phoneValue || '',
      email: emailValue || '',
      website: website || '',
      socials: socials.slice(0, MAX_SOCIALS),
    },
    errors,
  };
}

function validateLinks(fields) {
  const errors = [];
  const title = text(fields.title, 60);
  if (!title) errors.push('اسم الصفحة مطلوب.');
  const links = [];
  for (const { row } of orderedRows(fields, 'link')) {
    const label = text(row.title, 60);
    const link = url(row.url);
    if (!label && !String(row.url ?? '').trim()) continue;
    if (!link) { errors.push(`رابط «${label || 'بلا عنوان'}» غير صالح.`); continue; }
    links.push({ title: label || link, url: link });
  }
  if (!links.length) errors.push('أضف رابطاً واحداً على الأقل.');
  if (links.length > MAX_LINKS) errors.push(`الحد الأقصى ${MAX_LINKS} رابطاً.`);
  return {
    data: { title, subtitle: text(fields.subtitle, 120), links: links.slice(0, MAX_LINKS) },
    errors,
  };
}

function validateWifi(fields) {
  const errors = [];
  const ssid = text(fields.ssid, 64);
  if (!ssid) errors.push('اسم الشبكة (SSID) مطلوب.');
  let encryption = text(fields.encryption, 8) || 'WPA';
  if (!['WPA', 'WEP', 'nopass'].includes(encryption)) encryption = 'WPA';
  let password = String(fields.password ?? '').slice(0, 64);
  if (encryption !== 'nopass' && !password) {
    errors.push('كلمة مرور الشبكة مطلوبة، أو اختر «بلا كلمة مرور».');
  }
  if (encryption === 'nopass') password = '';
  return {
    data: { ssid, password, encryption, hidden: Boolean(fields.hidden) },
    errors,
  };
}

function validateVcard(fields) {
  const errors = [];
  const fullName = text(fields.full_name, 80);
  if (!fullName) errors.push('الاسم مطلوب.');
  let phoneValue = phone(fields.phone);
  if (phoneValue === null) { errors.push('رقم الهاتف غير صالح.'); phoneValue = ''; }
  let emailValue = email(fields.email);
  if (emailValue === null) { errors.push('البريد الإلكتروني غير صالح.'); emailValue = ''; }
  let website = url(fields.website);
  if (website === null) { errors.push('رابط الموقع غير صالح.'); website = ''; }
  return {
    data: {
      full_name: fullName,
      org: text(fields.org, 80),
      title: text(fields.title, 80),
      phone: phoneValue || '',
      email: emailValue || '',
      website: website || '',
      address: text(fields.address, 160),
      note: text(fields.note, 200),
    },
    errors,
  };
}

const VALIDATORS = {
  link: validateLink,
  menu: validateMenu,
  card: validateCard,
  links: validateLinks,
  wifi: validateWifi,
  vcard: validateVcard,
};

// ---------------------------------------------------------------- الحمولة

function wifiEscape(value) {
  return String(value ?? '').replace(/([\\;,:"])/g, '\\$1');
}

function vcardEscape(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

export function wifiPayload(data) {
  const kind = data.encryption || 'WPA';
  let out = `WIFI:T:${kind};S:${wifiEscape(data.ssid)};`;
  if (kind !== 'nopass') out += `P:${wifiEscape(data.password)};`;
  if (data.hidden) out += 'H:true;';
  return `${out};`;
}

export function vcardPayload(data) {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${vcardEscape(data.full_name)}`, `N:${vcardEscape(data.full_name)};;;;`];
  if (data.org) lines.push(`ORG:${vcardEscape(data.org)}`);
  if (data.title) lines.push(`TITLE:${vcardEscape(data.title)}`);
  if (data.phone) lines.push(`TEL;TYPE=CELL:${vcardEscape(data.phone)}`);
  if (data.email) lines.push(`EMAIL;TYPE=INTERNET:${vcardEscape(data.email)}`);
  if (data.website) lines.push(`URL:${vcardEscape(data.website)}`);
  if (data.address) lines.push(`ADR;TYPE=WORK:;;${vcardEscape(data.address)}`);
  if (data.note) lines.push(`NOTE:${vcardEscape(data.note)}`);
  lines.push('END:VCARD');
  return `${lines.join('\r\n')}\r\n`;
}

export function payload(kind, { shortUrl, data = {} }) {
  if (kind === 'wifi') return wifiPayload(data);
  if (kind === 'vcard') return vcardPayload(data);
  return shortUrl;
}

export function summary(kind, data = {}, locale = 'ar') {
  const en = locale === 'en';
  // العنوان بيانات المستخدم وقد يكون عربياً داخل واجهة إنجليزية: نعزله باتجاهه
  // ونعزل العدّادات باتجاه الواجهة، وإلا خلطت خوارزمية الاتجاهين ترتيب السطر.
  const data_ = (value) => (value ? `\u2068${value}\u2069` : '');
  const ui = (value) => `\u2066${value}\u2069`;
  switch (kind) {
    case 'link':
      return data.destination ? ui(data.destination) : '';
    case 'menu': {
      const sections = data.sections || [];
      const items = sections.reduce((total, section) => total + (section.items || []).length, 0);
      return [
        data_(data.title),
        ui(countText(sections.length, 'sections', locale)),
        ui(countText(items, 'items', locale)),
      ].filter(Boolean).join(' · ');
    }
    case 'card':
      return [data.full_name, data.title, data.company].filter(Boolean).map(data_).join(' · ');
    case 'links': {
      const links = (data.links || []).length;
      return [
        data_(data.title),
        ui(countText(links, 'links', locale)),
      ].filter(Boolean).join(' · ');
    }
    case 'wifi':
      return [data_(data.ssid), ui(data.encryption || 'WPA')].filter(Boolean).join(' · ');
    case 'vcard':
      return [data.full_name, data.org].filter(Boolean).map(data_).join(' · ');
    default:
      return '';
  }
}

export function parseContent(rawValue) {
  if (!rawValue) return {};
  try {
    const parsed = JSON.parse(rawValue);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function dumpContent(data) {
  return JSON.stringify(data || {});
}

export function currencySymbol(code) {
  return { SAR: 'ر.س', YER: 'ر.ي', AED: 'د.إ', USD: '$', EUR: '€' }[code] || code;
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// مفاتيح الصور المخزّنة في R2 والمستخدمة داخل محتوى رمز.
export function mediaKeys(content) {
  const keys = new Set();
  // صورة الغلاف (وصورة البطاقة) في `content.photo` لا في الأصناف. غيابها هنا كان
  // يجعل استبدالها يترك الملف القديم في R2 إلى الأبد: الحذف يقارن المفاتيح
  // القديمة بالجديدة، وما ليس في المجموعة لا يُحذف.
  const photo = String(content?.photo || '');
  if (photo.startsWith(MEDIA_PREFIX)) keys.add(photo.slice(MEDIA_PREFIX.length));
  for (const section of content.sections || []) {
    for (const item of section.items || []) {
      const image = item.image || '';
      if (image.startsWith(MEDIA_PREFIX)) keys.add(image.slice(MEDIA_PREFIX.length));
    }
  }
  return keys;
}
