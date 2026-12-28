// محرك تسعير التركيبات: يحوّل حدوداً اختارها الزبون إلى سعر، على الخادم وحده.
//
// القاعدة (من تصميم المنشئ، القسم 1):
//   quote(S) = MAX( الأرضية , MIN على كل خطة منشورة p من ( سعر_p + مجموع تجاوز_p(S) ) )
// ومعدلات التجاوز مشتقة لا مختارة: معدل البند بين خطة وأعلى منها =
// (فرق السعر) ÷ (فرق الحد)، فخطة + تجاوزها الكامل = الخطة الأعلى بالضبط.
// هذا يمنع الثغرة التي تجعل الزبون يبني الخطة الأعلى بثمن أقل.

export const ITEMS = ['codes', 'items', 'storageMb', 'scans', 'analyticsDays', 'seats', 'domains'];

// سقوف المنشئ: فوقها «اتفق معنا» لا سعر.
export const COMBO_CAPS = {
  codes: 2000, items: 5000, storageMb: 51200, scans: 10000000, analyticsDays: 1095, seats: 25, domains: 10,
};

// تكلفتنا في أسوأ حالة لكل وحدة (من جدول التصميم). تُستخدم للأرضية وحدها.
export const UNIT_COST = {
  codes: 0.00001, items: 0.0000002, storageMb: 0.000015, scans: 0.0000014, analyticsDays: 0.0005, seats: 0.0001, domains: 0.1,
};

// حدود الأبعاد التي لا تحملها صفوف الخطط بعد (من جدول التصميم، القسم 2).
// تُستخدم حين لا يحددها صف الخطة في القاعدة.
export const DEFAULT_LIMITS = {
  free: { codes: 3, items: 10, storageMb: 0, scans: 5000, analyticsDays: 30, seats: 1, domains: 0 },
  starter: { codes: 25, items: 100, storageMb: 100, scans: 100000, analyticsDays: 90, seats: 1, domains: 0 },
  pro: { codes: 100, items: -1, storageMb: 1000, scans: 500000, analyticsDays: 365, seats: 2, domains: 1 },
  business: { codes: 500, items: -1, storageMb: 5000, scans: 2000000, analyticsDays: 1095, seats: 5, domains: 3 },
};

export const FLOOR_PRICE = 3;
export const FIXED_FEE = 0.5;
export const MARGIN_KEEP = 0.35; // 60% هامشاً بعد عمولة 5%

const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const roundUp = (value, step) => Math.ceil((value - 1e-9) / step) * step;

/** حدود الخطة كأرقام؛ -1 يعني بلا حد (يُعامل كسقف المنشئ). */
export function planLimits(plan) {
  // الحدود قد تصل كائناً (من البذرة) أو نص JSON (من صف القاعدة).
  let raw = plan && plan.limits;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw || '{}'); } catch { raw = {}; }
  }
  raw = raw || {};
  const defaults = DEFAULT_LIMITS[plan && plan.key] || {};
  const pick = (key, fallback) => {
    const v = raw[key];
    if (v === undefined || v === null) {
      const d = defaults[key];
      if (d !== undefined) return d === -1 ? COMBO_CAPS[key] : d;
      return fallback;
    }
    return Number(v) === -1 ? COMBO_CAPS[key] : num(v, fallback);
  };
  return {
    codes: pick('codes', 0),
    items: pick('items', 0),
    storageMb: pick('storageMb', num(raw.photos, 0)), // الصور تُقاس اليوم بالعدد: 1 ميجا للصورة
    scans: pick('scans', 0),
    analyticsDays: pick('analyticsDays', 0),
    domains: pick('domains', 0),
  };
}

export function normalizeCombo(combo = {}) {
  const out = {};
  for (const key of ITEMS) out[key] = Math.max(0, Math.min(COMBO_CAPS[key], Math.round(num(combo[key], 0))));
  return out;
}

/** داخل حدود المجانية تماماً؟ حينها السعر صفر ولا تُطبَّق الأرضية. */
export function withinFree(combo, freePlan) {
  if (!freePlan) return false;
  const limits = planLimits(freePlan);
  return ITEMS.every((key) => num(combo[key], 0) <= limits[key]);
}

/** معدل تجاوز كل بند في خطة، مشتقاً من الفرق إلى الخطة الأعلى.
 *  وفوق أعلى خطة يُعاد آخر معدل مشتق (لا معدل جديد): هذا ما يجعل
 *  «أعمال + تجاوزها» يساوي امتداد السلّم نفسه. */
function ratesFor(plan, next, previous = null) {
  const limits = planLimits(plan);
  const rates = {};
  const nextLimits = next ? planLimits(next) : null;
  for (const key of ITEMS) {
    if (!next) {
      // فوق أعلى خطة: نفس معدل القفزة الأخيرة في السلّم.
      if (previous) {
        const prevLimits = planLimits(previous);
        const gapTop = limits[key] - prevLimits[key];
        const priceGapTop = num(plan.price_monthly, 0) - num(previous.price_monthly, 0);
        rates[key] = gapTop > 0 ? Math.max(priceGapTop, 0) / gapTop : UNIT_COST[key] * 5;
      } else {
        rates[key] = UNIT_COST[key] * 5;
      }
      continue;
    }
    const gap = nextLimits[key] - limits[key];
    const priceGap = num(next.price_monthly, 0) - num(plan.price_monthly, 0);
    if (gap <= 0) {
      // بلا حد أعلى (مثل الأصناف في الاحترافية): حدّ صلب، لا تجاوز.
      rates[key] = null;
      continue;
    }
    rates[key] = Math.max(priceGap, 0) / gap;
  }
  return { limits, rates };
}

/**
 * السعر لتركيبة، بالدولار، لخطة واحدة أو أرخص مرشّح.
 * @returns {{price:number, planKey:string|null, candidates:Array, floor:number, free:boolean}}
 */
export function quoteCombo({ plans = [], combo = {}, period = 'monthly', config = null } = {}) {
  const published = plans
    .filter((p) => p && p.key !== 'free' && num(p.price_monthly, 0) > 0)
    .sort((a, b) => num(a.price_monthly, 0) - num(b.price_monthly, 0));
  const freePlan = plans.find((p) => p && p.key === 'free');
  const S = normalizeCombo(combo);

  if (withinFree(S, freePlan)) {
    return { price: 0, planKey: 'free', candidates: [], floor: 0, free: true };
  }

  const candidates = published.map((plan, index) => {
    const derived = ratesFor(plan, published[index + 1] || null, published[index - 1] || null);
    // ما يضبطه الأدمن يعلو على المشتق: كل معدل وحدّ مدخل في الإدارة.
    const override = (config && config[plan.key]) || null;
    const limits = override ? { ...derived.limits, ...Object.fromEntries(Object.entries(override).filter(([, v]) => v && v.limit != null).map(([k, v]) => [k, Number(v.limit)])) } : derived.limits;
    const rates = { ...derived.rates };
    if (override) {
      for (const [key, v] of Object.entries(override)) {
        if (v && v.rate != null && v.rate !== '') rates[key] = Number(v.rate);
      }
    }
    const monthly = num(plan.price_monthly, 0);
    let over = 0;
    let hard = false;
    for (const key of ITEMS) {
      const extra = Math.max(0, num(S[key], 0) - limits[key]);
      if (!extra) continue;
      if (rates[key] === null) { hard = true; break; }
      over += rates[key] * extra;
    }
    const price = monthly + over;
    return { planKey: plan.key, price, hard, base: monthly };
  });

  // تركيبة تكسر حدّاً صلباً في خطة لا تُسعَّر بها، وتُسعَّر بالخطة الأعلى.
  const usable = candidates.filter((c) => !c.hard);
  const best = (usable.length ? usable : candidates).reduce((min, c) => (c.price < min.price ? c : min));

  const worstCost = ITEMS.reduce((sum, key) => sum + UNIT_COST[key] * num(S[key], 0), 0);
  const floor = Math.max(FLOOR_PRICE, (worstCost + FIXED_FEE) / MARGIN_KEEP);
  const priced = Math.max(floor, best.price);
  // السنوي = الشهري × 12 × 0.75 (خصم 25% المعلن في صفحة الأسعار: 3→27، 7→63، 19→171)،
  // مقرَّباً للأعلى إلى دولار. الفحص يثبت مطابقته للأسعار المعروضة.
  const value = roundUp(priced, 0.5);
  return {
    price: period === 'annual' ? roundUp(value * 12 * 0.75, 1) : value,
    planKey: best.planKey,
    candidates: candidates.map((c) => ({ planKey: c.planKey, price: roundUp(c.price, 0.01) })),
    floor: roundUp(floor, 0.01),
    free: false,
  };
}

/** خصم واحد فقط: الأعلى لا مجموعهما. */
export function applyBestDiscount(price, discounts = []) {
  const best = discounts.reduce((max, d) => (num(d, 0) > max ? num(d, 0) : max), 0);
  const capped = Math.min(best, price * 0.3);
  return { price: Math.max(0, Math.round((price - capped) * 100) / 100), discount: Math.round(capped * 100) / 100 };
}

/**
 * حدود السقوف: تُرفض التركيبة برسالة واضحة، لا تُسعَّر بصمت.
 * @returns {{ok:boolean, errors:Array<{item:string, limit:number, got:number}>}}
 */
export function validateCombo(combo = {}) {
  const errors = [];
  for (const key of ITEMS) {
    const value = Math.round(num(combo[key], 0));
    if (value < 0) errors.push({ item: key, limit: 0, got: value, kind: 'negative' });
    else if (value > COMBO_CAPS[key]) errors.push({ item: key, limit: COMBO_CAPS[key], got: value, kind: 'cap' });
  }
  return { ok: errors.length === 0, errors };
}
