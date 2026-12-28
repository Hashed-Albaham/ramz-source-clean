// محرك تسعير مُنشئ الخطط: دالة واحدة، على الخادم، تقرأ سلّم الخطط من الجدول.
//
// القاعدة الحاكمة: لا ينتج المحرك تركيبة مكافئة لخطة منشورة بسعر أقل منها،
// ولا تركيبة أرخص من أرخص خطة تحتويها. تُفرض في هذه الدالة وحدها: الواجهة
// تعرض ما تعيده، وعند الإرسال يُعاد الحساب ويُرفض أي سعر من العميل.
//
// المعدلات مشتقة لا مختارة: معدل البند بين خطة والتي تليها = فرق السعر ÷ فرق
// الحد، فتصير الخطة + تجاوزاتها الكاملة = سعر الخطة الأعلى بالضبط. ولهذا
// يستحيل أن يبني الزبون لنفسه الخطة الأعلى بثمن أقل.

// البنود السبعة: الحد في كل خطة، والوحدة التي تُعرض بها.
// النطاق المخصص ليس في الخطط: العمود باقٍ في الجدول لكنه خارج التسعير،
// فلا يزيد سعراً ولا يُوعَد به أحد.
// المقاعد أُزيلت من العرض والاقتباس: لا ميزة خلفها، فلا تُذكر ولا تُسعَّر.
// العمود باقٍ في الجدول مهملاً، ولا يقرأه أي مسار يمنع أو يحدّ.
export const DIMENSIONS = ['codes', 'items', 'photos', 'scans', 'analyticsDays'];

// التكلفة علينا للوحدة الواحدة، من صفحات Cloudflare وPaddle (تصميم 25 ديسمبر).
// تُستعمل في الأرضية وحدها: السعر لا ينزل تحتها.
export const UNIT_COST = {
  codes: 0.00001,
  items: 0.0000002,
  photos: 0.000015,        // للميجابايت (0.0015$ لكل 100MB)
  scans: 0.0000014,        // للمسحة (0.14$ لكل 100 ألف)
  analyticsDays: 0.0005,   // لليوم (0.015$ لكل 30 يوماً)
  seats: 0.00001,
};

export const DEFAULT_CONFIG = {
  minMonthly: 3,          // الحد الأدنى للسعر الشهري
  annualFactor: 9,        // ١٢ شهراً بثمن ٩
  quarterFactor: 2.85,    // ثلاثة أشهر
  maxDiscount: 0.3,
  roundStep: 0.5,         // التقريب للأعلى إلى نصف دولار
  annualRound: 1,         // وللسنة إلى دولار
  margin: 0.35,           // 1 - (عمولة 5% + هامش 60%)
  fixedFee: 0.5,          // عمولة الدفع الثابتة
};

const num = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// حد البند: من limits_json إن وُجد، وإلا من عمود الصف (scans، analytics_days،
// seats، domains). الجدول مصدر واحد، والقارئ لا يهمّه أين استقر العمود.
const COLUMN_OF = { analyticsDays: 'analytics_days' };
const limitOf = (plan, dimension) => {
  const inLimits = plan.limits ? plan.limits[dimension] : undefined;
  const raw = inLimits !== undefined ? inLimits : plan[COLUMN_OF[dimension] || dimension];
  if (raw === null || raw === 'unlimited' || raw === undefined) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return parsed < 0 ? null : parsed;
};

// معامل السنة من الإعدادات، لا من عمود الصف: القيمة المنشورة في الجدول قد
// تحمل معاملاً قديماً (×10)، والوعد المعلن ثلاثة أشهر مجاناً أي ×9.
export const ANNUAL_FACTOR_SETTING = 'annual_factor';

/** يقرأ معامل السنة من الإعدادات، ويرجع ٩ حين لا يوجد أو لا يصلح. */
export function annualFactorFromSettings(settings = {}) {
  const raw = settings ? settings[ANNUAL_FACTOR_SETTING] : undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CONFIG.annualFactor;
}

/** يحوّل صفوف الخطط إلى سلّم مرتّب: الأعلى سعراً آخراً. */
export function buildLadder(rows = [], { annualFactor = DEFAULT_CONFIG.annualFactor } = {}) {
  const factor = Number.isFinite(Number(annualFactor)) && Number(annualFactor) > 0
    ? Number(annualFactor) : DEFAULT_CONFIG.annualFactor;
  return rows
    .filter((row) => row && row.key)
    .map((row) => {
      const price = num(row.price, num(row.price_monthly, 0));
      return {
      key: String(row.key),
      price,
      // السنة = الشهر × معامل الإعدادات، لا عمود price_annual المخزَّن.
      priceAnnual: Math.round(price * factor * 100) / 100,
      limits: DIMENSIONS.reduce((acc, dimension) => {
        acc[dimension] = limitOf(row, dimension);
        return acc;
      }, {}),
      };
    })
    .sort((a, b) => (a.price - b.price) || String(a.key).localeCompare(String(b.key)));
}

/**
 * معدل التجاوز لكل بند في كل خطة، مشتقاً من السلّم.
 * خطة + تجاوزها الكامل = سعر الخطة التالية بالحرف، ولهذا لا ثغرة.
 * معدل null يعني حدّاً صلباً: البند لا يُتجاوز في هذه الخطة، والانتقال هو الطريق.
 */
export function deriveRates(ladder) {
  const rates = {};
  ladder.forEach((plan, index) => {
    rates[plan.key] = {};
    for (const dimension of DIMENSIONS) {
      const here = plan.limits[dimension];
      rates[plan.key][dimension] = null;
      if (here === null) continue; // بلا حد: لا تجاوز يُحسب
      // أقرب خطة أعلى بحد أعلى من حدّنا. وإن صار البند بلا حد في خطة أعلى
      // فهو حدّ صلب هنا: لا تجاوز يُشترى، والانتقال هو الطريق.
      let target = null;
      let blocked = false;
      for (let j = index + 1; j < ladder.length; j += 1) {
        const there = ladder[j].limits[dimension];
        if (there === null) { blocked = true; break; }
        if (there > here) { target = ladder[j]; break; }
      }
      if (blocked) continue;
      if (!target) {
        // أعلى خطة، أو لا خطة أعلى بحد أكبر: يُستعمل معدل الخطوة التي دخلت
        // إلى هذه الخطة، وهو ما يسمّيه التصميم «معدل فوق الأعمال».
        if (index > 0) {
          const below = ladder[index - 1];
          const belowLimit = below.limits[dimension];
          if (belowLimit !== null && here !== null && here > belowLimit) {
            rates[plan.key][dimension] = (plan.price - below.price) / (here - belowLimit);
          }
        }
        continue;
      }
      rates[plan.key][dimension] = (target.price - plan.price) / (target.limits[dimension] - here);
    }
  });
  return rates;
}

const clampSelection = (selection = {}) => {
  const out = {};
  for (const dimension of DIMENSIONS) out[dimension] = Math.max(0, num(selection[dimension], 0));
  return out;
};

/** مرشّح خطة واحدة لتركيبة: سعرها + تجاوزاتها، أو null إن لم تستطع خدمتها. */
export function candidateFor(plan, rates, selection, { period = 'monthly', config = DEFAULT_CONFIG } = {}) {
  // في السنة: سعر الخطة السنوي، وتجاوزاتها بمعاملها السنوي هي، لا بمعامل موحّد.
  // هكذا يبقى «التركيبة المكافئة = الخطة» صحيحاً في المدةين.
  const factor = period === 'annual'
    ? (plan.price > 0 ? plan.priceAnnual / plan.price : config.annualFactor)
    : 1;
  let overage = 0;
  const lines = [];
  for (const dimension of DIMENSIONS) {
    const limit = plan.limits[dimension];
    const wanted = selection[dimension];
    if (limit === null) continue; // بلا حد في هذه الخطة
    const extra = wanted - limit;
    if (extra <= 0) continue;
    const rate = rates[plan.key][dimension];
    if (rate === null) return null; // حدّ صلب: هذه الخطة لا تخدم هذه التركيبة
    const cost = rate * extra * factor;
    overage += cost;
    lines.push({ dimension, extra, rate, cost });
  }
  const base = period === 'annual' ? plan.priceAnnual : plan.price;
  return { key: plan.key, base, overage, total: base + overage, lines };
}

const roundUp = (value, step) => (step > 0 ? Math.ceil((value - 1e-9) / step) * step : value);
const money = (value) => Math.round(value * 100) / 100;

/** أسوأ تكلفة علينا لهذه التركيبة: تُستعمل في الأرضية وحدها. */
export function worstCaseCost(selection, unitCost = UNIT_COST) {
  return DIMENSIONS.reduce((sum, dimension) => sum + unitCost[dimension] * selection[dimension], 0);
}

/** الأرضية: الحد الأدنى المعلن، أو ما يحفظ الهامش بعد العمولة، أيهما أعلى. */
export function floorPrice(selection, config = DEFAULT_CONFIG) {
  const cost = worstCaseCost(selection);
  const byMargin = (cost + config.fixedFee) / config.margin;
  return Math.max(config.minMonthly, byMargin);
}

/**
 * التسعير: دالة واحدة تُستدعى من أي سطح.
 *
 * التسعير درجات لا تجاوزات جزئية: السعر هو سعر أرخص خطة منشورة تغطي كل ما
 * اختاره الزبون. لا يُحسب تجاوز بين الخطط، فلا يبني الزبون لنفسه الاحترافية
 * بثمن أقل: من تجاوز البداية يدفع الاحترافية كاملة. والتجاوز لا يبدأ إلا فوق
 * أعلى خطة، بالمعدلات المشتقة من آخر خطوة في السلّم.
 *
 * @param {{ladder:Array, config?:object, selection:object, period?:'monthly'|'annual'}} input
 */
export function quote({ ladder, config = DEFAULT_CONFIG, selection, period = 'monthly', annualFactor = DEFAULT_CONFIG.annualFactor }) {
  const tiers = Array.isArray(ladder) ? ladder : buildLadder(ladder, { annualFactor });
  const wanted = clampSelection(selection);
  const rates = deriveRates(tiers);
  const periodOf = (plan) => (period === 'annual'
    ? (plan.price > 0 ? plan.priceAnnual / plan.price : config.annualFactor)
    : 1);

  // استثناء المجانية: تركيبة داخل حدود أرخص خطة (سعرها 0) تُساوي 0، لا الأرضية.
  const free = tiers.find((plan) => plan.price === 0);
  const withinFree = Boolean(free) && DIMENSIONS.every((dimension) => {
    const limit = free.limits[dimension];
    return limit === null || wanted[dimension] <= limit;
  });
  if (withinFree) {
    return { total: 0, monthly: 0, plan: free.key, lines: [], floor: 0, candidate: 0, discount: 0, withinFree: true, unlimited: false };
  }

  const covers = (plan) => DIMENSIONS.every((dimension) => {
    const limit = plan.limits[dimension];
    return limit === null || wanted[dimension] <= limit;
  });

  // أرخص خطة تغطي الطلب كله: هو السعر، بلا حساب تجاوز.
  const covering = tiers.filter(covers);
  if (covering.length) {
    const chosen = covering[0]; // السلّم مرتّب بالسعر
    const factor = periodOf(chosen);
    const total = roundUp(Math.max(floorPrice(wanted, config) * factor, (period === 'annual' ? chosen.priceAnnual : chosen.price) * 1), period === 'annual' ? config.annualRound : config.roundStep);
    return {
      total: money(total),
      monthly: money(total / factor),
      plan: chosen.key,
      lines: [],
      floor: money(floorPrice(wanted, config) * factor),
      candidate: money(period === 'annual' ? chosen.priceAnnual : chosen.price),
      discount: 0,
      withinFree: false,
      unlimited: false,
    };
  }

  // فوق أعلى خطة: سعرها + تجاوزاتها بالمعدلات المشتقة من آخر خطوة.
  const top = tiers[tiers.length - 1];
  const factor = periodOf(top);
  let overage = 0;
  const lines = [];
  for (const dimension of DIMENSIONS) {
    const limit = top.limits[dimension];
    if (limit === null) continue; // بلا حد: لا تجاوز
    const extra = wanted[dimension] - limit;
    if (extra <= 0) continue;
    const rate = rates[top.key][dimension];
    if (rate === null) {
      return { total: null, monthly: null, plan: null, lines: [], floor: floorPrice(wanted, config) * factor, candidate: null, discount: 0, withinFree: false, unlimited: true };
    }
    const cost = rate * extra * factor;
    overage += cost;
    lines.push({ dimension, extra, rate, cost: money(cost) });
  }
  const base = period === 'annual' ? top.priceAnnual : top.price;
  const beforeRounding = Math.max(floorPrice(wanted, config) * factor, base + overage);
  const step = period === 'annual' ? config.annualRound : config.roundStep;
  const total = roundUp(beforeRounding, step);
  return {
    total: money(total),
    monthly: money(total / factor),
    plan: top.key,
    lines,
    floor: money(floorPrice(wanted, config) * factor),
    candidate: money(base + overage),
    discount: 0,
    withinFree: false,
    unlimited: false,
  };
}

/** الفحص ت6: هل توجد تركيبة تكون هذه الخطة أرخص من يغطيها؟ */
export function planIsAlive(ladder, key) {
  const tier = ladder.find((plan) => plan.key === key);
  if (!tier) return false;
  const rates = deriveRates(ladder);
  const own = candidateFor(tier, rates, tier.limits);
  if (!own) return false;
  const others = ladder
    .filter((plan) => plan.key !== key)
    .map((plan) => candidateFor(plan, rates, tier.limits))
    .filter(Boolean);
  return others.every((other) => other.total >= own.total);
}
