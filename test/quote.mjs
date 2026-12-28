// فحوص محرك التسعير الثمانية (تصميم 25 ديسمبر 2026، القسم ٣) + فحص السنة.
// تفشل الحزمة إذا فشل واحد منها، فالنشر يمرّ من هنا كما يمرّ من smoke.mjs.

import { quote, buildLadder, deriveRates, planIsAlive, DIMENSIONS, UNIT_COST, DEFAULT_CONFIG, candidateFor, annualFactorFromSettings } from '../src/lib/quote.js';

let passed = 0;
const failures = [];

function ok(condition, label, detail = '') {
  if (condition) { passed += 1; return; }
  failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
  console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
}
function eq(actual, expected, label) {
  ok(Object.is(actual, expected) || Math.abs(Number(actual) - Number(expected)) < 1e-9, label, `المتوقع ${expected} والواقع ${actual}`);
}
function section(title) { console.log(`\n${title}`); }

// السلّم المعتمد: 0/3/7/19، بحدوده السبعة.
const LADDER = buildLadder([
  { key: 'free', price: 0, priceAnnual: 0, limits: { codes: 3, items: 10, photos: 0, scans: 5000, analyticsDays: 30, seats: 1, domains: 0 } },
  { key: 'starter', price: 3, priceAnnual: 27, limits: { codes: 25, items: 100, photos: 100, scans: 100000, analyticsDays: 90, seats: 1, domains: 0 } },
  { key: 'pro', price: 7, priceAnnual: 63, limits: { codes: 100, items: null, photos: 1000, scans: 500000, analyticsDays: 365, seats: 2, domains: 1 } },
  { key: 'business', price: 19, priceAnnual: 171, limits: { codes: 500, items: null, photos: 5000, scans: 2000000, analyticsDays: 1095, seats: 5, domains: 3 } },
]);
const at = (key, patch = {}) => ({ ...LADDER.find((plan) => plan.key === key).limits, ...patch });
const q = (selection, period = 'monthly') => quote({ ladder: LADDER, selection, period });

// مولّد تركيبات شبه عشوائي ثابت البذرة: الفحص يعطي النتيجة نفسها في كل تشغيل.
let seed = 20261225;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const CEILING = { codes: 2000, items: 5000, photos: 51200, scans: 10000000, analyticsDays: 1095, seats: 25, domains: 10 };
function randomSelection() {
  const out = {};
  for (const dimension of DIMENSIONS) out[dimension] = Math.floor(rand() * CEILING[dimension] * 0.6);
  return out;
}

section('ت1) حدود كل خطة تعيد سعرها بالحرف');
for (const plan of LADDER) {
  const result = q(plan.limits);
  eq(result.total, plan.price, `quote(حدود ${plan.key}) = ${plan.price}`);
}

section('ت2) تركيبة داخل حدود خطة لا تنزل تحت سعر أرخص خطة تحتويها');
const covers = (plan, selection) => DIMENSIONS.every((dimension) => {
  const limit = plan.limits[dimension];
  return limit === null || selection[dimension] <= limit;
});
for (const plan of LADDER) {
  const cheaper = LADDER.filter((other) => other.price <= plan.price && covers(other, plan.limits));
  const floorPrice = Math.min(...cheaper.map((other) => other.price));
  ok(q(plan.limits).total >= floorPrice, `تركيبة ${plan.key} ≥ أرخص خطة تحتويها (${floorPrice})`, String(q(plan.limits).total));
  for (let i = 0; i < 40; i += 1) {
    const selection = {};
    for (const dimension of DIMENSIONS) {
      const limit = plan.limits[dimension];
      selection[dimension] = limit === null ? Math.floor(rand() * 50) : Math.floor(rand() * (limit + 1));
    }
    const result = q(selection);
    const cheapestCover = Math.min(...LADDER.filter((other) => covers(other, selection)).map((other) => other.price));
    ok(result.total >= cheapestCover, `تركيبة داخل ${plan.key} ≥ ${cheapestCover}`, `${result.total} مقابل ${cheapestCover}`);
  }
}

section('ت3) تركيبة داخل حدود المجانية = 0');
eq(q({ codes: 3, items: 10, photos: 0, scans: 5000, analyticsDays: 30, seats: 1, domains: 0 }).total, 0, 'حدود المجانية بالحرف');
eq(q({ codes: 1, items: 2, photos: 0, scans: 10, analyticsDays: 7, seats: 1, domains: 0 }).total, 0, 'تركيبة صغيرة داخل المجانية');
eq(q({ codes: 0, items: 0, photos: 0, scans: 0, analyticsDays: 0, seats: 0, domains: 0 }).total, 0, 'تركيبة فارغة');

section('ت4) تركيبة تخرج عن المجانية ولا تبلغ البداية = 3.00 (الأرضية)');
eq(q({ codes: 4, items: 10, photos: 0, scans: 5000, analyticsDays: 30, seats: 1, domains: 0 }).total, 3, 'رمز رابع وحده');
eq(q({ codes: 5, items: 60, photos: 40, scans: 20000, analyticsDays: 90, seats: 1, domains: 0 }).total, 3, 'مثال المقهى الصغير = 3.00');

section('ت5) الرتابة: زيادة وحدة لا تُنقص السعر');
for (let i = 0; i < 200; i += 1) {
  const selection = randomSelection();
  const before = q(selection).total;
  const dimension = DIMENSIONS[Math.floor(rand() * DIMENSIONS.length)];
  const after = q({ ...selection, [dimension]: selection[dimension] + 1 }).total;
  ok(after !== null && before !== null && after >= before, `زيادة ${dimension} لا تُنقص السعر`, `${before} ← ${after}`);
}

section('ت6) كل خطة حيّة: أرخص من يغطي حدودها');
for (const plan of LADDER) {
  ok(planIsAlive(LADDER, plan.key), `الخطة ${plan.key} ليست ميتة`);
}

section('ت7) كل معدل تجاوز مشتق وأعلى من تكلفته');
const rates = deriveRates(LADDER);
for (const plan of LADDER) {
  for (const dimension of DIMENSIONS) {
    const rate = rates[plan.key][dimension];
    if (rate === null) continue;
    ok(rate > UNIT_COST[dimension], `معدل ${dimension} في ${plan.key} أعلى من التكلفة`, `${rate} مقابل ${UNIT_COST[dimension]}`);
  }
}
// المعدلات المشتقة تطابق أرقام التصميم: 0.0533 و0.03 للرموز، و4$ للمقعد.
eq(Math.round(rates.starter.codes * 10000) / 10000, 0.0533, 'معدل الرموز بين البداية والاحترافية = 0.0533');
eq(Math.round(rates.pro.codes * 1000) / 1000, 0.03, 'معدل الرموز بين الاحترافية والأعمال = 0.03');
eq(rates.pro.seats, 4, 'معدل المقعد بين الاحترافية والأعمال = 4.00');
eq(rates.pro.domains, 6, 'معدل الدومين بين الاحترافية والأعمال = 6.00');
eq(rates.starter.items, null, 'الأصناف في البداية حدّ صلب');
eq(rates.starter.seats, 4, 'معدل المقعد بين البداية والاحترافية = 4.00 (مشتق)');
ok(Math.abs(rates.starter.photos * 100 - 0.444) < 0.001, 'معدل الصور لكل 100MB في البداية = 0.444 (مشتق من 1000MB)', String(rates.starter.photos * 100));
ok(Math.abs(rates.starter.scans * 100000 - 1) < 0.001, 'معدل المسحات لكل 100 ألف في البداية = 1.00', String(rates.starter.scans * 100000));

section('ت8) الأرضية ترفع ولا تخفض');
for (let i = 0; i < 120; i += 1) {
  const selection = randomSelection();
  const result = q(selection);
  if (result.total === null) continue;
  const best = LADDER
    .map((plan) => candidateFor(plan, rates, selection))
    .filter(Boolean)
    .reduce((cheap, item) => (item.total < cheap.total ? item : cheap));
  ok(result.total >= best.total - 1e-9, 'الأرضية لا تُنزل السعر تحت أرخص مرشّح', `${result.total} مقابل ${best.total}`);
  ok(result.total >= DEFAULT_CONFIG.minMonthly, 'لا سعر تحت الحد الأدنى 3.00', String(result.total));
}

section('ت9) كل تركيبة تحتوي كل حدود خطة ليست أرخص منها');
for (const plan of LADDER) {
  for (let i = 0; i < 25; i += 1) {
    const selection = {};
    for (const dimension of DIMENSIONS) {
      const limit = plan.limits[dimension];
      const base = limit === null ? 0 : limit;
      selection[dimension] = base + Math.floor(rand() * 3) * Math.max(1, Math.round(base * 0.2));
    }
    const result = q(selection);
    ok(result.total !== null && result.total >= plan.price, `تركيبة تحتوي حدود ${plan.key} ≥ ${plan.price}`, String(result.total));
  }
}

section('معامل السنة من الإعدادات: افتراضه 9 لا 10');
eq(annualFactorFromSettings({}), 9, 'بلا إعداد: المعامل 9');
eq(annualFactorFromSettings({ annual_factor: '9' }), 9, 'الإعداد 9 يُقرأ');
eq(annualFactorFromSettings({ annual_factor: '12' }), 12, 'إعداد صريح آخر يُحترم');
eq(annualFactorFromSettings({ annual_factor: 'abc' }), 9, 'إعداد غير صالح يرتد إلى 9');
eq(annualFactorFromSettings({ annual_factor: '0' }), 9, 'صفر يرتد إلى 9');
// سنة الخطة = شهرها × المعامل، لا عمود price_annual المخزَّن.
const tenLadder = buildLadder([{ key: 'x', price: 7, price_annual: 70, limits: {} }], { annualFactor: 9 });
eq(tenLadder[0].priceAnnual, 63, 'السعر السنوي يُحسب من الشهر × 9 ولو كان العمود 70');
const custom = buildLadder([{ key: 'x', price: 7, price_annual: 70, limits: {} }], { annualFactor: 12 });
eq(custom[0].priceAnnual, 84, 'ومعامل 12 يعطي 84');

section('الخصم السنوي: تركيبة مكافئة = سعر الخطة السنوي ولا تنزل تحته');
for (const plan of LADDER) {
  if (plan.price === 0) continue;
  eq(q(plan.limits, 'annual').total, plan.priceAnnual, `التركيبة المكافئة لـ${plan.key} سنوياً = ${plan.priceAnnual}`);
}
const cafeAnnual = q({ codes: 5, items: 60, photos: 40, scans: 20000, analyticsDays: 90, seats: 1, domains: 0 }, 'annual');
eq(cafeAnnual.total, 27, 'مثال المقهى الصغير سنوياً = 27 (البداية × 9)');

section('أمثلة التصميم بالأرقام');
// بالتسعير درجات: 150 رمزاً تتجاوز الاحترافية (100)، فأرخص خطة تغطيها هي الأعمال.
const mid = q({ codes: 150, items: 400, photos: 800, scans: 300000, analyticsDays: 365, seats: 3, domains: 1 });
eq(mid.total, 19, 'المطعم المتوسط = 19.00$ شهرياً (الأعمال تغطيه)');
eq(mid.plan, 'business', 'وخطته الأعمال لا الاحترافية');
eq(q({ codes: 150, items: 400, photos: 800, scans: 300000, analyticsDays: 365, seats: 3, domains: 1 }, 'annual').total, 171, 'المطعم المتوسط سنوياً = 171 (الأعمال × 9)');
const group = q({ codes: 600, items: 0, photos: 4096, scans: 1500000, analyticsDays: 1095, seats: 6, domains: 3 });
eq(group.total, 26, 'مجموعة الفروع = 26.00$ شهرياً');
eq(q({ codes: 600, items: 0, photos: 4096, scans: 1500000, analyticsDays: 1095, seats: 6, domains: 3 }, 'annual').total, 234, 'مجموعة الفروع سنوياً = 234$ (×9)');
// 5GB صور مع 3 رموز: الأعمال هي الأرخص التي تغطيها.
eq(q({ codes: 3, items: 10, photos: 5000, scans: 5000, analyticsDays: 30, seats: 1, domains: 0 }).total, 19, 'حالة 5GB مع 3 رموز = 19.00$');

section('النتيجة');
console.log(`\nنجح: ${passed}   فشل: ${failures.length}`);
if (failures.length) {
  console.log('\nالفحوص الفاشلة:');
  failures.forEach((item, index) => console.log(`${index + 1}. ${item}`));
  process.exitCode = 1;
}
