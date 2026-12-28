// إعدادات العرض: الاسم، الخطط، والحدود.
// الأسعار هنا قيم افتراضية في مكان واحد، ولم تُوصل بأي بوابة دفع.

import { setPlanFallback, currentPlan, planCodes } from './plans.js';

export const SITE = {
  name: 'رمز',
  nameEn: 'Ramz',
  tagline: 'رموز QR ديناميكية مع تحليلات المسح',
  description:
    'رمز منصة رموز QR ديناميكية: روابط، قوائم طعام للمطاعم، بطاقات تعريف، صفحات روابط، شبكات واي فاي، وملفات جهات اتصال. أنشئ الرمز، وانشر صفحته، وتابع كل مسحة.',
  supportEmail: 'support@example.com',
};

export const PLANS = {
  free: {
    key: 'free',
    name: 'المجانية',
    nameEn: 'Free',
    priceUsd: 0,
    priceLabel: '0',
    period: 'دائماً',
    codeLimit: 3,
    blurb: 'للتجربة والاستخدام الشخصي.',
    features: [
      'حتى ٣ رموز QR',
      'الأنواع الستة كلها',
      'وجهة قابلة للتغيير لكل رمز',
      'عدّاد مسحات ولوحة تحكم',
      'تنزيل PNG و SVG',
    ],
    cta: 'ابدأ مجاناً',
  },
  pro: {
    key: 'pro',
    name: 'الاحترافية',
    nameEn: 'Pro',
    priceUsd: 9,
    priceLabel: '9',
    period: 'شهرياً',
    codeLimit: 100,
    blurb: 'للمطاعم والمتاجر والحملات.',
    features: [
      'حتى ١٠٠ رمز QR',
      'كل مزايا الخطة المجانية',
      'سجل مسحات مفصّل لكل رمز',
    ],
    cta: 'اطلب الترقية',
  },
};

export const PLAN_ORDER = ['free', 'pro'];
export const CURRENCY_LABEL = '$';
export const CURRENCY = 'USD';
export const SESSION_DAYS = 30;
export const RESET_TOKEN_MINUTES = 60;
// رقم واحد لرفع الصور: ٢ ميجابايت، وهو نفسه المنشور على صفحة الأسعار
// («حتى 2 ميجابايت») وفي llms-full. كان ٥ بينما النص يقول ٢، فالصفحة تسمح
// بما تمنعه الرسالة. لا يُرفع إلى سقف الطلب (٦): الصورة تُخدَّم كما هي بلا
// معالجة، فـ٦ ميجابايت تثقل كل فتحة صفحة.
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// الخطط تُقرأ من الجدول (src/lib/plans.js)، وما في PLANS أعلاه بذرة أولية
// تُستعمل حين يكون الجدول فارغاً. الدوال تبقى بأسمائها كي لا تتغير مواضع النداء.
setPlanFallback(PLANS, PLAN_ORDER);

export function plan(key) {
  return currentPlan(key) || PLANS[key] || PLANS.free;
}

export function planLimit(key) {
  return planCodes(key);
}

export function priceLabel(key, locale = 'ar') {
  const item = plan(key);
  const price = Number(item?.priceUsd ?? 0);
  if (!price) return locale === 'en' ? 'Free' : 'مجاناً';
  return locale === 'en' ? `${CURRENCY_LABEL}${price}` : `${price}${CURRENCY_LABEL}`;
}

// بيانات الوثائق القانونية. الحقول الفارغة تُعرض في الصفحات كخانات معلّمة
// تنتظر الملء، ولا تُخترع قيمتها: اسم كيان مخترع أسوأ من خانة ظاهرة.
export const LEGAL = {
  // جملة المشغّل المعتمدة: الاسم التجاري، والصفة، والبلد. بلا اسم شخصي ولا
  // سجل تجاري، لأن الخدمة يشغّلها فرد لا شركة.
  operatorNameAr: 'رمز',
  operatorNameEn: 'Ramz',
  entityTypeAr: 'مطوّر مستقل فرد',
  entityTypeEn: 'an independent developer and sole operator',
  countryAr: 'اليمن',
  countryEn: 'Yemen',
  operatorName: '',
  entityType: '',
  registrationNumber: '',
  address: '',
  contactEmail: '',
  abuseEmail: 'abuse@ramz.page',
  // القانون الواجب التطبيق: البلد وحده، لأن المشغّل فرد في اليمن بلا شركة ولا
  // عنوان شارع. المحاكم تُترك فارغة فيقول النص «محاكمه» لا اسم محكمة لم يُحدَّد.
  jurisdiction: '',
  jurisdictionAr: 'اليمن',
  jurisdictionEn: 'Yemen',
  courts: '',
  updatedAt: '2026-12-24',
};

// تنسيق السعر: يستخدمه كتالوج الواجهة الجديد
export function formatPrice(value, digits = 2) {
  const raw = String(value ?? '').replace(/[^\d.-]/g, '');
  const n = Number(raw);
  if (raw === '' || !Number.isFinite(n)) return String(value ?? '');
  return n.toFixed(digits);
}

