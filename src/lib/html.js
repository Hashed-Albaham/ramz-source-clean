import { ASSET_VERSION } from './build.js';
import { pick, makeT } from './i18n.js';

export const RAMZ_MARK = `<svg viewBox="0 0 24 24" width="30" height="30" role="img" aria-hidden="true" focusable="false"><rect x="2" y="2" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="15" y="2" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="2" y="15" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="15" y="15" width="3" height="3" fill="currentColor"/><rect x="19" y="19" width="3" height="3" fill="currentColor"/></svg>`;
// أدوات بناء HTML: تهريب آمن، تنسيق تواريخ عربية، والهيكل العام للصفحات.

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// نص HTML موثوق: لا يُهرَّب مرة أخرى عند تركيبه داخل قالب آخر.
export class SafeHtml {
  constructor(value) {
    this.value = String(value ?? '');
  }

  toString() {
    return this.value;
  }
}

export function raw(value) {
  return new SafeHtml(value);
}

function render(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return esc(value);
}

// قالب نصي يهرّب كل قيمة تلقائياً. الناتج SafeHtml، فيمكن تركيبه داخل قوالب أخرى
// دون تهريب مزدوج، وتمرير القيم الموثوقة عبر raw().
export function h(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) out += render(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

export const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const TZ_OFFSET_MS = 3 * 60 * 60 * 1000; // توقيت عدن UTC+3، للعرض فقط

export function arNum(value) {
  const n = Number(value) || 0;
  return n.toLocaleString('en-US');
}

function toLocal(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() + TZ_OFFSET_MS);
}

// التاريخ يتبع لغة الصفحة: صفحة إنجليزية بتاريخ عربي تقرأ كترجمة ناقصة.
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function arDate(iso, locale = 'ar') {
  const d = toLocal(iso);
  if (!d) return '—';
  if (locale === 'en') return `${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  return `${d.getUTCDate()} ${MONTHS_AR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function arDateTime(iso, locale = 'ar') {
  const d = toLocal(iso);
  if (!d) return '—';
  const hour24 = d.getUTCHours();
  const hour = hour24 % 12 || 12;
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  if (locale === 'en') {
    const suffix = hour24 < 12 ? 'AM' : 'PM';
    return `${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}, ${hour}:${minutes} ${suffix}`;
  }
  const suffix = hour24 < 12 ? 'ص' : 'م';
  return `${d.getUTCDate()} ${MONTHS_AR[d.getUTCMonth()]} ${d.getUTCFullYear()}، ${hour}:${minutes} ${suffix}`;
}

// رسائل اللوحة بلغتين: كل مفتاح يحمل نصه العربي ونصه الإنجليزي، والاختيار
// بلغة الصفحة. لا تظهر جملة عربية وسط صفحة إنجليزية.
const FLASH_OK = {
  welcome: { ar: 'تم إنشاء حسابك. ابدأ بأول رمز لك.', en: 'Your account is ready. Start with your first code.' },
  login_ok: { ar: 'تم تسجيل الدخول.', en: 'You are signed in.' },
  logged_out: { ar: 'تم تسجيل الخروج.', en: 'You are signed out.' },
  code_created: { ar: 'تم إنشاء الرمز.', en: 'Code created.' },
  code_updated: { ar: 'تم تحديث الرمز.', en: 'Code updated.' },
  code_deleted: { ar: 'تم حذف الرمز.', en: 'Code deleted.' },
  code_enabled: { ar: 'الرمز منشور الآن.', en: 'The code is published.' },
  code_disabled: { ar: 'تم إيقاف نشر الرمز.', en: 'The code is unpublished.' },
  profile_saved: { ar: 'تم حفظ بيانات الحساب.', en: 'Account details saved.' },
  password_changed: { ar: 'تم تغيير كلمة المرور، وأُغلقت الجلسات الأخرى.', en: 'Password changed, and other sessions were signed out.' },
  reset_sent: { ar: 'إذا كان البريد مسجّلاً فسيصل رابط إعادة التعيين. الرابط صالح ساعة واحدة.', en: 'If that address is registered, a reset link is on its way. The link works for one hour.' },
  reset_done: { ar: 'تم تعيين كلمة المرور. سجّل الدخول من جديد.', en: 'Password set. Sign in again.' },
  plan_requested: { ar: 'تم إرسال طلب الترقية. سيُفعَّل بعد المراجعة.', en: 'Upgrade request sent. It activates once it is reviewed.' },
  admin_trial_started: { ar: 'بدأت التجربة المجانية للحساب، وتعود مجانية تلقائياً عند انتهائها.', en: 'The free trial started; it returns to free automatically when it ends.' },
  plan_canceled: { ar: 'أُلغي الطلب، ولم يبقَ معلّقاً على حسابك.', en: 'Request canceled. Nothing is pending on your account.' },
  admin_plan_set: { ar: 'تم تحديث خطة المستخدم.', en: 'The user\'s plan was updated.' },
  admin_user_suspended: { ar: 'تم إيقاف الحساب، ورموزه توقفت.', en: 'Account suspended, and its codes stopped.' },
  admin_user_activated: { ar: 'تم تنشيط الحساب.', en: 'Account reactivated.' },
  admin_request_approved: { ar: 'تمت الموافقة وتفعيل الخطة.', en: 'Approved, and the plan is active.' },
  admin_request_rejected: { ar: 'تم رفض الطلب.', en: 'Request declined.' },
  admin_password_reset: { ar: 'أُنشئ رابط إعادة تعيين. تجده في صندوق البريد.', en: 'A reset link was created. It is in the outbox.' },
  setup_done: { ar: 'تم إنشاء حساب الإدارة. سجّل الدخول.', en: 'The admin account is created. Sign in.' },
  email_verified: { ar: 'تم تأكيد بريدك. الحساب مكتمل الآن.', en: 'Email confirmed. Your account is complete.' },
  code_sent: { ar: 'أرسلنا كوداً جديداً إلى بريدك.', en: 'A new code is on its way to your email.' },
  google_ok: { ar: 'تم الدخول بحساب جوجل.', en: 'Signed in with Google.' },
  report_actioned: { ar: 'تم إيقاف الرمز بعد البلاغ.', en: 'The reported code was taken down.' },
  report_dismissed: { ar: 'تم رفض البلاغ.', en: 'Report dismissed.' },
  block_added: { ar: 'أُضيف النمط إلى قائمة الحجب.', en: 'Pattern added to the blocklist.' },
  block_removed: { ar: 'رُفع الحجب عن النمط.', en: 'Pattern removed from the blocklist.' },
  content_saved: { ar: 'حُفظ المحتوى.', en: 'Content saved.' },
  plan_saved: { ar: 'حُفظت الخطة.', en: 'Plan saved.' },
  lock_lifted: { ar: 'رُفع الإيقاف، والرمز عاد منشوراً.', en: 'The stop was lifted and the code is published again.' },
  lock_lifted_paused: { ar: 'رُفع الإيقاف، والرمز بقي موقوفاً بسبب الخطة أو حالة الحساب.', en: 'The stop was lifted; the code stays paused by its plan or account state.' },
};

const FLASH_ERR = {
  invalid_credentials: { ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', en: 'That email and password do not match.' },
  invalid_email: { ar: 'صيغة البريد الإلكتروني غير صحيحة.', en: 'That email address is not valid.' },
  email_taken: { ar: 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول.', en: 'That email is already registered. Try signing in.' },
  email_rate_limited: { ar: 'محاولات كثيرة على هذا البريد. انتظر ساعة ثم جرّب مرة أخرى.', en: 'Too many attempts on this email. Wait an hour and try again.' },
  weak_password: { ar: 'كلمة المرور قصيرة: ٨ أحرف على الأقل.', en: 'Password too short: eight characters at least.' },
  password_mismatch: { ar: 'كلمتا المرور غير متطابقتين.', en: 'The two passwords do not match.' },
  limit: { ar: 'وصلت إلى حد خطتك. احذف رمزاً أو اطلب الترقية.', en: 'You have reached your plan limit. Delete a code or request an upgrade.' },
  not_found: { ar: 'العنصر المطلوب غير موجود.', en: 'That item was not found.' },
  invalid_token: { ar: 'الرابط غير صالح أو منتهي الصلاحية.', en: 'That link is invalid or has expired.' },
  suspended: { ar: 'هذا الحساب موقوف. تواصل مع الإدارة.', en: 'This account is suspended. Contact support.' },
  rate_limited: { ar: 'محاولات كثيرة في وقت قصير. انتظر قليلاً ثم أعد المحاولة.', en: 'Too many attempts in a short time. Wait a moment and try again.' },
  downgrade_unavailable: { ar: 'التخفيض الذاتي متاح لأصحاب الخطة الاحترافية. لتغيير خطتك، أرسل طلباً من النموذج في هذه الصفحة.', en: 'Self-service downgrade is for Pro accounts. To change your plan, send a request from the form on this page.' },
  same_password: { ar: 'كلمة المرور الجديدة مطابقة للحالية.', en: 'The new password is the same as the current one.' },
  bad_request: { ar: 'الطلب غير مكتمل.', en: 'The request was incomplete.' },
  setup_closed: { ar: 'الإعداد تم بالفعل. سجّل الدخول.', en: 'Setup is already done. Sign in.' },
  verify_required: { ar: 'أكّد بريدك أولاً لإكمال الحساب.', en: 'Confirm your email first to finish the account.' },
  google_unavailable: { ar: 'دخول جوجل غير مُفعّل في هذه النسخة.', en: 'Google sign-in is not enabled in this release.' },
  google_cancelled: { ar: 'أُلغيت محاولة الدخول بجوجل.', en: 'Google sign-in was cancelled.' },
  report_note_required: { ar: 'رفض البلاغ يحتاج سبباً مكتوباً.', en: 'Dismissing a report needs a written reason.' },
  block_invalid: { ar: 'النمط غير صالح: المضيف يحتاج نقطة على الأقل، وبداية العنوان تبدأ بـ http.', en: 'That pattern is not valid: a host needs at least one dot, and a URL prefix starts with http.' },
  unlock_reason_required: { ar: 'رفع الإيقاف يحتاج سبباً مكتوباً.', en: 'Lifting a stop needs a written reason.' },
  not_locked: { ar: 'هذا الرمز ليس موقوفاً بقرار إداري.', en: 'This code is not under an operator decision.' },
  invalid_text: { ar: 'النص غير صالح: املأ لغة واحدة على الأقل.', en: 'That text is not valid: fill in at least one language.' },
  invalid_url: { ar: 'الرابط غير صالح: مسار داخلي يبدأ بشرطة مائلة واحدة.', en: 'That link is not valid: an internal path starts with a single slash.' },
  signup_closed: { ar: 'التسجيل مغلق حالياً.', en: 'Registration is closed right now.' },
  photos_paid: { ar: 'الصور في الخطط المدفوعة: لم يُحفظ التغيير. أزل الصورة أو ارقِ خطتك من صفحة الأسعار.', en: 'Photos are a paid feature, so nothing was saved. Remove the image or upgrade from the pricing page.' },
};

export function flashBlock(ctx) {
  const ok = ctx.url.searchParams.get('m');
  const err = ctx.url.searchParams.get('e');
  // رسالة لمرة واحدة: تُخزَّن في كوكي قصير عند التحويل، وتُعرض مرة واحدة ثم
  // يُمحى الكوكي في نفس الرد. الرسالة في العنوان تبقى بعد إعادة التحميل،
  // ورسالة داخل النموذج تبقى بعد إعادة الإرسال — وهذا ما جعل الشريط الأحمر
  // يظهر دائماً في صفحة التعديل.
  const flash = String((ctx.cookies && ctx.cookies.flash) || '');
  const flashKind = flash.startsWith('m:') ? 'm' : (flash.startsWith('e:') ? 'e' : '');
  const flashKey = flashKind ? flash.slice(2) : '';
  if (flashKind) ctx.flashConsumed = true;
  const parts = [];
  const message = (table, key) => (table[key] ? pick(ctx.lang, table[key].ar, table[key].en) : '');
  const okText = (ok ? message(FLASH_OK, ok) : '') || (flashKind === 'm' ? message(FLASH_OK, flashKey) : '');
  const errText = (err ? message(FLASH_ERR, err) : '') || (flashKind === 'e' ? message(FLASH_ERR, flashKey) : '');
  if (okText) parts.push(h`<div class="alert alert-ok" role="status">${okText}</div>`);
  if (errText) parts.push(h`<div class="alert alert-err" role="alert">${errText}</div>`);
  return raw(parts.join(''));
}

export function csrfInput(ctx) {
  return raw(`<input type="hidden" name="csrf" value="${esc(ctx.csrf)}">`);
}

export function planBadge(planKey, planName) {
  const cls = planKey === 'pro' ? 'badge badge-pro' : 'badge badge-free';
  return raw(`<span class="${cls}">${esc(planName)}</span>`);
}

// شارة الحالة بلغة الصفحة: عمود إنجليزي لا يحمل كلمة عربية واحدة.
export function statusBadge(status, lang = 'ar') {
  const active = status === 'active';
  const label = active
    ? pick(lang, 'نشط', 'Active')
    : pick(lang, 'موقوف', 'Suspended');
  return raw(`<span class="badge ${active ? 'badge-ok' : 'badge-warn'}">${esc(label)}</span>`);
}

export function deviceLabel(ua = '') {
  if (!ua) return 'غير معروف';
  const devices = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Windows', 'Windows'], ['Macintosh', 'Mac'], ['Linux', 'Linux']];
  const browsers = [['Edg', 'Edge'], ['OPR', 'Opera'], ['Chrome', 'Chrome'], ['Safari', 'Safari'], ['Firefox', 'Firefox']];
  let device = 'جهاز آخر';
  for (const [needle, label] of devices) if (ua.includes(needle)) { device = label; break; }
  let browser = '';
  for (const [needle, label] of browsers) if (ua.includes(needle)) { browser = label; break; }
  return browser ? `${device} · ${browser}` : device;
}

function header(ctx, active) {
  const user = ctx.user;
  // الهيكل يتبع لغة الصفحة لا لغة ثابتة: كان الترويس والتذييل عربيين على
  // الصفحات الإنجليزية، فيقرأ الزائر «لوحتي / خروج» في منتصف صفحة إنجليزية.
  const t = makeT(ctx.lang === 'en' ? 'en' : 'ar');
  let nav;
  let actions;
  if (user) {
    // روابط اللوحة تبقى في لغة الصفحة: من /en/account كان «لوحتي» يهبط على /app
    // عربياً، فيخرج العميل الإنجليزي من لغته بضغطة واحدة.
    const to = (path) => (ctx.lang === 'en' ? `/en${path}` : path);
    const links = [[to('/app'), t('nav.dashboard'), 'dashboard'], [to('/billing'), t('nav.plan'), 'billing'], [to('/account'), t('nav.account'), 'account']];
    if (user.is_admin) links.push([to('/admin'), t('nav.admin'), 'admin']);
    nav = raw(links.map(([href, label, key]) =>
      `<a class="nav-link${active === key ? ' is-active' : ''}" href="${href}">${esc(label)}</a>`).join(''));
    actions = raw(`<form class="inline-form" method="post" action="/logout">${csrfInput(ctx)}<button class="btn btn-ghost" type="submit">${esc(t('nav.logout'))}</button></form>`);
    // زر الخروج في .header-actions زر شفاف، وقاعدة @media 860 تخفيه على الجوال،
    // فكان العميل على الهاتف لا يجد مخرجاً من جلسته. نسخة ثانية داخل القائمة
    // نفسها، تظهر فقط حيث تُفتح القائمة، ولا تغيّر شكل سطح المكتب.
    nav = raw(`${links.map(([href, label, key]) =>
      `<a class="nav-link${active === key ? ' is-active' : ''}" href="${href}">${esc(label)}</a>`).join('')}<form class="inline-form nav-logout" method="post" action="/logout">${csrfInput(ctx)}<button class="btn btn-ghost" type="submit">${esc(t('nav.logout'))}</button></form>`);
  } else {
    const to = (path) => (ctx.lang === 'en' ? `/en${path}` : path);
    nav = raw(`<a class="nav-link" href="${to('/')}#features">${esc(t('nav.features'))}</a><a class="nav-link" href="${to('/pricing')}">${esc(t('nav.pricing'))}</a><a class="nav-link" href="${to('/faq')}">${esc(t('nav.faq'))}</a>`);
    actions = raw(`<a class="btn btn-ghost" href="${to('/login')}">${esc(t('nav.login'))}</a><a class="btn btn-primary" href="${to('/signup')}">${esc(t('home.ctaStart'))}</a>`);
  }
  // مبدّل اللغة في الهيكل المشترك: يظهر على كل لوحة بالبناء، لا بإضافته سبع
  // مرات. الوجهة هي نفس الصفحة باللغة الأخرى، مع بقاء معاملات العنوان.
  const otherLang = ctx.lang === 'en' ? 'ar' : 'en';
  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const query = ctx.url?.search || '';
  // الاختيار يُحفظ: الرابط يحمل ?lang= فيحسم اللغة في كل صفحة تالية.
  const base = ctx.lang === 'en' ? here : `/en${here}`;
  const switchHref = `${base}${query ? `${query}&` : '?'}lang=${otherLang}`;
  // اسم اللغة الأخرى بلغتها، لكن على الصفحة الإنجليزية نكتبه بالإنجليزية
  // حتى لا يبقى حرف عربي في واجهة إنجليزية.
  const switchLabel = ctx.lang === 'en' ? 'Arabic' : 'English';
  // العنصر الحاضن يحمل الاسم الدلالي lang-switch، والزر داخله. الحاضن يجعل
  // وجود المبدّل قابلاً للفحص بـ class="lang-switch" دون أن يتغيّر شكل الزر.
  const langSwitch = `<span class="lang-switch"><a class="btn btn-ghost btn-sm" href="${esc(switchHref)}" hreflang="${otherLang}" lang="${otherLang}" rel="alternate">${switchLabel}</a></span>`;

  return h`<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="/" aria-label="${esc(makeT(ctx.lang === 'en' ? 'en' : 'ar')('nav.home'))}">
      <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" role="img"><rect x="2" y="2" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="15" y="2" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="2" y="15" width="7" height="7" rx="1.5" fill="currentColor"/><rect x="15" y="15" width="3" height="3" fill="currentColor"/><rect x="19" y="19" width="3" height="3" fill="currentColor"/></svg></span>
      <span class="brand-name">${ctx.lang === 'en' ? (ctx.site.nameEn || ctx.site.name) : ctx.site.name}</span>
    </a>
    <button class="nav-toggle" type="button" data-nav-toggle aria-expanded="false" aria-controls="siteNav" aria-label="${esc(makeT(ctx.lang === 'en' ? 'en' : 'ar')('nav.menu'))}">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>
    </button>
    <nav class="site-nav" id="siteNav" aria-label="${esc(t('nav.main'))}">${nav}</nav>
    <div class="header-actions">${raw(langSwitch)}${actions}</div>
  </div>
</header>`;
}

function footer(ctx) {
  const year = new Date().getUTCFullYear();
  const en = ctx.lang === 'en';
  // التذييل كان عربياً بالكامل حتى على الصفحات الإنجليزية. صار يتبع لغة الصفحة،
  // وروابطه تشير إلى المسار نفسه في تلك اللغة.
  const L = (ar, english) => (en ? english : ar);
  const at = (path) => (en ? `/en${path === '/' ? '/' : path}` : path);
  return h`<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <div class="brand-name">${ctx.lang === 'en' ? (ctx.site.nameEn || ctx.site.name) : ctx.site.name}</div>
      <p class="muted small">${en ? 'Dynamic QR codes with scan analytics' : ctx.site.tagline}</p>
    </div>
    <div>
      <h2 class="footer-title">${L('الخدمة', 'Service')}</h2>
      <ul class="footer-links">
        <li><a href="${at('/')}#features">${L('المزايا', 'Features')}</a></li>
        <li><a href="${at('/pricing')}">${L('الأسعار', 'Pricing')}</a></li>
        <li><a href="${at('/')}#how">${L('كيف يعمل', 'How it works')}</a></li>
        <li><a href="${at('/faq')}">${L('الأسئلة الشائعة', 'Questions')}</a></li>
      </ul>
    </div>
    <div>
      <h2 class="footer-title">${L('الحساب', 'Account')}</h2>
      <ul class="footer-links">
        ${ctx.user
          ? raw(`<li><a href="${at('/app')}">${L('لوحة التحكم', 'Dashboard')}</a></li>
        <li><a href="${at('/account')}">${L('الحساب', 'Account')}</a></li>`)
          : raw(`<li><a href="${at('/signup')}">${L('حساب جديد', 'Create an account')}</a></li>
        <li><a href="${at('/login')}">${L('تسجيل الدخول', 'Sign in')}</a></li>
        <li><a href="${at('/forgot')}">${L('نسيت كلمة المرور', 'Forgot your password')}</a></li>`)}
      </ul>
    </div>
    <div>
      <h2 class="footer-title">${L('قانوني', 'Legal')}</h2>
      <ul class="footer-links">
        <li><a href="${at('/terms')}">${L('شروط الاستخدام', 'Terms of use')}</a></li>
        <li><a href="${at('/privacy')}">${L('الخصوصية', 'Privacy')}</a></li>
        <li><a href="${at('/acceptable-use')}">${L('الاستخدام المقبول', 'Acceptable use')}</a></li>
        <li><a href="${at('/abuse')}">${L('الإبلاغ عن إساءة', 'Report abuse')}</a></li>
      </ul>
    </div>
  </div>
  <div class="container footer-bottom">
    <span class="muted small">${L(`© ${year} ${ctx.site.name}. الخدمة تعمل على بنية استضافة خارجية، وبياناتك محفوظة في قاعدة الخدمة.`, `© ${year} Ramz. The service runs on third-party infrastructure, and your data is held in the service database.`)}</span>
  </div>
</footer>`;
}


/**
 * مسار داخلي بلغة الصفحة: الصفحة العربية على الجذر، والإنجليزية تحت /en.
 * كل نموذج أو تحويل ينشأ على صفحة مُعرَّبة يمرّ من هنا، فلا يعود المستخدم
 * إلى لغة أخرى بعد إرسال نموذج.
 */
export function lp(ctx, path) {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return ctx && ctx.lang === 'en' ? `/en${clean}` : clean;
}

// كيان الموقع في الرأس المشترك: من نحن وأي موقع هذا، بلا sameAs إلى حسابات
// لا نملكها. يُقرأ في كل صفحة، فيربط الـFAQ والتطبيق بكيان واحد.
function siteEntities(ctx) {
  const brand = ctx.lang === 'en' ? (ctx.site.nameEn || ctx.site.name) : ctx.site.name;
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${ctx.base}/#organization`,
        name: brand,
        alternateName: ctx.lang === 'en' ? ctx.site.name : (ctx.site.nameEn || ctx.site.name),
        url: `${ctx.base}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${ctx.base}/assets/og.png`,
          width: 1200,
          height: 630,
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${ctx.base}/#website`,
        name: brand,
        url: `${ctx.base}${ctx.lang === 'en' ? '/en/' : '/'}`,
        inLanguage: ctx.lang === 'en' ? 'en' : 'ar',
        publisher: { '@id': `${ctx.base}/#organization` },
      },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(graph).replace(/</g, '\\u003c')}</script>`;
}

export function page(ctx, options) {
  const {
    title = '',
    description = '',
    body = '',
    active = '',
    noindex = ctx.noindex === true,
    canonicalPath = null,
    headExtra = '',
    ogType = 'website',
    bodyClass = '',
  } = options;

  // اسم الموقع في العنوان يتبع لغة الصفحة: «Pricing | رمز» كان يخلط لغتين.
  const brand = ctx.lang === 'en' ? (ctx.site.nameEn || ctx.site.name) : ctx.site.name;
  const brandLine = ctx.lang === 'en' ? 'Dynamic QR codes with scan analytics' : ctx.site.tagline;
  const fullTitle = title ? `${title} | ${brand}` : `${brand} — ${brandLine}`;
  // العنوان القانوني بلغة الصفحة نفسها، لا بالعربية دائماً: صفحة إنجليزية
  // تشير إلى نفسها لا إلى نسختها العربية.
  let path = canonicalPath === null ? (ctx.path || ctx.url.pathname) : canonicalPath;
  // langBase يحمل البادئة، فمسار يبدأ بها أيضاً يعطي /en/en/... — وهذا ما كان
  // في صفحات الإدارة. تُزال البادئة مرة واحدة هنا.
  if (ctx.locale === 'en' && path.startsWith('/en/')) path = path.slice(3);
  else if (ctx.locale === 'en' && path === '/en') path = '/';
  const canonical = (ctx.langBase || ctx.base) + path;
  const arabicUrl = `${ctx.base}${path}`;
  const englishUrl = `${ctx.base}/en${path}`;
  const robots = noindex ? 'noindex, nofollow' : 'index, follow';

  const rendered = `<!doctype html>
<html lang="${ctx.lang === 'en' ? 'en' : 'ar'}" dir="${ctx.lang === 'en' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="ar" href="${esc(arabicUrl)}">
<link rel="alternate" hreflang="en" href="${esc(englishUrl)}">
<link rel="alternate" hreflang="x-default" href="${esc(arabicUrl)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:site_name" content="${esc(ctx.lang === 'en' ? 'Ramz' : ctx.site.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ctx.base)}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="ar_SA">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(ctx.base)}/assets/og.png">
<meta name="theme-color" content="#0f766e">
<link rel="icon" href="/assets/favicon.png?v=${ASSET_VERSION}" type="image/png">
<link rel="apple-touch-icon" href="/assets/favicon.png?v=${ASSET_VERSION}">
<link rel="preload" href="/assets/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2?v=${ASSET_VERSION}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=${ASSET_VERSION}">
${siteEntities(ctx)}
${headExtra}
</head>
<body class="${esc(bodyClass)}">
<a class="skip-link" href="#main">${esc(makeT(ctx.lang === 'en' ? 'en' : 'ar')('a11y.skip'))}</a>
${header(ctx, active)}
<main id="main">
<div class="container flash-slot">${flashBlock(ctx)}</div>
${body}
</main>
${footer(ctx)}
<script src="/assets/app.js?v=${ASSET_VERSION}" defer></script>
</body>
</html>`;

  // على الصفحة الإنجليزية، كل نموذج يرسل إلى مساره الإنجليزي: لا يعود
  // المستخدم إلى العربية بعد إرسال نموذج الدخول أو التسجيل.
  if (ctx.lang !== 'en') return rendered;
  // روابط اللوحة الداخلية تُبادَل إلى الشجرة الإنجليزية في صفحة إنجليزية: نقطة
  // واحدة بدل تتبّع كل رابط في كل صفحة، فلا يهبط العميل على واجهة عربية.
  return rendered
    .replace(/action="\/(?!\/|en\/)/g, 'action="/en/')
    // مبدّل اللغة يبقى خارج القاعدة: رابطه يحمل ?lang= ويقود إلى الشجرة الأخرى
    // عمداً، فلا يُبادَل إلى /en/account.
    .replace(/href="\/(app|billing|account|admin)([^"]*)"/g, (whole, seg, rest) =>
      (rest.includes('lang=') ? whole : `href="/en/${seg}${rest}"`));
}

// عناوين صفحات الخطأ بلغتين: لا عنوان عربي فوق نص إنجليزي.
export const ERROR_TITLES = {
  code_not_found: { ar: 'الرمز غير موجود', en: 'Code not found' },
  account_suspended: { ar: 'الحساب موقوف', en: 'Account suspended' },
  invalid_link: { ar: 'رابط غير صالح', en: 'Invalid link' },
  user_not_found: { ar: 'المستخدم غير موجود', en: 'User not found' },
  file_not_found: { ar: 'الملف غير موجود', en: 'File not found' },
  request_refused: { ar: 'الطلب مرفوض', en: 'Request refused' },
  signup_closed: { ar: 'التسجيل مغلق في هذه النسخة', en: 'Registration is closed in this release' },
  admin_only: { ar: 'الإدارة فقط', en: 'Admins only' },
  method_not_allowed: { ar: 'طريقة غير مسموحة', en: 'Method not allowed' },
  page_not_found: { ar: 'الصفحة غير موجودة', en: 'Page not found' },
  plan_not_found: { ar: 'الخطة غير موجودة', en: 'Plan not found' },
  report_not_found: { ar: 'البلاغ غير موجود', en: 'Report not found' },
  design_invalid: { ar: 'التصميم مرفوض', en: 'Design refused' },
};

export function errorPage(ctx, status, title, extra = {}) {
  // نصوص صفحة الخطأ بلغتين، لأن صفحة 404 تُقرأ أيضاً في الموقع الإنجليزي.
  const messages = {
    400: { ar: 'الطلب غير مكتمل أو غير صالح.', en: 'The request is incomplete or not valid.' },
    403: { ar: 'انتهت صلاحية النموذج أو أن الطلب غير مصرّح به. أعد تحميل الصفحة وحاول مرة أخرى.', en: 'The form expired or the request is not allowed. Reload the page and try again.' },
    404: { ar: 'الرابط الذي فتحته غير موجود. ربما حُذف الرمز أو تغيّر عنوانه.', en: 'That page does not exist. The code may have been deleted or its address changed.' },
    405: { ar: 'هذه الطريقة غير مدعومة على هذا الرابط.', en: 'That method is not supported on this address.' },
    413: { ar: 'الطلب كبير جداً.', en: 'The request is too large.' },
    429: { ar: 'محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.', en: 'Too many attempts in a short time. Wait a minute and try again.' },
    500: { ar: 'حدث خطأ غير متوقع. إعادة المحاولة قد تنجح.', en: 'Something went wrong. Trying again may work.' },
  };
  const entry = messages[status];
  // الرسالة العامة تُقال حين لا يوجد سبب محدد. كل رفض يعرف سببه، فيقولها.
  const detail = extra.message
    ? pick(ctx.lang, extra.message.ar || '', extra.message.en || '')
    : (entry ? pick(ctx.lang, entry.ar, entry.en) : pick(ctx.lang, 'حدث خطأ.', 'Something went wrong.'));
  // العنوان: مفتاح من الجدول، أو زوج {ar,en} جاهز، أو نص بلا حروف عربية.
  const headingEntry = ERROR_TITLES[title];
  const heading = headingEntry
    ? pick(ctx.lang, headingEntry.ar, headingEntry.en)
    : (title && typeof title === 'object' && (title.ar || title.en)
      ? pick(ctx.lang, title.ar, title.en)
      : (typeof title === 'string' && !title.match(/[\u0600-\u06FF]/)
        ? title
        : pick(ctx.lang, 'حدث خطأ', 'Something went wrong')));
  const body = h`<section class="section">
  <div class="container narrow center">
    <p class="error-code">${status}</p>
    <h1>${heading}</h1>
    <p class="muted">${detail}</p>
    ${extra.contact ? h`<p class="mt-16"><a class="btn btn-outline" href="${esc(extra.contact.url)}" target="_blank" rel="noopener">${esc(extra.contact.label)}</a></p>` : ''}
    <p class="mt-24"><a class="btn btn-primary" href="${ctx.lang === 'en' ? '/en/' : '/'}">${esc(pick(ctx.lang, 'العودة للرئيسية', 'Back to the home page'))}</a></p>
  </div>
</section>`;
  // العنوان المرئي هو نفسه عنوان التبويب: تمرير المفتاح الخام كان يطبع
  // "admin_only | رمز" في تبويب المتصفح.
  return page(ctx, { title: heading, description: detail, body, noindex: true, canonicalPath: ctx.url.pathname });
}
