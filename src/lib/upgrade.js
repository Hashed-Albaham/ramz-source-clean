// مسار الترقية ما دام الدفع موقوفاً: رسالة جاهزة إلى واتساب المشغّل.
//
// الرسالة تُبنى على الخادم من بيانات حقيقية: اسم الخطة، والسعران (شهري وسنوي)،
// وبريد الحساب، ورقم الطلب المحفوظ في القاعدة. لا تُكتب بيد في الصفحة، ولا
// يعتمد الرابط على جافاسكربت: زر عادي يفتح واتساب برسالة معبّأة.
//
// القاعدة: رابط تواصل غير آمن أو غير قابل للمراسلة يعني «لا زر». لا نخترع
// رابطاً ولا نبدّل وجهة اختارها المشغّل.

import { plan } from './config.js';

const MESSAGING_HOSTS = ['wa.me', 'api.whatsapp.com', 'web.whatsapp.com', 'chat.whatsapp.com'];

export function planRequestMessage({ locale = 'ar', planKey = 'pro', email = '', requestId = null, kind = 'upgrade', period = '' }) {
  const item = plan(planKey);
  const monthly = Number(item.priceUsd || 0);
  // السنوي من الصف، وإن كان غائباً فبمعامل السنة المعتمد (تسعة أشهر).
  const annual = Number(item.priceAnnual || 0) || (monthly ? monthly * 9 : 0);
  const name = locale === 'en' ? (item.nameEn || item.name) : item.name;
  const lines = [];
  if (kind === 'downgrade') {
    lines.push(locale === 'en'
      ? `Hello, I want to cancel my subscription and return to the Free plan.`
      : 'مرحباً، أريد إلغاء اشتراكي والعودة إلى الخطة المجانية.');
  } else {
    lines.push(locale === 'en'
      ? `Hello, I want to upgrade my account to the ${name} plan.`
      : `مرحباً، أريد ترقية حسابي إلى خطة ${name}.`);
    // لا سطر سعر بصفر: رسالة تقول «0$» أسوأ من رسالة بلا سعر.
    if (monthly > 0) {
      lines.push(locale === 'en'
        ? `Price: $${monthly} per month, or $${annual} per year.`
        : `السعر: ${monthly}$ شهرياً، أو ${annual}$ سنوياً.`);
    }
  }
  // شروط الخطة كما كتبها المشغّل تُرفَق بالرسالة: الطلب يُقرأ كاملاً في واتساب،
  // بلا رجوع إلى الموقع ليعرف ما يوافق عليه.
  // المدة المطلوبة تُقال صراحةً: رسالة تذكر السعرين وتترك المدة للتخمين
  // تُنتج طلباً يُنفَّذ على غير ما أراد صاحبه.
  if (kind !== 'downgrade' && (period === 'monthly' || period === 'annual')) {
    lines.push(locale === 'en'
      ? `Billing period: ${period === 'monthly' ? 'monthly' : 'annual'}.`
      : `المدة المطلوبة: ${period === 'monthly' ? 'شهرية' : 'سنوية'}.`);
  }
  const terms = String((locale === 'en' ? (item.termsEn || item.termsAr) : (item.termsAr || item.termsEn)) || '').trim();
  if (terms) lines.push(locale === 'en' ? `Plan terms: ${terms}` : `شروط الخطة: ${terms}`);
  if (email) lines.push(locale === 'en' ? `Account email: ${email}` : `بريد الحساب: ${email}`);
  if (requestId) lines.push(locale === 'en' ? `Request number: PR-${requestId}` : `رقم الطلب: PR-${requestId}`);
  return lines.join('\n');
}

export function messagingUrl(contactUrl, message) {
  const value = String(contactUrl || '').trim();
  if (!value) return '';
  let url;
  try {
    url = new URL(value);
  } catch {
    return '';
  }
  const host = url.hostname.toLowerCase();
  if (MESSAGING_HOSTS.some((known) => host === known || host.endsWith(`.${known}`))) {
    url.searchParams.set('text', message);
    return url.href;
  }
  if (url.protocol === 'mailto:') {
    url.searchParams.set('subject', message.split('\n')[0]);
    url.searchParams.set('body', message);
    return url.href;
  }
  return '';
}
