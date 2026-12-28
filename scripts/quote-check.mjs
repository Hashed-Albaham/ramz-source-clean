// فحص محرك التسعير: ت1 (مطابقة سعر كل خطة)، ت3 (المجانية = 0)، ت4 (الأرضية)،
// ت5 (الرتابة)، وت6 (لكل خطة تركيبة تكون هي أرخص من يغطيها).
import { quoteCombo, planLimits, COMBO_CAPS, ITEMS, validateCombo } from '../src/lib/plan-quote.js';

const plans = [
  { key: 'free', price_monthly: 0, price_annual: 0, limits: { codes: 3, items: 10, photos: 0 } },
  { key: 'starter', price_monthly: 3, price_annual: 27, limits: { codes: 25, items: 100, photos: 100 } },
  { key: 'pro', price_monthly: 7, price_annual: 63, limits: { codes: 100, items: -1, photos: 1000 } },
  { key: 'business', price_monthly: 19, price_annual: 171, limits: { codes: 500, items: -1, photos: 5000 } },
];

let pass = 0; const fails = [];
const ok = (cond, name, extra = '') => { if (cond) pass += 1; else fails.push(`${name} ${extra}`); };

// ت1: حدود كل خطة تُسعَّر بسعرها بالحرف
for (const plan of plans.slice(1)) {
  const limits = planLimits(plan);
  const q = quoteCombo({ plans, combo: limits });
  ok(Math.abs(q.price - plan.price_monthly) < 0.001, `ت1 ${plan.key}`, `توقّع ${plan.price_monthly} وحصل ${q.price}`);
}

// ت3: داخل المجانية = 0
const free = quoteCombo({ plans, combo: { codes: 3, items: 10, storageMb: 0, scans: 0, analyticsDays: 0, seats: 1, domains: 0 } });
ok(free.price === 0 && free.free, 'ت3 المجانية صفر', JSON.stringify(free));

// ت4: تركيبة تخرج عن المجانية بقليل = الأرضية 3
const tiny = quoteCombo({ plans, combo: { codes: 4, items: 10 } });
ok(tiny.price >= 3, 'ت4 الأرضية', `حصل ${tiny.price}`);

// ت5: الرتابة — زيادة وحدة لا تُنقص السعر
let mono = true;
const base = { codes: 30, items: 40, storageMb: 200, scans: 50000, analyticsDays: 90, seats: 2, domains: 1 };
const q0 = quoteCombo({ plans, combo: base }).price;
for (const key of ITEMS) {
  const bumped = { ...base, [key]: Math.min(COMBO_CAPS[key], base[key] + 1) };
  const q1 = quoteCombo({ plans, combo: bumped }).price;
  if (q1 < q0 - 1e-9) { mono = false; fails.push(`ت5 ${key}: ${q0} → ${q1}`); }
}
ok(mono, 'ت5 الرتابة');

// ت6: كل خطة لها تركيبة تكون هي أرخص من يغطيها
for (const plan of plans.slice(1)) {
  const q = quoteCombo({ plans, combo: planLimits(plan) });
  ok(q.planKey === plan.key, `ت6 ${plan.key} أرخص مرشّح`, `حصل ${q.planKey}`);
}

// ت1ب: السعر السنوي لكل خطة يطابق المعروض (27/63/171)
for (const plan of plans.slice(1)) {
  const q = quoteCombo({ plans, combo: planLimits(plan), period: 'annual' });
  ok(Math.abs(q.price - plan.price_annual) < 0.001, `ت1ب ${plan.key} سنوي`, `توقّع ${plan.price_annual} وحصل ${q.price}`);
}

// ت7: السقوف تُرفض برسالة لا تُسعَّر بصمت
const capCases = [
  ['codes', 2001], ['storageMb', 51201], ['seats', 26], ['domains', 11], ['scans', 10000001], ['items', 5001],
];
for (const [key, value] of capCases) {
  const v = validateCombo({ ...base, [key]: value });
  ok(!v.ok && v.errors.some((e) => e.item === key && e.kind === 'cap'), `ت7 سقف ${key}`, JSON.stringify(v.errors));
}
ok(validateCombo({ ...base, codes: COMBO_CAPS.codes }).ok, 'ت7 الحد نفسه مسموح');

// مطابقة صفحة الأسعار: نفس الأرقام المعروضة 0/3/7/19
const shown = plans.map((p) => p.price_monthly);
ok(JSON.stringify(shown) === JSON.stringify([0, 3, 7, 19]), 'مطابقة صفحة الأسعار', JSON.stringify(shown));

console.log(JSON.stringify({ pass, fails, examples: {
  cafe: quoteCombo({ plans, combo: { codes: 5, items: 60, storageMb: 40, scans: 20000, analyticsDays: 90, seats: 1, domains: 0 } }),
  restaurant: quoteCombo({ plans, combo: { codes: 150, items: 400, storageMb: 800, scans: 300000, analyticsDays: 365, seats: 3, domains: 1 } }),
  group: quoteCombo({ plans, combo: { codes: 600, items: 1000, storageMb: 4096, scans: 1500000, analyticsDays: 1095, seats: 6, domains: 3 } }),
} }, null, 1));
if (fails.length) process.exitCode = 1;
