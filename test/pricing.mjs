// فحوص محرك أسعار الاشتراك (src/lib/pricing.js): قسم لكل دالة عامة، كي لا
// يبقى سلوك غير مغطى بعد إعادة بناء الملف.

import { periodPrice, discountAmount, discountActive, bestDiscount, couponState, quote, endsInDays } from '../src/lib/pricing.js';

let passed = 0;
const failures = [];
const ok = (condition, label, detail = '') => {
  if (condition) { passed += 1; return; }
  failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
  console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
};
const eq = (actual, expected, label) => ok(
  Object.is(actual, expected) || Math.abs(Number(actual) - Number(expected)) < 1e-9,
  label, `المتوقع ${expected} والواقع ${actual}`,
);
const section = (title) => console.log(`\n${title}`);

const NOW = new Date('2026-12-24T12:00:00Z');
const PLAN = { key: 'pro', price_monthly: 700, price_annual: 6300 };
const pct = { id: 1, kind: 'percent', value: 25, plan_key: null, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 1 };
const fixed = { id: 2, kind: 'fixed', value: 500, plan_key: null, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 1 };

section('periodPrice');
eq(periodPrice(PLAN, 'monthly'), 700, 'السعر الشهري');
eq(periodPrice(PLAN, 'annual'), 6300, 'السعر السنوي');
eq(periodPrice(PLAN), 700, 'بلا مدة: شهري');
eq(periodPrice(null), 0, 'بلا خطة: صفر');
eq(periodPrice({ price_monthly: '900' }, 'monthly'), 900, 'النص الرقمي يُقرأ رقماً');

section('discountAmount');
eq(discountAmount(900, pct), 225, 'نسبة 25% من 900');
eq(discountAmount(900, fixed), 500, 'مبلغ ثابت');
eq(discountAmount(900, { kind: 'fixed', value: 5000 }), 900, 'لا يتجاوز السعر');
eq(discountAmount(900, { kind: 'percent', value: 0 }), 0, 'نسبة صفر');
eq(discountAmount(0, fixed), 0, 'سعر صفر لا خصم فيه');
eq(discountAmount(900, null), 0, 'بلا خصم');

section('discountActive');
ok(discountActive(pct, NOW), 'سارٍ داخل نافذته');
ok(!discountActive({ ...pct, is_active: 0 }, NOW), 'الموقوف غير سارٍ');
ok(!discountActive({ ...pct, starts_at: '2026-12-30T00:00:00Z' }, NOW), 'قبل بدايته');
ok(!discountActive({ ...pct, ends_at: '2026-12-01T00:00:00Z' }, NOW), 'بعد نهايته');
ok(discountActive({ ...pct, starts_at: null, ends_at: null }, NOW), 'بلا نافذة: سارٍ');

section('bestDiscount');
const best = bestDiscount([pct, fixed, { ...fixed, id: 3, plan_key: 'free' }, { ...fixed, id: 4, is_active: 0 }],
  { planKey: 'pro', base: 900, now: NOW });
eq(best.discount.id, 2, 'الأفضل قيمةً لا نسبةً، والمقيّد بخطة أخرى والموقوف مستبعدان');
eq(best.amount, 500, 'ومبلغه 500');
eq(bestDiscount([], { base: 900, now: NOW }), null, 'لا خصومات: لا أفضل');
eq(bestDiscount([{ ...fixed, id: 5, value: 0 }], { base: 900, now: NOW }), null, 'خصم صفري لا يُعد خصماً');
eq(bestDiscount([{ ...fixed, id: 6, plan_key: 'free' }], { planKey: null, base: 900, now: NOW }).discount.id, 6,
  'بلا خطة محددة يُقبل الخصم المقيّد');

section('couponState');
const coupon = { id: 9, code: 'RAMZ10', is_active: 1, usage_cap: 100, per_account_cap: 1, used_count: 0, starts_at: '2026-12-01T00:00:00Z', ends_at: null };
eq(couponState(coupon, { now: NOW, accountUses: 0 }).ok, true, 'الكوبون الساري مقبول');
eq(couponState(coupon, { now: NOW, accountUses: 1 }).reason, 'account_limit', 'حد الحساب');
eq(couponState({ ...coupon, used_count: 100 }, { now: NOW, accountUses: 0 }).reason, 'used_up', 'نفاد السقف');
eq(couponState({ ...coupon, ends_at: '2026-12-02T00:00:00Z' }, { now: NOW, accountUses: 0 }).reason, 'expired', 'منتهٍ');
eq(couponState({ ...coupon, starts_at: '2027-01-01T00:00:00Z' }, { now: NOW, accountUses: 0 }).reason, 'not_started', 'لم يبدأ');
eq(couponState({ ...coupon, is_active: 0 }, { now: NOW, accountUses: 0 }).reason, 'inactive', 'موقوف');
eq(couponState(null, { now: NOW }).ok, false, 'بلا كوبون: مرفوض');

section('quote');
const baseQuote = quote({ plan: PLAN, period: 'monthly', discounts: [], now: NOW });
eq(baseQuote.total, 700, 'بلا خصم: الإجمالي هو السعر');
eq(baseQuote.discount, 0, 'وبلا خصم محسوب');
const auto = quote({ plan: PLAN, period: 'monthly', discounts: [pct, fixed], now: NOW });
eq(auto.discount, 500, 'أفضل خصم تلقائي');
eq(auto.discountId, 2, 'ومعرّفه');
eq(auto.total, 200, 'الإجمالي بعد الخصم');
const withCoupon = quote({ plan: PLAN, period: 'monthly', discounts: [fixed], coupon,
  couponDiscount: { kind: 'percent', value: 50 }, accountUses: 0, now: NOW });
eq(withCoupon.coupon, 100, 'الكوبون على المتبقي بعد الخصم (50% من 200)');
eq(withCoupon.total, 100, 'الإجمالي بعد الخصم والكوبون');
const rejected = quote({ plan: PLAN, period: 'monthly', discounts: [], coupon: { ...coupon, is_active: 0 },
  couponDiscount: { kind: 'percent', value: 50 }, accountUses: 0, now: NOW });
eq(rejected.total, 700, 'كوبون مرفوض لا يغيّر السعر');
eq(rejected.couponRejected, 'inactive', 'وسبب الرفض معلن');
const annualQuote = quote({ plan: PLAN, period: 'annual', discounts: [pct], now: NOW });
eq(annualQuote.base, 6300, 'الأساس السنوي من عمود الخطة');
eq(annualQuote.total, 4725, 'خصم 25% على السنة');

section('endsInDays');
eq(endsInDays({ ends_at: '2026-12-27T00:00:00Z' }, NOW), 3, 'ثلاثة أيام متبقية');
eq(endsInDays({ ends_at: '2026-12-24T12:00:00Z' }, NOW), 0, 'ينتهي الآن: صفر');
eq(endsInDays({ ends_at: '2026-12-20T00:00:00Z' }, NOW), 0, 'منتهٍ: صفر لا سالب');
eq(endsInDays({ ends_at: null }, NOW), null, 'بلا نهاية: لا عدد');

console.log(`\nنجح: ${passed}   فشل: ${failures.length}`);
if (failures.length) process.exitCode = 1;
