// طبقة مكافحة إساءة الاستخدام: تصنيفات البلاغات، مطابقة قائمة الحجب،
// وقرار صفحة التحذير قبل التحويل. لا استعلامات هنا؛ الاستعلامات في db.js.

export const REPORT_CATEGORIES = [
  ['phishing', 'تصيّد أو سرقة بيانات دخول'],
  ['malware', 'برمجيات خبيثة أو تنزيل ضار'],
  ['impersonation', 'انتحال جهة أو علامة تجارية'],
  ['fraud', 'احتيال أو صفحة دفع مزيفة'],
  ['illegal', 'محتوى أو سلع غير قانونية'],
  ['minors', 'محتوى جنسي يمس القُصّر'],
  ['misleading', 'وجهة مضللة أو مخفية'],
  ['other', 'أمر آخر'],
];

export const REPORT_CATEGORY_KEYS = REPORT_CATEGORIES.map(([key]) => key);

const CATEGORY_EN = {
  phishing: 'Phishing or credential theft',
  malware: 'Malware or a harmful download',
  impersonation: 'Impersonating a brand or organisation',
  fraud: 'Fraud or a fake payment page',
  illegal: 'Illegal content or goods',
  minors: 'Sexual content involving minors',
  misleading: 'Misleading or hidden destination',
  other: 'Something else',
};

export function categoryLabel(key, locale = 'ar') {
  if (locale === 'en') return CATEGORY_EN[key] || CATEGORY_EN.other;
  const found = REPORT_CATEGORIES.find(([value]) => value === key);
  return found ? found[1] : 'أمر آخر';
}

export const BLOCK_KINDS = [
  ['host', 'مضيف (وكل نطاقاته الفرعية)'],
  ['prefix', 'بداية عنوان URL'],
  ['contains', 'نص داخل العنوان'],
];

export const BLOCK_KIND_KEYS = BLOCK_KINDS.map(([key]) => key);

const BLOCK_KIND_EN = {
  host: 'Host (and all its subdomains)',
  prefix: 'URL prefix',
  contains: 'Text inside the address',
};

export function blockKindLabel(key, locale = 'ar') {
  if (locale === 'en') return BLOCK_KIND_EN[key] || key;
  const found = BLOCK_KINDS.find(([value]) => value === key);
  return found ? found[1] : key;
}

export const REPORT_STATUS = {
  open: 'قيد المراجعة',
  actioned: 'تم الإجراء',
  dismissed: 'مرفوض',
};

const REPORT_STATUS_EN = { open: 'Under review', actioned: 'Actioned', dismissed: 'Rejected' };

export function reportStatusLabel(key, locale = 'ar') {
  if (locale === 'en') return REPORT_STATUS_EN[key] || key;
  return REPORT_STATUS[key] || key;
}

// عمر الرمز الذي تنتهي عنده صفحة التحذير: سبعة أيام.
export const INTERSTITIAL_MIN_AGE_DAYS = 7;

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newRef() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let out = 'RMZ-';
  for (const byte of bytes) out += REF_ALPHABET[byte % REF_ALPHABET.length];
  return out;
}

// مرجع قرار إداري ظاهر: يُكتب في التدقيق ويُذكر في ردّ المشترك.
export function newActionRef() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let out = 'ACT-';
  for (const byte of bytes) out += REF_ALPHABET[byte % REF_ALPHABET.length];
  return out;
}

export function hostOf(value) {
  try {
    return new URL(String(value || '')).hostname.toLowerCase();
  } catch {
    return '';
  }
}

// يقبل ما يكتبه المبلّغ: معرّف رمز، أو رابطاً قصيراً كاملاً، أو رابطاً منشوراً.
// يعيد المعرّف المحتمل فقط إن كان بالصيغة التي نستخدمها، وإلا يعيد نصاً فارغاً.
export function slugCandidate(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  const inPath = /\/(?:r|p)\/([a-z0-9]{4,32})(?:$|[/?#])/i.exec(value);
  if (inPath) return inPath[1].toLowerCase();
  const tail = value.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || '';
  const candidate = tail.trim().toLowerCase();
  return /^[a-z0-9]{4,32}$/.test(candidate) ? candidate : '';
}

// قاعدة الحجب: مضيف، أو بداية عنوان، أو نص داخل العنوان. تُطبَّع مرة واحدة عند الإضافة.
export function normalizePattern(kind, raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (!value || value.length > 200) return null;
  if (kind === 'host') {
    const host = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split('/')[0].split(':')[0];
    if (!/^[a-z0-9.-]{4,253}$/.test(host)) return null;
    if (!host.includes('.') || host.startsWith('.') || host.endsWith('.')) return null;
    return host;
  }
  if (kind === 'prefix') {
    if (!/^https?:\/\/\S{4,200}$/.test(value)) return null;
    return value;
  }
  if (kind === 'contains') {
    if (value.length < 4) return null;
    return value;
  }
  return null;
}

export function matchEntry(entry, url) {
  const value = String(url || '').toLowerCase();
  if (!value || !entry) return false;
  if (entry.kind === 'host') {
    const host = hostOf(value);
    if (!host) return false;
    return host === entry.pattern || host.endsWith(`.${entry.pattern}`);
  }
  if (entry.kind === 'prefix') return value.startsWith(entry.pattern);
  if (entry.kind === 'contains') return value.includes(entry.pattern);
  return false;
}

export function findBlock(entries, url) {
  for (const entry of entries || []) {
    if (matchEntry(entry, url)) return entry;
  }
  return null;
}

// كل عنوان خارجي داخل محتوى صفحة مستضافة: صور القائمة، موقع البطاقة، روابط الصفحة.
// يُستخدم لفحص المحتوى عند الإنشاء وعند التحويل، لأن الوجهة وحدها لا تغطي هذه الأنواع.
export function collectUrls(value, out = []) {
  if (typeof value === 'string') {
    if (/^https?:\/\//i.test(value.trim())) out.push(value.trim());
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectUrls(item, out);
    return out;
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectUrls(item, out);
  }
  return out;
}

export function codeAgeDays(createdAt, now = Date.now()) {
  const stamp = Date.parse(String(createdAt || ''));
  if (Number.isNaN(stamp)) return 0;
  return (now - stamp) / 86400000;
}

// صفحة التحذير تظهر إذا كان الرمز حديثاً، أو إذا كان مضيف وجهته غير مألوف لهذا الحساب.
// المألوف = للحساب رمز آخر (غير هذا) يشير إلى المضيف نفسه. غير ذلك تحذير.
export function needsInterstitial({ code, ownerDestinations = [], minAgeDays = INTERSTITIAL_MIN_AGE_DAYS, now = Date.now() }) {
  if (!code) return false;
  if (codeAgeDays(code.created_at, now) < minAgeDays) return true;
  const host = hostOf(code.destination);
  if (!host) return false;
  return !ownerDestinations.some((row) => hostOf(row.destination) === host);
}
