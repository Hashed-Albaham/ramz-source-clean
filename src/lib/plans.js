// الخطط كما تُقرأ من قاعدة البيانات، لا كما هي مكتوبة في الكود.
//
// قبل هذا الملف كانت الأسعار والحدود والمزايا ثابتة في config.js، فكانت شاشة
// الخطط في الإدارة تحفظ في جدول لا يقرأه المنتج: تعديل يبدو ناجحاً ولا يغيّر
// شيئاً. هنا يصبح الجدول هو المصدر، ويبقى ما في config.js بذرةً أولية فقط.
//
// القراءة مرة واحدة لكل عزل (isolate) مع صلاحية قصيرة، لأن كل صفحة تقرأ الخطط
// قراءة متزامنة ولا تستطيع الانتظار على قاعدة البيانات في منتصف الرسم.

const TTL_MS = 30000;

let cache = { at: 0, map: null, order: null };
let fallback = { map: {}, order: [] };

/** البذرة الاحتياطية من config.js: تُستعمل حين يكون الجدول فارغاً أو القراءة فشلت. */
export function setPlanFallback(map, order) {
  fallback = { map: map || {}, order: order || [] };
}

function safeJson(text, empty) {
  try {
    const value = JSON.parse(text || '');
    return value === null || value === undefined ? empty : value;
  } catch {
    return empty;
  }
}

function normalise(row) {
  const limits = safeJson(row.limits_json, {});
  const num = (value, fallbackValue) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallbackValue;
  };
  return {
    key: String(row.key),
    name: String(row.name_ar || row.key),
    nameEn: String(row.name_en || row.name_ar || row.key),
    priceUsd: num(row.price_monthly, 0),
    priceAnnual: num(row.price_annual, 0),
    currency: String(row.currency || 'USD'),
    // -1 يعني بلا حد. الغياب يعني الحد الافتراضي للخطة المجانية.
    codeLimit: num(limits.codes, 3),
    itemLimit: num(limits.items, 10),
    photoLimit: num(limits.photos, 0),
    // سقف المسحات الشهري من عمود الصف، و-1 تعني بلا سقف.
    scanLimit: num(row.scans, 5000),
    // الحصص الثلاث الأخرى من أعمدة الصف: تُحرَّر من محرر الخطط وتُقرأ في quote.js.
    analyticsDays: num(row.analytics_days, 30),
    seats: num(row.seats, 1),
    domains: num(row.domains, 0),
    limits,
    features: safeJson(row.features_json, []),
    featuresEn: safeJson(row.features_en_json, []),
    blurb: String(row.blurb_ar || ''),
    blurbEn: String(row.blurb_en || ''),
    // شروط الخطة نصّان يكتبهما المدير: تظهر في الأسعار والحساب ورسالة واتساب.
    termsAr: String(row.terms_ar || ''),
    termsEn: String(row.terms_en || ''),
    isActive: row.is_active === 1 || row.is_active === true,
    featured: row.featured === 1 || row.featured === true,
    isCustom: row.is_custom === 1 || row.is_custom === true,
    sortOrder: num(row.sort_order, 0),
  };
}

/**
 * تحميل الخطط من الجدول إلى الذاكرة. تُستدعى مرة في كل طلب؛ القراءة الفعلية
 * تحدث كل ٣٠ ثانية أو بعد أي حفظ.
 */
export async function loadPlans(env, listPlans) {
  const now = Date.now();
  if (cache.map && now - cache.at < TTL_MS) return cache;
  let rows = [];
  try {
    rows = await listPlans(env);
  } catch {
    rows = [];
  }
  if (!rows.length) {
    cache = { at: now, map: { ...fallback.map }, order: [...fallback.order] };
    return cache;
  }
  const map = {};
  for (const row of rows) {
    const plan = normalise(row);
    map[plan.key] = plan;
  }
  const order = Object.values(map)
    .sort((a, b) => (a.sortOrder - b.sortOrder) || a.key.localeCompare(b.key))
    .map((plan) => plan.key);
  cache = { at: now, map, order };
  return cache;
}

/** إبطال الذاكرة بعد أي تعديل إداري، فلا تُقرأ خطة قديمة بعد الحفظ. */
export function invalidatePlans() {
  cache = { at: 0, map: null, order: null };
}

export function allPlans() {
  return cache.map || fallback.map;
}

export function currentPlan(key) {
  const map = allPlans();
  return map[key] || map.free || fallback.map.free || null;
}

/** ترتيب العرض: كل الخطط النشطة، والأقدم أولاً. */
export function currentOrder({ activeOnly = true } = {}) {
  const map = allPlans();
  const order = (cache.order && cache.order.length ? cache.order : fallback.order)
    .filter((key) => map[key]);
  return activeOnly ? order.filter((key) => map[key].isActive !== false) : order;
}

export function planCodes(key) {
  const plan = currentPlan(key);
  return plan ? plan.codeLimit : 3;
}

export function planScans(key) {
  const plan = currentPlan(key);
  return plan ? plan.scanLimit : 5000;
}

export function planName(key, lang = 'ar') {
  const plan = currentPlan(key);
  if (!plan) return key;
  return lang === 'en' ? plan.nameEn : plan.name;
}

export function planFeatures(key, lang = 'ar') {
  const plan = currentPlan(key);
  if (!plan) return [];
  const list = lang === 'en' ? plan.featuresEn : plan.features;
  return Array.isArray(list) ? list : [];
}

export function planPrice(key, period = 'monthly') {
  const plan = currentPlan(key);
  if (!plan) return 0;
  return period === 'annual' ? plan.priceAnnual : plan.priceUsd;
}
