// بوابة الدفع: هنا فقط يُوصل المزوّد.
//
// هذه النسخة لا تتصل بأي مزوّد، ولا تحتفظ بأي بيانات بطاقات، ولا تُرسل أي مبلغ.
// الطريق العامل الآن: المستخدم يرسل طلب ترقية من /billing/upgrade، والإدارة
// توافق من /admin/requests فتُفعَّل الخطة فوراً في D1.
//
// للوصل لاحقاً:
// 1. أضف المزوّد في wrangler.jsonc كمفتاح سري: npx wrangler secret put STRIPE_SECRET_KEY
// 2. املأ createCheckout أدناه ليعيد رابط دفع.
// 3. أضف مسار webhook يستقبل تأكيد الدفع ويستدعي db.setPlan.
// 4. لا تمرّر بيانات البطاقة عبر هذا العامل إطلاقاً؛ استخدم صفحة المزوّد المستضافة.

export const PAYMENTS_ENABLED = false;

export class PaymentNotConnectedError extends Error {
  constructor(message = 'بوابة الدفع غير موصولة بهذه النسخة.') {
    super(message);
    this.name = 'PaymentNotConnectedError';
    this.code = 'payments_not_connected';
  }
}

/**
 * تُنشئ جلسة دفع لدى المزوّد وتعيد رابط الدفع.
 * @param {object} _env بيئة العامل (تحمل المفاتيح السرية عند الوصل).
 * @param {{userId:number, plan:string, email:string, baseUrl:string}} _order
 * @returns {Promise<{url:string, id:string}>}
 */
export async function createCheckout(_env, _order) {
  throw new PaymentNotConnectedError();
}

/**
 * تُتحقق من توقيع webhook المزوّد وتعيد {userId, plan, paid}.
 * @returns {Promise<{userId:number, plan:string, paid:boolean}>}
 */
export async function parseWebhook(_env, _request) {
  throw new PaymentNotConnectedError('لا يوجد webhook قبل وصل المزوّد.');
}
