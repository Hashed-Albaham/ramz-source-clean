// محرك أسعار الاشتراك: المدة، الخصومات، والكوبونات.
//
// يعمل على أرقام الخطة كما هي في القاعدة (سعر شهري وسنوي)، ولا يعرف شيئاً عن
// العرض أو الشبكة: يُستدعى من الاختبارات ومن أي سطح يحتاج رقماً نهائياً.
// القاعدة: خصم واحد تلقائي (الأفضل قيمةً) + كوبون واحد، والكوبون على المتبقي،
// ولا يتجاوز أي خصم السعر، ولا ينزل الإجمالي تحت الصفر.

const DAY_MS = 86400000;

const num = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const timeOf = (value) => {
  const parsed = Date.parse(String(value || ''));
  return Number.isFinite(parsed) ? parsed : null;
};

/** سعر الخطة للمدة المطلوبة، من عمودها في الجدول. */
export function periodPrice(plan, period = 'monthly') {
  if (!plan) return 0;
  return period === 'annual' ? num(plan.price_annual) : num(plan.price_monthly);
}

/** هل الخصم سارٍ في هذه اللحظة؟ النافذة المفتوحة تعني بلا حد في طرفها. */
export function discountActive(discount, now = new Date()) {
  if (!discount) return false;
  if (discount.is_active === 0 || discount.is_active === false) return false;
  const at = now instanceof Date ? now.getTime() : timeOf(now);
  const starts = timeOf(discount.starts_at);
  const ends = timeOf(discount.ends_at);
  if (starts !== null && at < starts) return false;
  if (ends !== null && at >= ends) return false;
  return true;
}

/** مبلغ الخصم من سعر أساس: نسبةً أو مبلغاً ثابتاً، بلا تجاوز للسعر. */
export function discountAmount(base, discount) {
  const price = Math.max(0, num(base));
  if (!discount) return 0;
  const value = Math.max(0, num(discount.value));
  const amount = discount.kind === 'percent' ? (price * value) / 100 : value;
  return Math.min(price, Math.round(amount * 100) / 100);
}

/**
 * أفضل خصم تلقائي: الأعلى قيمةً لا نسبةً، من الخصومات السارية على هذه الخطة.
 * @returns {{discount: object, amount: number}|null}
 */
export function bestDiscount(discounts = [], { planKey = null, base = 0, now = new Date() } = {}) {
  let best = null;
  for (const discount of discounts || []) {
    if (!discountActive(discount, now)) continue;
    if (discount.plan_key && planKey && discount.plan_key !== planKey) continue;
    const amount = discountAmount(base, discount);
    if (amount <= 0) continue;
    if (!best || amount > best.amount) best = { discount, amount };
  }
  return best;
}

/**
 * حالة كوبون: مقبول أو مرفوض بسبب معلن.
 * @returns {{ok: boolean, reason?: 'inactive'|'not_started'|'expired'|'used_up'|'account_limit'}}
 */
export function couponState(coupon, { now = new Date(), accountUses = 0 } = {}) {
  if (!coupon) return { ok: false, reason: 'inactive' };
  if (coupon.is_active === 0 || coupon.is_active === false) return { ok: false, reason: 'inactive' };
  const at = now instanceof Date ? now.getTime() : timeOf(now);
  const starts = timeOf(coupon.starts_at);
  const ends = timeOf(coupon.ends_at);
  if (starts !== null && at < starts) return { ok: false, reason: 'not_started' };
  if (ends !== null && at >= ends) return { ok: false, reason: 'expired' };
  const cap = coupon.usage_cap === null || coupon.usage_cap === undefined ? null : num(coupon.usage_cap, 0);
  if (cap !== null && cap > 0 && num(coupon.used_count) >= cap) return { ok: false, reason: 'used_up' };
  const perAccount = coupon.per_account_cap === null || coupon.per_account_cap === undefined
    ? null : num(coupon.per_account_cap, 0);
  if (perAccount !== null && perAccount > 0 && num(accountUses) >= perAccount) return { ok: false, reason: 'account_limit' };
  return { ok: true };
}

/**
 * الرقم النهائي لطلب اشتراك: السعر، ثم أفضل خصم تلقائي، ثم الكوبون على المتبقي.
 * @returns {{base:number, discount:number, discountId:number|null, coupon:number,
 *   couponRejected:string|null, total:number}}
 */
export function quote({ plan, period = 'monthly', discounts = [], coupon = null, couponDiscount = null,
  accountUses = 0, now = new Date() } = {}) {
  const base = periodPrice(plan, period);
  const best = bestDiscount(discounts, { planKey: plan?.key ?? null, base, now });
  const discount = best ? best.amount : 0;
  const afterDiscount = Math.max(0, base - discount);

  let couponAmount = 0;
  let couponRejected = null;
  if (coupon) {
    const state = couponState(coupon, { now, accountUses });
    if (!state.ok) couponRejected = state.reason;
    else couponAmount = discountAmount(afterDiscount, couponDiscount || { kind: 'percent', value: 0 });
  }

  const total = Math.max(0, Math.round((afterDiscount - couponAmount) * 100) / 100);
  return {
    base,
    discount,
    discountId: best ? num(best.discount.id, 0) : null,
    coupon: couponAmount,
    couponRejected,
    total,
  };
}

/** كم يوماً بقي من عرض مؤقت: يُعلن في الواجهة بدل تاريخ خام. */
export function endsInDays(promo, now = new Date()) {
  const ends = timeOf(promo?.ends_at);
  if (ends === null) return null;
  const at = now instanceof Date ? now.getTime() : timeOf(now);
  return Math.max(0, Math.ceil((ends - at) / DAY_MS));
}
