// نقطة الدخول: الموجّه، الوسيط (الجلسة، CSRF، الرؤوس الأمنية)، وكل المعالجات.
//
// Cloudflare Workers: لا خادم ولا عملية خلفية. كل طلب يمر من هنا، والبيانات في D1،
// والجلسات في KV، والصور في R2.

import * as db from './lib/db.js';
import * as auth from './lib/auth.js';
import { PAYMENTS_ENABLED } from './lib/payments.js';
import { POLICY, graceEndIso, graceAvailable, graceActive } from './lib/policy.js';
import { planRequestMessage, messagingUrl } from './lib/upgrade.js';
import { toCsv, readCodeRows } from './lib/csv.js';
import { SITE, plan, planLimit, PLAN_ORDER, ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from './lib/config.js';
import * as types from './lib/types.js';
import { qrPng, qrSvg } from './lib/qr.js';
import { designFor } from './lib/design.js';
import { CONTENT_UPDATED } from './lib/build.js';
import { DESIGN_SIZES, DEFAULT_DESIGN_SIZE, designProblem, normalizeDesign, printSizeCm } from './lib/design.js';
import { errorPage, esc } from './lib/html.js';
import * as publicViews from './views/public.js';
import * as appViews from './views/app.js';
import * as adminViews from './views/admin.js';
import * as pageViews from './views/pages.js';
import * as contentLib from './lib/content.js';
import * as i18n from './lib/i18n.js';
import * as adminContentView from './views/admin-content.js';
import { CONTENT_KEYS } from './lib/content-keys.js';
import { lp } from './lib/html.js';
import { bilingualProblem } from './lib/i18n.js';
import * as authViews from './views/auth.js';
import * as google from './lib/google.js';
import * as emailCode from './lib/emailcode.js';
import { mailConfigured } from './lib/mail.js';
import { sendEmail } from './lib/mail.js';
import { contactPath, DEFAULT_CONTACT_LABELS as contactPathLabels } from './lib/contact.js';
import { loadPlans, currentOrder, invalidatePlans, planScans } from './lib/plans.js';
import * as legalViews from './views/legal.js';
import * as abuseViews from './views/abuse.js';
import { planBuilder } from './views/plan-builder.js';
import { quoteCombo, validateCombo, planLimits as planLimitsOf, ITEMS, COMBO_CAPS } from './lib/plan-quote.js';
import { runMaintenance } from './lib/maintenance.js';
import {
  REPORT_CATEGORIES, REPORT_CATEGORY_KEYS, BLOCK_KIND_KEYS, newRef, newActionRef, slugCandidate,
  normalizePattern, findBlock, collectUrls, categoryLabel,
} from './lib/abuse.js';

// ---------------------------------------------------------------- استجابات

const NO_STORE = { 'cache-control': 'no-store' };

function html(body, status = 200, extra = {}) {
  return new Response(String(body), {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', ...NO_STORE, ...extra },
  });
}

function text(body, status = 200, extra = {}) {
  return new Response(String(body), {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE, ...extra },
  });
}

function redirect(location, status = 303, extra = {}) {
  return new Response(null, { status, headers: { location, ...NO_STORE, ...extra } });
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...NO_STORE },
  });
}

const SECURITY_HEADERS = {
  // HSTS: المتصفح لا يعود إلى http لهذا النطاق بعد أول زيارة https، ويشمل
  // النطاقات الفرعية. سنة واحدة، بلا preload (يُطلب من قائمة المتصفحات لاحقاً).
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'geolocation=(), microphone=(), camera=(), interest-cohort=()',
  'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self'",
    "script-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join('; '),
};

// ---------------------------------------------------------------- الموجّه

const ROUTES = [];

function route(method, pattern, handler) {
  ROUTES.push({ method, pattern, handler });
}

const get = (pattern, handler) => route('GET', pattern, handler);
const post = (pattern, handler) => route('POST', pattern, handler);

function matchRoute(method, path) {
  const allowed = new Set();
  for (const entry of ROUTES) {
    const found = entry.pattern.exec(path);
    if (!found) continue;
    if (entry.method !== method && !(method === 'HEAD' && entry.method === 'GET')) {
      allowed.add(entry.method);
      continue;
    }
    return { handler: entry.handler, params: found.slice(1) };
  }
  return { handler: null, params: {}, allowed: [...allowed] };
}

// ---------------------------------------------------------------- السياق

async function readForm(request) {
  const contentType = request.headers.get('content-type') || '';
  const fields = {};
  const files = {};
  if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
    const form = await request.formData();
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') {
        if (!(key in fields)) fields[key] = value;
      } else if (value && typeof value === 'object' && 'size' in value) {
        if (value.size > 0) files[key] = value;
      }
    }
  }
  return { fields, files };
}

// اللغات: الجذر عربي، و/en/ إنجليزي، و/ar/ شكل قديم يُحوَّل إلى الجذر كي لا
// تتكرر الصفحة نفسها بعنوانين. البادئة تُنزع قبل المطابقة، فكل مسار يعمل
// تحت اللغتين بلا استثناء — والرابط القصير /r/<slug> لا يعتمد عليها أبداً.
const LANG_PREFIX = /^\/(en|ar)(?=\/|$)/;

function stripLang(pathname) {
  const found = LANG_PREFIX.exec(pathname);
  if (!found) return { lang: 'ar', path: pathname, explicit: false };
  const rest = pathname.slice(found[0].length) || '/';
  return { lang: found[1], path: rest.startsWith('/') ? rest : `/${rest}`, explicit: true };
}

// تحويل يحافظ على لغة الصفحة التي أرسل منها المستخدم النموذج.
function rl(ctx, path) {
  return redirect(lp(ctx, path));
}

// لغة مختارة محفوظة: تُحفظ في كوكي فتحسم اللغة قبل لغة المتصفح، فالمستخدم
// الذي اختار الإنجليزية لا يعود إلى العربية عند أول نقرة.
const LANG_COOKIE = 'lang';
const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// المسارات التي تُعرض بلغة: التوجيه بينها وبين نسختها المترجمة آمن.
// مسارات الرموز والوسائط لا تُمسّ، فحمولة QR ووجهة الرمز لا تتغير بلغة الزائر.
const LOCALIZABLE = /^\/(?:$|pricing\/?$|login\/?$|signup\/?$|forgot\/?$|verify\/?$|reset\/|app(?:\/|$)|billing\/?$|account\/?$|admin(?:\/|$)|abuse\/?$|privacy\/?$|terms\/?$|acceptable-use\/?$)/;

function langCookie(value) {
  return `${LANG_COOKIE}=${value}; Path=/; Max-Age=${LANG_COOKIE_MAX_AGE}; SameSite=Lax`;
}

async function buildContext(request, env, url) {
  const cookies = auth.parseCookies(request.headers.get('cookie'));
  const { lang, path, explicit: langExplicit } = stripLang(url.pathname);
  const ctx = {
    request,
    env,
    url,
    site: SITE,
    lang,
    // اسم اللغة كما تتوقعه واجهات الواجهة الجديدة
    locale: lang,
    // مترجم الكتالوج: تستخدمه واجهات الواجهة الجديدة بلا وسيط
    t: i18n.makeT(lang),
    langExplicit,
    // اللغة المختارة المحفوظة، تُقرأ حين لا يحمل العنوان بادئة لغة.
    storedLang: cookies[LANG_COOKIE] === 'en' ? 'en' : (cookies[LANG_COOKIE] === 'ar' ? 'ar' : ''),
    path,
    // base: أصل الموقع بلا بادئة لغة. تُبنى به الروابط القصيرة وحمولة QR
    // وروابط الاسترجاع، فلا تحمل لغة أبداً.
    base: (env.APP_BASE_URL || url.origin).replace(/\/$/, ''),
    cookies,
    // رمز CSRF يُولَّد هنا إن لم يكن هناك كوكي، ويُرسَل في النموذج والكوكي معاً.
    // سابقاً كان النموذج يحمل قيمة فارغة في أول زيارة، فيُرفض أول إرسال بـ403
    // ثم ينجح الثاني — وهو أسوأ ما يصادف زائراً جديداً في التسجيل.
    // langBase: أصل الصفحة بلغتها، لوسوم canonical وhreflang وخريطة الموقع.
    langBase: '',
    csrf: cookies[auth.CSRF_COOKIE] || auth.randomToken(24),
    csrfIsNew: !cookies[auth.CSRF_COOKIE],
    user: null,
    session: null,
    form: { fields: {}, files: {} },
    ip: request.headers.get('cf-connecting-ip') || '',
  };

  // مسار التواصل: يُقرأ من الإعدادات مرة واحدة لكل طلب، وتقرأه الواجهات من ctx
  // بلا await، فلا تنتقل عدم التزامن إلى سبع دوال عرض.
  ctx.contact = await contactPath(ctx);
  // الخطط من الجدول مرة لكل عزل، فتقرأ الواجهات المتزامنة الأسعار والحدود
  // الحقيقية بلا await في منتصف الرسم.
  await loadPlans(env, db.listPlans);

  const token = cookies[auth.SESSION_COOKIE];
  if (token) {
    // قراءة واحدة: الجلسة وصاحبها. كانتا قراءتين على كل طلب مسجَّل.
    const row = await db.getSessionUser(env, await auth.sessionTokenHash(token));
    if (row) {
      const now = db.nowIso();
      const seen = row.session_last_seen_at || row.session_created_at;
      const idleCutoff = db.isoIn({ days: -auth.SESSION_IDLE_DAYS });
      if (row.session_expires_at > now && seen > idleCutoff) {
        ctx.user = row;
        ctx.session = {
          token_hash: row.session_token_hash,
          expires_at: row.session_expires_at,
          last_seen_at: seen,
        };
        // آخر نشاط يُحدَّث بساعة كأقصى تردد: قراءة واحدة لكل طلب، وكتابة في
        // الساعة مرة على الأكثر لكل جلسة نشطة.
        if (seen < db.isoIn({ minutes: -60 })) await db.touchSession(env, row.session_token_hash, now);
      } else {
        // منتهية أو خاملة: تُحذف الآن، فلا تبقى صفوف ميتة في الجدول.
        await db.deleteSessionRow(env, row.session_token_hash);
      }
    }
  }
  ctx.langBase = lang === 'en' ? `${ctx.base}/en` : ctx.base;
  return ctx;
}

// الرؤوس تُضاف في مكانها كي تبقى كوكيز متعددة (الجلسة و CSRF) سليمة.
function applyCookies(ctx, response) {
  if (ctx.flashConsumed) {
    // الرسالة عُرضت في هذا الرد: يُمحى الكوكي الآن، فتحديث الصفحة لا يعيدها.
    response.headers.append('set-cookie', auth.cookie('flash', '', { httpOnly: true, maxAge: 0 }));
  }
  if (ctx.csrfIsNew) {
    response.headers.append('set-cookie', auth.cookie(auth.CSRF_COOKIE, ctx.csrf, { httpOnly: true }));
  }
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    // صفحات الرموز المستضافة وحدها يجوز تضمينها، ومن أصلنا نفسه فقط: معاينتها
    // في /app/codes/:id/edit إطار لنفس الأصل. وبقية الموقع تبقى frame-ancestors 'none'.
    // الإطار مسموح لحالة واحدة فقط: معاينة صاحب الرمز داخل محرره (?preview=1 وهو مسجّل
    // دخوله). كل طلب آخر — بما فيه /p/ و/en/p/ — يبقى frame-ancestors 'none'.
    const pathname = (ctx.url && ctx.url.pathname) || '';
    const ownPreview = ctx.user && ctx.url && ctx.url.searchParams.get('preview') === '1'
      && (pathname.startsWith('/p/') || pathname.startsWith('/en/p/'));
    if (name === 'content-security-policy' && ownPreview) {
      response.headers.set(name, String(value).replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
      continue;
    }
    response.headers.set(name, value);
  }
  return response;
}

// ---------------------------------------------------------------- أدوات مشتركة

// حساب أُنشئ والبريد موصول به، ولم يُثبت بريده بعد: لا يدخل لوحة التحكم
// قبل إدخال الكود. الحسابات التي سبقت الترحيل لا تُطلب منها هذه الخطوة.
function needsVerification(user) {
  return Boolean(user) && user.verification_required === 1 && user.email_verified !== 1;
}

function requireUser(ctx) {
  // زائر بلا جلسة: يُعاد إلى الدخول ومعه الصفحة التي كان فيها، فلا يضيع مساره.
  if (!ctx.user) {
    const path = `${ctx.url.pathname}${ctx.url.search}`.slice(0, 200);
    return rl(ctx, `/login?e=session_expired&next=${encodeURIComponent(path)}`);
  }
  if (ctx.user.status !== 'active') return html(errorPage(ctx, 403, 'account_suspended', { message: { ar: 'هذا الحساب موقوف، فلا تعمل رموزه ولا خدماته. راسل المشغّل للاستئناف.', en: 'This account is suspended, so its codes and services do not work. Contact the operator to appeal.' } }), 403);
  if (needsVerification(ctx.user)) return rl(ctx, '/verify?e=verify_required');
  return null;
}

function requireAdmin(ctx) {
  if (!ctx.user) return rl(ctx, '/login');
  if (needsVerification(ctx.user)) return rl(ctx, '/verify?e=verify_required');
  if (!ctx.user.is_admin) return html(errorPage(ctx, 403, 'admin_only', { message: { ar: 'هذه الصفحة للإدارة وحدها. سجّل الدخول بحساب إداري للوصول إليها.', en: 'This page is for administrators only. Sign in with an admin account to reach it.' } }), 403);
  return null;
}

async function startSession(ctx, user) {
  const token = auth.newSessionToken();
  await db.createSessionRow(ctx.env, {
    tokenHash: await auth.sessionTokenHash(token),
    userId: user.id,
    expiresAt: db.isoIn({ days: auth.SESSION_TTL_DAYS }),
    ipHash: await auth.ipHash(ctx.ip, await pepperFor(ctx)),
    userAgent: ctx.request.headers.get('user-agent') || '',
  });
  // حذف الجلسات المنتهية صار في الصيانة اليومية، لا في كل دخول.
  return token;
}

let dummyHashPromise = null;
async function dummyHash() {
  if (!dummyHashPromise) dummyHashPromise = auth.hashPassword('timing-equalizer-not-a-real-password');
  return dummyHashPromise;
}

async function pepperFor(ctx) {
  return ctx.env.APP_SECRET || db.ipPepper(ctx.env);
}

// تقييد المعدل: 600 مسحة للرمز و6,000 للحساب في الدقيقة. لا كتابة إضافية:
// عدّاد الرمز في صفه، وعدّاد الحساب مجموع رموزه في الدقيقة نفسها.
// معامل السنة: ثلاثة أشهر مجاناً (٩ أشهر بثمن ١٢).
const ANNUAL_FACTOR = 9;
const SCAN_RATE_PER_CODE = 600;
const SCAN_RATE_PER_ACCOUNT = 6000;
// انفجار /p/: 240 طلباً في 10 ثوانٍ لعنوان واحد (24 في الثانية). سكربت واحد
// يصنع آلافاً في الثانية فيُصدّ، وبثّ CGNAT لشبكة مشتركة يبقى يمرّ.
const PAGE_IP_BURST = 240;
// كوكي إثبات مشاهدة التحذير: اسم واحد ورمز بداخله.
const WARN_COOKIE = 'ramz_warn';

// مجموع دقيقة الحساب يُقرأ من D1 مرة في الدقيقة لكل عزل، لا في كل مسحة.
// القياس: كل مسحة تالية داخل الدقيقة نفسها كانت تدفع دورة D1 كاملة (60 مللي)،
// وهذا يحمي من سكربت لا من زائر — فلا يُدفع في مسار الزائر.
const minuteTotals = new Map();
async function accountMinuteTotal(ctx, userId, minute) {
  const key = `${userId}:${minute}`;
  const hit = minuteTotals.get(key);
  if (hit !== undefined) return hit;
  const total = Number(await db.accountMinuteScans(ctx.env, userId, minute)) || 0;
  if (minuteTotals.size > 5000) minuteTotals.clear();
  minuteTotals.set(key, total);
  return total;
}

async function scanRateLimited(ctx, state, code) {
  const minute = db.nowIso().slice(0, 16);
  // عدّاد دقيقة سابقة لا يحجب، فلا قراءة إضافية للحساب.
  if (state.minute_key !== minute) return false;
  const own = Number(state.minute_scans || 0);
  if (own >= SCAN_RATE_PER_CODE) return true;
  // مجموع الحساب لا يُقرأ إلا عند اقتراب هذا الرمز من نصف سقفه: تحت النصف لا
  // يمكن أن يبلغ الرمز سقفه في هذه المسحة، فالسقف محفوظ بلا استعلام. وفوقه
  // تُقرأ D1 فعلاً، فالسقف الحقيقي لا يعتمد على ذاكرة العازل وحدها.
  if (own < Math.floor(SCAN_RATE_PER_CODE / 2)) {
    console.log('account_total_read', 'skipped', code.slug, own);
    return false;
  }
  const total = await accountMinuteTotal(ctx, state.user_id, minute);
  console.log('account_total_read', 'read', code.slug, own, total);
  return Number(total) >= SCAN_RATE_PER_ACCOUNT;
}

// إشعار واحد في الشهر لصاحب الحساب عند تجاوز سقف المسحات: الرموز تعمل،
// والعدّ مستمر، والبريد يقول كيف يرفع السقف.
async function noteScanCap(ctx, code, scanCap) {
  const month = db.nowIso().slice(0, 7);
  const user = await db.getUser(ctx.env, code.user_id);
  if (!user || !user.email) return;
  if (user.scan_notice_month === month) return;
  const t = i18n.makeT('ar');
  const subject = t('scan.capMailSubject');
  const body = t('scan.capMailBody', { count: String(scanCap), url: `${ctx.base}/pricing` });
  try {
    await sendEmail(ctx.env, { to: user.email, subject, text: body });
  } catch (error) {
    // البريد ليس شرطاً لاستمرار الخدمة: يُحفظ في الطابور إن تعذّر الإرسال.
    await db.addOutbox(ctx.env, user.email, subject, body);
    console.error('scan_cap_notice_failed', code.id, error && error.message ? error.message : error);
  }
  await db.setScanNoticeMonth(ctx.env, user.id, month);
  await db.audit(ctx.env, null, 'scan_cap_notified', `user:${user.id}`, `${month} cap:${scanCap}`);
}

// صنف الجهاز والمضيف المصدر: يُحسبان مرة عند التسجيل، فيُخزَّن العدّ لا السطر.
function deviceClass(agent) {
  const ua = String(agent || '').toLowerCase();
  if (/ipad|tablet|kindle|playbook/.test(ua)) return 'tablet';
  if (/iphone|android|mobile|phone/.test(ua)) return 'mobile';
  if (!ua) return 'unknown';
  return 'desktop';
}

function refererHost(referer) {
  const raw = String(referer || '').trim();
  if (!raw) return 'direct';
  try {
    return new URL(raw).host.replace(/^www\./, '').slice(0, 60) || 'direct';
  } catch {
    return 'other';
  }
}

// هل هذه المسحة هي التي تتجاوز سقف الشهر؟ يُحسب من العدّادات المحمَّلة مع
// صف الرمز، فلا قراءة إضافية. الفحص هنا متزامن لأنه لا يمسّ قاعدة البيانات،
// والإشعار المبني عليه يُكتب قبل الرد لا بعده.
function crossesScanCap(state, scanCap) {
  if (scanCap < 0 || state.cap_hit_at) return false;
  const month = db.nowIso().slice(0, 7);
  const nextMonthCount = state.month_key === month ? Number(state.month_scans || 0) + 1 : 1;
  return nextMonthCount > scanCap;
}

// تسجيل المسحة مؤجَّل: هذا المسار الساخن ولا يجوز أن ينتظر كتابة.
async function noteScan(ctx, code, scanCap) {
  try {
    const pepper = await pepperFor(ctx);
    const agent = ctx.request.headers.get('user-agent') || '';
    const referer = ctx.request.headers.get('referer') || '';
    await db.recordScan(ctx.env, code.id, {
      ipHash: await auth.ipHash(ctx.ip, pepper),
      userAgent: agent,
      referer,
      device: deviceClass(agent),
      source: refererHost(referer),
      // سقف المسحات الشهري من خطة صاحب الرمز؛ فوقه يُعلَّم ولا يتوقف العدّ.
      scanCap,
    });
  } catch (error) {
    console.error('scan_record_failed', code.slug, error?.message || error);
  }
}

// فحص قائمة الحجب: وجهة الرابط، وكل عنوان خارجي في محتوى الصفحة المستضافة.
async function blockHitFor(ctx, code) {
  const entries = await db.listBlocklistCached(ctx.env);
  if (!entries.length) return null;
  const urls = code.type === 'link' ? [code.destination] : collectUrls(types.parseContent(code.content));
  for (const url of urls) {
    const hit = findBlock(entries, url);
    if (hit) return hit;
  }
  return null;
}

// صفحة التحذير خلف مفتاح يملكه المالك، ومتوقفة افتراضياً: لا نغيّر تجربة
// من يمسح الرمز قبل أن يقرر صاحب الخدمة أنه يريدها.
async function interstitialEnabled(ctx) {
  return (await db.getSettingCached(ctx.env, 'interstitial_enabled')) === '1';
}

async function interstitialNeeded(ctx, code) {
  // صفحة التحذير تظهر فقط لرمز عليه بلاغان معلّقان أو أكثر. العدّاد على صف الرمز
  // نفسه يُقرأ مع الصف في القراءة الواحدة، فلا استعلام إضافي في مسار الزيارة،
  // وحسم بلاغ أو رفضه يُنقص العدّاد فتعود التحويلة المباشرة تلقائياً.
  return Number(code.reports_pending || 0) >= 2;
}

// سبب عدم التوفّر كما يراه الزائر: القرار الإداري أولاً، ثم حدّ الخطة، ثم إيقاف
// صاحب الرمز. الخلط بينها كان يجعل صفحة 410 تقول "أوقف صاحب الرمز نشره" عن
// قرار لم يتخذه، فيُلام المشترك على عقوبة غيره.
function unavailableReason(code) {
  if (code.enforce_action_id) return 'enforced';
  return code.paused_reason === 'plan_limit' ? 'plan_limit' : 'disabled';
}

// قرار إداري قائم: صاحب الرمز لا ينشره ولا يعدّله. الرفع من الإدارة وحدها،
// ويُسجَّل بقرار جديد. الرسالة تقول السبب ومرجعه كي لا يبقى الإيقاف لغزاً.
function enforcementDenied(ctx, code) {
  if (!code.enforce_action_id) return null;
  const why = ctx.lang === 'en' ? (code.enforce_reason_en || '') : (code.enforce_reason_ar || '');
  const ref = code.enforce_ref ? ` (${code.enforce_ref})` : '';
  const title = { ar: 'الرمز موقوف بقرار إداري', en: 'This code is stopped by an operator decision' };
  const message = {
    ar: `لا يمكنك نشره أو تعديله من حسابك${ref}.${why ? ` السبب: ${why}.` : ''} للاستئناف راسل المشغّل من صفحة البلاغات واذكر معرّف الرمز ${code.slug}.`,
    en: `You cannot publish or edit it from your account${ref}.${why ? ` Reason: ${why}.` : ''} To appeal, contact the operator from the report page and quote the code id ${code.slug}.`,
  };
  const contact = { url: lp(ctx, `/abuse?slug=${code.slug}`), label: ctx.lang === 'en' ? 'Contact the operator' : 'راسل المشغّل' };
  return html(errorPage(ctx, 409, title, { message, contact }), 409);
}

// إشعار الإدارة بكل بلاغ فور وصوله: يُرسل بالبريد عند وصل مزوّد، ويُحفظ في
// صندوق البريد دائماً، فيبقى الأثر حتى قبل وصل المزوّد.

// حدّ محاولات لكل مسار كتابة بجلسة، ولكل مستخدم لا لكل عنوان IP: مشترك واحد
// يستطيع اليوم إغراق بريد المشغّل وكتابة D1 بلا سقف من /support و/appeal.
// النافذة قصيرة كي لا يُعاقَب مستخدم شرعي أخطأ مرتين.

// إبطال كاش الصفحات التسويقية بعد حفظ خطة أو نص: كاش بلا إبطال يعرض قراراً
// قديماً ستين ثانية، وهو عطب يُنسب إلى المنتج لا إلى الكاش.
// صفحات تُرقَّم بالاستعلام: رقم الصفحة جزء من مفتاح الكاش.
const PAGED_PATHS = new Set(['/credits']);
// مدة الكاش لكل صفحة: الافتراضي دقيقة، وrobots.txt ساعة كـsitemap.
const PAGE_CACHE_TTL = new Map([['/robots.txt', 3600]]);

async function purgeMarketingCache(ctx) {
  if (!ctx || !ctx.base) return;
  // مفتاح الكاش في الموجّه ليس العنوان نفسه بل `__page-cache` + المسار، فحذف
  // العنوان وحده لا يُبطل شيئاً — وهذا ما جعل الحفظ يظهر بعد ستين ثانية لا فوراً.
  const paths = ['/', '/pricing', '/en/', '/en/pricing', '/terms', '/privacy', '/robots.txt'];
  // /credits مرقّمة: صفحة ١ بلا استعلام، وبقية الصفحات بمفتاح يحمل رقمها.
  for (let n = 1; n <= 20; n += 1) paths.push(`/credits${n === 1 ? '' : `?page=${n}`}`);
  for (const path of paths) {
    for (const key of [`${ctx.base}/__page-cache${path}`, `${ctx.base}${path}`]) {
      try {
        await caches.default.delete(new Request(key, { method: 'GET' }));
      } catch (error) {
        console.warn('marketing_cache_purge_failed', key, error?.message || error);
      }
    }
  }
}

async function userWriteLimit(ctx, name, limit, windowSeconds) {
  const outcome = await db.rateLimit(ctx.env, `${name}:user:${ctx.user.id}`, limit, windowSeconds);
  return outcome.allowed ? null : redirect(`/app?e=rate_limited`);
}


// صفحة الحالة (404/410/429) تحتاج نصوص المحرّر أيضاً: كانت تُرسم قبل تحميل
// النصوص، فتظهر بالنص الافتراضي مهما كتب المشغّل.
async function unavailablePage(ctx, slug, reason, code = null) {
  if (!ctx.texts) ctx.texts = await contentLib.loadTexts(db, ctx.env, ctx.locale === 'en' ? 'en' : 'ar');
  return pageViews.renderUnavailable(ctx, slug, reason, code);
}

async function notifyAdmins(ctx, { report, code, owner }) {
  const subject = `بلاغ جديد ${report.ref} — ${categoryLabelFor(report.category)}`;
  const lines = [
    `رقم البلاغ: ${report.ref}`,
    `الوقت: ${report.created_at}`,
    `النوع: ${categoryLabelFor(report.category)}`,
    `المُبلَّغ عنه: ${report.slug}`,
    code ? `الرمز: ${code.name} (${code.slug}) — ${code.type === 'link' ? code.destination : '/p/' + code.slug}` : 'لا رمز بهذا المعرّف على المنصة',
    owner ? `صاحب الرمز: ${owner.email} — الحالة: ${owner.status}` : '',
    `بريد المبلّغ: ${report.reporter_email || 'لم يُدخل'}`,
    report.description ? `الوصف: ${report.description}` : '',
    '',
    'الطابور: /admin/reports — الإجراء بيدك: إيقاف الرمز، أو إيقاف الحساب، أو رفض البلاغ بسبب.',
  ].filter(Boolean);
  const body = lines.join('\n');
  // عنوان طابور البلاغات صار إعداداً (الافتراضي abuse@ramz.page) لا بريد
  // ADMIN_EMAIL وحده: بريد المشغّل الشخصي أو عنوان اختبار ليس طابور بلاغات،
  // والبلاغ الذي يصل إلى عنوان لا يقرأه أحد هو بلاغ مفقود.
  // المستلم واحد: طابور البلاغات. كان الإشعار يذهب إلى كل حساب إداري أيضاً،
  // وعناوين الاختبار (`*.test`، `*.example.com`) ترتد، والارتداد يُسجَّل على
  // نطاقنا فيضرّ سمعة البريد الذي تُرسل منه رسائل إعادة تعيين كلمة المرور.
  const queue = (await db.getSettingCached(ctx.env, 'abuse_email')) || 'abuse@ramz.page';
  for (const email of [queue].filter(Boolean)) {
    try {
      await sendEmail(ctx.env, { to: email, subject, body });
    } catch (error) {
      await db.addOutbox(ctx.env, email, subject, body);
    }
  }
}

function categoryLabelFor(key) {
  const found = REPORT_CATEGORIES.find(([value]) => value === key);
  return found ? found[1] : key;
}

function csvResponse(filename, header, rows) {
  const escape = (value) => {
    const text = String(value ?? '');
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = `\ufeff${[header, ...rows].map((row) => row.map(escape).join(',')).join('\r\n')}\r\n`;
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      ...NO_STORE,
    },
  });
}

// صفحة عامة تحمل نموذجاً: أول زيارة لا تحمل كوكي CSRF، فنولّد التوكن قبل الرسم
// ونضعه في الرد نفسه، وإلا فشل أول إرسال من زائر جديد.
function withFreshCsrf(ctx, render) {
  const fresh = !ctx.csrf;
  if (fresh) ctx.csrf = auth.randomToken(24);
  const response = render();
  if (fresh) response.headers.append('set-cookie', auth.cookie(auth.CSRF_COOKIE, ctx.csrf, { httpOnly: true }));
  return response;
}

// إعادة عرض النموذج بأخطاء التحقق. إن فشل العرض نفسه (مدخلات بشكل غير
// متوقع) فالنتيجة صفحة ٤٠٠ مفهومة، لا ٥٠٠: الخطأ خطأ المستخدم لا الخادم.
function formOrError(ctx, { kind, data, errors, photoReason = '' }) {
  try {
    return html(appViews.codeForm(ctx, {
      kind, data, errors, fields: ctx.form.fields, uploadsEnabled: Boolean(ctx.env.MEDIA) && planAllowsPhotos(ctx),
      photoReason,
    }), 400);
  } catch (error) {
    console.log('code_form_render_failed', kind, String(error && error.message || error).slice(0, 120));
    return html(errorPage(ctx, 400, 'bad_request'), 400);
  }
}

// تصميم الرمز المحفوظ، بشكل جاهز للرسم. أي خلل في JSON المخزون يعود إلى
// الافتراضي بدل أن يُسقط الصورة: رمز بتصميم تالف أفضل من صفحة خطأ.

function payloadFor(ctx, code) {
  return types.payload(code.type, {
    shortUrl: appViews.shortUrl(ctx, code),
    data: types.parseContent(code.content),
  });
}

async function deleteMedia(ctx, keys) {
  if (!ctx.env.MEDIA) return;
  for (const key of keys) {
    try {
      await ctx.env.MEDIA.delete(key);
    } catch (error) {
      console.error('media_delete_failed', key, error?.message || error);
    }
  }
}

// نوع الصورة من بايتاتها: PNG و JPEG و WebP فقط. لا اعتماد على اسم الملف ولا
// على Content-Type الذي يرسله العميل.
function sniffImageType(bytes) {
  if (bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  // HEIC/HEIF وAVIF: صور جوالات حديثة لا يفتحها كل متصفح ولا نقبلها هنا، لكن
  // تسميتها بالاسم تفرّق بين «صيغة غير مدعومة» و«ملف ليس صورة».
  if (bytes.length >= 12
    && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) return 'image/heic';
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  return null;
}

// عدد صور الأصناف في محتوى رمز واحد. العدّ من المحتوى نفسه، لا من عدّاد
// منفصل يمكن أن يكذب أو يتخلّف عن الحذف.
function countMenuImages(content) {
  // صورة البطاقة تُحسب من الحصة نفسها: صورة مرفوعة مثل صورة الصنف.
  let n = String(content?.photo || '').trim() ? 1 : 0;
  const sections = Array.isArray(content?.sections) ? content.sections : [];
  for (const section of sections) {
    const items = Array.isArray(section?.items) ? section.items : [];
    for (const item of items) {
      if (String(item?.image || '').trim()) n += 1;
    }
  }
  return n;
}

// الصور المستهلكة في كل رموز الحساب، مع استثناء الرمز الذي يُحرَّر الآن
// (صوره تُحسب من النموذج المُرسَل، لا من نسخته القديمة).
async function photoUsage(ctx, exceptCodeId = 0) {
  const rows = await db.listCodes(ctx.env, ctx.user.id);
  let used = 0;
  for (const row of rows) {
    if (exceptCodeId && Number(row.id) === Number(exceptCodeId)) continue;
    used += countMenuImages(types.parseContent(row.content));
  }
  return used;
}

// بوابة الصور: الحد من سجل الخطة نفسه (photoLimit، و-1 بلا حد)، والعدّ من
// محتوى رموز الحساب. تُستدعى قبل الكتابة إلى التخزين وبعد التحقق من المحتوى،
// فلا يبقى في التخزين ملف رُفض صاحبه.
// هل تسمح الخطة بالصور؟ الواجهة تقرأ من السجل نفسه الذي يقرأ منه الحدّ،
// فلا يظهر حقل رفع لخطة لا تسمح به ثم يُرفض بعد الجهد.
function planAllowsPhotos(ctx) {
  const record = plan(ctx.user?.plan || 'free');
  return Number(record?.photoLimit ?? 0) !== 0;
}

async function photoGate(ctx, { incoming = 0, exceptCodeId = 0 } = {}) {
  const record = plan(ctx.user.plan);
  const limit = Number(record?.photoLimit ?? 0);
  if (limit < 0) return null;
  const name = record?.name || 'الحالية';
  // خطة بلا صور: الرفض على الصورة القادمة وحدها. كان الرفض هنا مطلقاً، فأي
  // حفظ لقائمة على الخطة المجانية — ولو بلا صورة — يُرفض بـ400.
  if (limit === 0) {
    if (Number(incoming) <= 0) return null;
    return `خطة «${name}» لا تتضمن صوراً. يمكنك حفظ الصنف بلا صورة، أو ترقية خطتك من صفحة الأسعار.`;
  }
  const used = await photoUsage(ctx, exceptCodeId);
  if (used + incoming > limit) {
    // جمع العربية: ١ صورة، ٢ صورتان، ٣-١٠ صور، ١١ فأكثر صورة.
    const photos = (n) => {
      const count = Math.abs(Number(n));
      if (count === 1) return 'صورة واحدة';
      if (count === 2) return 'صورتان';
      if (count >= 3 && count <= 10) return `${count} صور`;
      return `${count} صورة`;
    };
    return `خطة «${name}» تسمح بـ ${photos(limit)}، ولديك ${photos(used)} في رموزك. لا يمكن إضافة صورة أخرى إلا بترقية الخطة.`;
  }
  return null;
}

// رفض الصور لحساب لا تتضمن خطته صوراً: صفحة 403 صريحة، لا نموذج يعود بخطأ
// صغير في حقل. تُستدعى قبل أي كتابة إلى القاعدة، وتنظّف ما رُفع في الطلب نفسه.
async function photoDeniedPage(ctx, uploaded) {
  await deleteMedia(ctx, uploaded);
  const name = plan(ctx.user.plan)?.name || '';
  return html(errorPage(ctx, 403, { ar: 'الصور في الخطط المدفوعة', en: 'Photos are a paid feature' }, {
    message: {
      ar: `خطة «${name}» لا تتضمن صوراً، فلم يُحفظ الرمز. أزل الصورة من الأصناف، أو ارقِ خطتك من صفحة الأسعار.`,
      en: 'Your plan does not include photos, so nothing was saved. Remove the image from the items, or upgrade from the pricing page.',
    },
    contact: ctx.contact || null,
  }), 403);
}

async function storeUploads(ctx, files, fields, { exceptCodeId = 0 } = {}) {
  const uploaded = [];
  if (!ctx.env.MEDIA) {
    return { uploaded, error: 'رفع الصور غير مفعّل على هذه النسخة. ضع رابط الصورة في حقل الرابط.' };
  }
  // حقل ملف فارغ يصل أحياناً بلا اسم وبلا حجم (صفحة قديمة في المتصفح، أو متصفح
  // يرسل جزءاً فارغاً). هذا ليس صورة: عدّه كان يطلق رفض 403 على حساب مجاني
  // يحفظ صنفاً بلا صورة أصلاً.
  const isRealUpload = (file) => Boolean(file) && Number(file.size) > 0 && String(file.name || '').trim() !== '';
  const photoKey = /^(?:item\[([\w-]+)\]\[([\w-]+)\]\[photo\]|photo)$/;
  const incomingPhotos = Object.entries(files)
    .filter(([key, file]) => photoKey.test(key) && isRealUpload(file)).length;
  // الحجم قبل الخطة: ملف فوق السقف يُرفض برسالة الحجم أيّاً كانت الخطة. كان
  // الرفض الخطةَ أولاً، فيقرأ صاحب خطة بلا صور «خطتك لا تتضمن صوراً» عن ملف
  // مشكلته الحجم، ولا يعرف أن عليه تصغيره.
  const oversized = Object.entries(files).find(([key, file]) => photoKey.test(key) && isRealUpload(file) && Number(file.size) > MAX_UPLOAD_BYTES);
  if (oversized) return { uploaded, error: 'حجم الصورة أكبر من 2 ميجابايت.', code: 'too_large' };
  if (incomingPhotos) {
    const refused = await photoGate(ctx, { incoming: incomingPhotos, exceptCodeId });
    // خطة بلا صور أصلاً: الرفض 403 من المسار، لا رسالة حقل.
    if (refused) return { uploaded, error: refused, denied: !planAllowsPhotos(ctx) };
  }
  for (const [key, file] of Object.entries(files)) {
    const match = photoKey.exec(key);
    if (!match) continue;
    // جزء ملف فارغ (حقل لم يُختَر) ليس صورة: قراءته كانت تردّ 400 على نموذج
    // بطاقة بلا صورة، لأن فرع البطاقة كان يقرأ البايتات قبل هذا الفحص.
    if (!isRealUpload(file)) continue;
    // صورة البطاقة: حقل واحد بلا أقسام، تُكتب في content.photo.
    if (!match[1]) {
      // الحجم يُفحص قبل قراءة البايتات، كما في صور الأصناف: صورة 5.9MB كانت
      // تُقرأ كاملة في الذاكرة قبل أن تُرفض.
      if (file.size > MAX_UPLOAD_BYTES) {
        return { uploaded, error: 'حجم الصورة أكبر من 2 ميجابايت.', code: 'too_large' };
      }
      const bytesCard = new Uint8Array(await file.arrayBuffer());
      const sniffedCard = sniffImageType(bytesCard);
      if (sniffedCard === 'image/heic' || sniffedCard === 'image/avif') {
        return { uploaded, error: 'صيغة الصورة HEIC أو AVIF غير مدعومة. حوّلها إلى JPG.', code: 'format_heic' };
      }
      if (!sniffedCard) {
        return { uploaded, error: 'الملف المرفوع ليس صورة JPG أو PNG أو WebP (قُرئت بايتاته).', code: 'format_unknown' };
      }
      const extCard = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[sniffedCard];
      const keyCard = `menu/${crypto.randomUUID()}.${extCard}`;
      try {
        await ctx.env.MEDIA.put(keyCard, bytesCard, { httpMetadata: { contentType: sniffedCard } });
      } catch (error) {
        console.warn('photo_store_failed', keyCard, error?.message || error);
        return { uploaded, error: 'تعذّر تخزين الصورة الآن. تعديلاتك باقية، أعد المحاولة بعد لحظات.', code: 'storage_failed' };
      }
      uploaded.push(keyCard);
      fields.photo = `${types.MEDIA_PREFIX}${keyCard}`;
      continue;
    }
    if (!isRealUpload(file)) continue;
    const [, sectionId, itemId] = match;
    if (file.size > MAX_UPLOAD_BYTES) {
      return { uploaded, error: 'حجم الصورة أكبر من 2 ميجابايت.', code: 'too_large' };
    }
    // النوع من البايتات لا من تصريح العميل: منتقي أندرويد يرسل أحياناً نوعاً
    // فارغاً أو عاماً، وبعض المتصفحات تصف HEIC بأنه jpeg. البايتات هي الحقيقة.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sniffed = sniffImageType(bytes);
    if (sniffed === 'image/heic' || sniffed === 'image/avif') {
      return {
        uploaded,
        error: `هذه الصورة بصيغة ${sniffed === 'image/heic' ? 'HEIC (صيغة آيفون)' : 'AVIF'} ولا تُقبل. حوّلها إلى JPG أو اختر صورة من الكاميرا بصيغة JPG.`,
        code: 'format_heic',
      };
    }
    if (!sniffed) {
      return { uploaded, error: 'الملف المرفوع ليس صورة JPG أو PNG أو WebP (قُرئت بايتاته).', code: 'format_unknown' };
    }
    if (!ALLOWED_IMAGE_TYPES.includes(sniffed)) {
      return { uploaded, error: 'صيغة الصورة غير مدعومة. المسموح: JPG أو PNG أو WebP.', code: 'format_not_allowed' };
    }
    if (file.type && file.type !== sniffed) {
      // تصريح مخالف للبايتات: لا نرفض صورة سليمة، لكن نُسجّل الحالة للمتابعة.
      console.warn('photo_type_mismatch', file.type, sniffed);
    }
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[sniffed];
    const objectKey = `menu/${crypto.randomUUID()}.${extension}`;
    // فشل التخزين لا يُسقِط الطلب: يصل كرسالة عربية ويُعاد رسم النموذج بقيمه،
    // فلا يفقد العميل تعديلاته ولا صوره المحفوظة.
    try {
      await ctx.env.MEDIA.put(objectKey, bytes, {
        httpMetadata: { contentType: sniffed },
      });
    } catch (error) {
      console.warn('photo_store_failed', objectKey, error?.message || error);
      return { uploaded, error: 'تعذّر تخزين الصورة الآن. تعديلاتك باقية، أعد المحاولة بعد لحظات.', code: 'storage_failed' };
    }
    uploaded.push(objectKey);
    fields[`item[${sectionId}][${itemId}][image]`] = `${types.MEDIA_PREFIX}${objectKey}`;
  }
  return { uploaded, error: null };
}

// ---------------------------------------------------------------- الصفحات العامة

get(/^\/$/, async (ctx) => {
  // نصوص الصفحة الرئيسية من محرّر الإدارة: كانت تُحفظ في جدول content ولا
  // يقرؤها أحد، فالمحرّر يحفظ ولا يظهر أثر. الترتيب: نص المدير، ثم الافتراضي.
  ctx.texts = await contentLib.loadTexts(db, ctx.env, ctx.locale === 'en' ? 'en' : 'ar');
  return html(publicViews.home(ctx, { signupOpen: !(await signupClosed(ctx)) }));
});
// صفحة الأسئلة الشائعة: صفحة حقيقية بلغة واحدة سليمة، والأسئلة من مصدر واحد
// يغذّي أيضاً قسم الرئيسية وبيانات JSON-LD.
get(/^\/faq\/?$/, async (ctx) => html(publicViews.faqPage(ctx)));

get(/^\/pricing\/?$/, async (ctx) => html(publicViews.pricing(ctx, {
  signupOpen: !(await signupClosed(ctx)),
  paymentsLive: await paymentsLive(ctx.env),
})));
get(/^\/credits\/?$/, (ctx) => html(publicViews.credits(ctx)));
get(/^\/privacy\/?$/, (ctx) => html(legalViews.privacy(ctx)));
get(/^\/terms\/?$/, (ctx) => html(legalViews.terms(ctx)));
get(/^\/acceptable-use\/?$/, (ctx) => html(legalViews.acceptableUse(ctx)));

get(/^\/abuse\/?$/, (ctx) => withFreshCsrf(ctx, () => html(abuseViews.reportForm(ctx, {
  slug: (ctx.url.searchParams.get('slug') || '').slice(0, 200),
}))));

// البلاغ العام: لا يحتاج حساباً، ولا يكشف هل البريد مسجّل. الحد بالمعدل لكل عنوان IP.
post(/^\/abuse\/?$/, async (ctx) => {
  const fields = ctx.form.fields;
  const pepper = await pepperFor(ctx);
  const ipHash = await auth.ipHash(ctx.ip, pepper);
  const slugInput = String(fields.slug || '').trim().slice(0, 200);
  const values = {
    category: String(fields.category || ''),
    description: String(fields.description || '').trim().slice(0, 1000),
    email: String(fields.email || '').trim().slice(0, 200),
  };
  const rerender = (message, status = 400) =>
    withFreshCsrf(ctx, () => html(abuseViews.reportForm(ctx, { slug: slugInput, values, error: message }), status));

  const limit = await db.rateLimit(ctx.env, `abuse:ip:${ipHash}`, 10, 3600);
  if (!limit.allowed) return rerender('محاولات كثيرة من هذا العنوان. انتظر ساعة ثم أعد المحاولة.', 429);
  if (!slugInput) return rerender('اكتب الرابط أو معرّف الرمز.');
  if (!REPORT_CATEGORY_KEYS.includes(values.category)) return rerender('اختر نوع المخالفة.');
  const email = auth.normalizeEmail(values.email);
  if (email && auth.emailProblem(email)) return rerender('صيغة البريد الإلكتروني غير صحيحة.');

  const candidate = slugCandidate(slugInput);
  const code = candidate ? await db.getCodeBySlug(ctx.env, candidate) : null;
  const ref = newRef();
  await db.createAbuseReport(ctx.env, {
    ref,
    codeId: code ? code.id : null,
    slug: slugInput,
    destination: code ? (code.type === 'link' ? code.destination : `/p/${code.slug}`) : '',
    category: values.category,
    description: values.description,
    reporterEmail: email,
    ipHash,
  });
  await db.audit(ctx.env, null, 'abuse_reported',
    code ? `code:${code.id}` : `slug:${candidate || slugInput.slice(0, 32)}`,
    `${ref} ${values.category}`, ipHash);
  // إشعار المُبلِّغ: يُحفظ البلاغ أولاً، ثم يُرسل التأكيد. فشل البريد لا يُسقط
  // البلاغ؛ يُسجَّل على الصف ويظهر في طابور الإدارة.
  if (email) {
    const tt = ctx.t || i18n.makeT(ctx.locale);
    // البريد يمرّ بصندوق الصادر أولاً: يُحفظ الصف ولو تعطّل المزوّد، فيظهر في
    // لوحة الإدارة ويُعاد إرساله، بدل أن يضيع صامتاً.
    try {
      await db.addOutbox(ctx.env, email, tt('abuse.mailSubject', { ref }),
        tt('abuse.mailBody', { ref, url: `${ctx.base}/abuse/ref/${ref}` }));
      await db.setReporterNotice(ctx.env, ref, { status: 'queued', providerId: '' });
    } catch (error) {
      await db.setReporterNotice(ctx.env, ref, { status: 'failed' });
      console.error('abuse_reporter_notice_failed', ref, error && error.message ? error.message : error);
    }
  }
  try {
    await notifyAdmins(ctx, {
      report: { ref, slug: slugInput, category: values.category, description: values.description,
        reporter_email: email, created_at: db.nowIso() },
      code,
      owner: code ? await db.getUser(ctx.env, code.user_id) : null,
    });
  } catch (error) {
    console.error('abuse_notify_failed', ref, error?.message || error);
  }
  // وصل البلاغ من صفحة بلغة، فالوصل يتبعها بدل أن يعود إلى العربية.
  return rl(ctx, `/abuse/ref/${ref}`);
});

get(/^\/abuse\/ref\/([A-Za-z0-9-]{6,20})$/, async (ctx, params) => {
  const report = await db.getAbuseReportByRef(ctx.env, params[0].toUpperCase());
  if (!report) return html(errorPage(ctx, 404, 'report_not_found'), 404);
  return html(abuseViews.reportReceipt(ctx, report));
});

get(/^\/healthz$/, () => json({ ok: true, service: 'ramz-qr', time: db.nowIso() }));

get(/^\/robots\.txt$/, (ctx) => text(
  [
    'User-agent: *',
    'Allow: /',
    'Disallow: /app',
    'Disallow: /admin',
    'Disallow: /r/',
    'Disallow: /login',
    'Disallow: /signup',
    'Disallow: /abuse/ref/',
    '',
    `Sitemap: ${ctx.base}/sitemap.xml`,
    '',
  ].join('\n'),
));

// صيغة العدد العربية في الملفين النصيين: ٣–١٠ «رموز»، ١١–٩٩ «رمزاً»، وما فوقها «رمز».
function codesWord(n) {
  const v = Number(n) || 0;
  if (v >= 3 && v <= 10) return `${v} رموز`;
  if (v >= 11 && v <= 99) return `${v} رمزاً`;
  return `${v} رمز`;
}

get(/^\/sitemap\.xml$/, (ctx) => {
  // كل صفحة عامة مفهرسة تُدرَج بلغتيها. كانت القائمة تخلو /faq و/plan و/credits،
  // فصفحة الأسئلة — أكثر ما يُقرأ في محرّكات البحث ومساعدات الذكاء الاصطناعي —
  // لم تكن في الخريطة إطلاقاً.
  const pages = [['/', '1.0'], ['/pricing', '0.9'], ['/faq', '0.8'], ['/plan', '0.7'],
    ['/terms', '0.4'], ['/privacy', '0.4'], ['/acceptable-use', '0.4'], ['/abuse', '0.5'],
    ['/credits', '0.3']];
  // كل صفحة تُدرَج بلغتيها، وكل إدخال يحمل بديله في اللغة الأخرى. بلا ذلك
  // تظهر النسخة الإنجليزية صفحة مكررة بلا إشارة، أو لا تظهر أبداً.
  // lastmod من وقت البناء لا من وقت الطلب: تاريخ يتغيّر مع كل زيارة لا يقول
  // شيئاً عن المحتوى، والزاحف يتعلّم تجاهله.
  const lastmod = CONTENT_UPDATED;
  const entry = (loc, priority, ar, en) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
    <xhtml:link rel="alternate" hreflang="ar" href="${ar}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${en}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${ar}"/>
  </url>`;
  const entries = pages.flatMap(([path, priority]) => {
    const ar = `${ctx.base}${path}`;
    const en = `${ctx.base}/en${path}`;
    return [entry(ar, priority, ar, en), entry(en, priority, ar, en)];
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
});

get(/^\/llms\.txt$/, (ctx) => text(
  [
    `# ${SITE.name} (${SITE.nameEn})`,
    '',
    `> ${SITE.description}`,
    '',
    '## ما تقدمه',
    ...types.TYPE_ORDER.map((key) => `- ${types.TYPES[key].name}: ${types.TYPES[key].blurb}`),
    '',
    '## الصفحات العامة',
    `- [الرئيسية](${ctx.base}/): نظرة على المنصة وأنواع الرموز الستة.`,
    `- [الأسعار](${ctx.base}/pricing): ${currentOrder().map((key) => {
      const item = plan(key);
      const money = Number(item.priceUsd || 0);
      const yearly = Number(item.priceAnnual || 0);
      const price = money ? `${money} دولار شهرياً أو ${yearly} دولار سنوياً` : 'مجاناً';
      return `${item.name} (${price}، حتى ${codesWord(item.codeLimit)})`;
    }).join(' · ')}.`,
    `- [الأسئلة الشائعة](${ctx.base}/faq): أسئلة الرموز والخطط والتحليلات، بأجوبة مباشرة.`,
    `- [اختر خطتك](${ctx.base}/plan): مقارنة الخطط واختيار الخطة المناسبة.`,
    `- [مصادر الصور](${ctx.base}/credits): مصادر الصور المستخدمة في الصفحات.`,
    `- [الخصوصية](${ctx.base}/privacy): البيانات التي تُجمع وأين تُحفظ.`,
    `- [الشروط](${ctx.base}/terms): شروط الاستخدام.`,
    `- [الاستخدام المقبول](${ctx.base}/acceptable-use): ما يُحظر نشره أو توجيه رمز إليه.`,
    `- [البلاغات](${ctx.base}/abuse): الإبلاغ عن تصيّد أو احتيال أو محتوى مخالف، بلا حساب.`,
    '',
    '## الواجهات',
    `- صفحة مستضافة لكل رمز: ${ctx.base}/p/<slug>`,
    `- الرابط القصير الذي يحمل الرمز: ${ctx.base}/r/<slug>`,
    '- لا توجد واجهة API عامة في هذه النسخة.',
    '',
  ].join('\n'),
));

// الملف الكامل لنماذج اللغة: نفس الحقائق التي في llms.txt، بالأرقام وبحدود
// المنتج صريحة. كل سطر هنا صحيح في النسخة المشحونة، وما لا يفعله المنتج مذكور
// كما يُذكر ما يفعله.
get(/^\/llms-full\.txt$/, (ctx) => text(
  [
    `# ${SITE.name} (${SITE.nameEn}) — الملف الكامل`,
    '',
    `> ${SITE.description}`,
    '',
    '## ما يفعله المنتج فعلاً',
    `- ستة أنواع من الرموز: ${types.TYPE_ORDER.map((key) => types.TYPES[key].name).join('، ')}.`,
    `- لكل رمز صفحة مستضافة على ${ctx.base}/p/<slug>، ورابط قصير ${ctx.base}/r/<slug> يسجّل المسحة ثم يحوّل.`,
    '- الوجهة قابلة للتغيير بعد الطباعة، والرمز المطبوع يبقى صالحاً.',
    '- استيراد جماعي من ملف CSV: ينشئ رموز روابط دفعة واحدة بوجهاتها، ويُبلّغ عن الصفوف التي لم تُنشأ وسببها.',
    '- تصدير PNG و SVG. مقاسات التصدير: 1024 و2048 و4096 بكسل. ملف PNG من الخادم مسقوف عند 1024 بكسل، وما فوقه يُركَّب في المتصفح من SVG بنفس عرض الرمز بالبكسل.',
    '- تصميم الرمز: ألوان، شكل النقاط، الهامش الهادئ، ونص إطار بالعربية والإنجليزية. الحد الأدنى للتباين 4.5:1 وللهامش 4 وحدات.',
    '- التحليلات: عدد المسحات لكل رمز، وأحدث المسحات (الوقت، المُحيل، المتصفح). عنوان IP يُحفظ مُجزَّأً ولا يُحفظ خاماً.',
    '',
    '## الخطط بالأرقام',
    ...currentOrder().map((key) => {
      const item = plan(key);
      const money = Number(item.priceUsd || 0);
      const yearly = Number(item.priceAnnual || 0);
      const price = money ? `${money} دولار أمريكي شهرياً أو ${yearly} دولاراً سنوياً` : 'مجاناً';
      return `- ${item.name} (${item.nameEn}): ${price}، حتى ${codesWord(item.codeLimit)}.`;
    }),
    '- حد الرموز يُحسب بعدد الرموز القائمة: حذف رمز يحرّر مكانه.',
    '- الدفع بالبطاقة غير مُفعّل في هذه النسخة: طلب الترقية يُرسل إلى المشغّل ويُراجَع يدوياً.',
    '',
    '## ما لا يفعله المنتج',
    '- لا واجهة API عامة. (الاستيراد الجماعي موجود: ملف CSV ينشئ رموز روابط دفعة واحدة — انظر «ما يفعله المنتج فعلاً».)',
    '- لا نطاقات مخصصة: الصفحات المستضافة على نطاق المنصة فقط.',
    '- لا حسابات فريق: حساب واحد لكل مستخدم.',
    '- لا دفع ذاتي بالبطاقة في هذه النسخة.',
    '- لا تحليلات جغرافية ولا ديموغرافية.',
    `- لا رفع أكبر من ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} ميغابايت، والصور JPEG أو PNG أو WebP فقط.`,
    '',
    '## الحالة في هذه النسخة',
    '- التسجيل قد يكون مغلقاً: تحقّق من /signup قبل الوعد بحساب.',
    '- صفحة الرمز تُفهرس أو لا تُفهرس بقرار صاحبه، والافتراضي أنها تُفهرس.',
    '',
  ].join('\n'),
));

get(/^\/favicon\.ico$/, () => redirect('/assets/favicon.png', 302, { 'cache-control': 'public, max-age=86400' }));

// رمز البطاقة في الصفحة الرئيسية صار أصلاً ثابتاً: public/qr-demo.png.
// كان مساراً ينقّط PNG في كل زيارة للرئيسية (~١٥ مللي ثانية من زمن المعالج).
// الأصل الثابت يخدمه حافة Cloudflare بلا تشغيل العامل. يُعاد توليده بـ:
//   node scripts/make-demo-png.mjs
// والوجهة المخبوزة فيه هي https://ramz.page/r/demomenu دائماً.

// ---------------------------------------------------------------- المصادقة

get(/^\/login\/?$/, async (ctx) => {
  if (ctx.user) return rl(ctx, '/app');
  return html(publicViews.login(ctx, {
    email: ctx.url.searchParams.get('email') || '',
    googleEnabled: await googleSigninEnabled(ctx),
    signupClosed: await signupClosed(ctx),
  }));
});

// وجهة العودة بعد الدخول: مسار داخلي آمن فقط، ويُقبل /billing بما يحمله من
// اختيار خطة ودورة، فلا يُفقد الاختيار بين صفحة الأسعار والدخول والحساب.
function safeNext(value) {
  const path = String(value || '').trim();
  if (!path.startsWith('/') || path.startsWith('//')) return '';
  if (path.includes('\\')) return '';
  return path.slice(0, 200);
}

post(/^\/login\/?$/, async (ctx) => {
  const email = auth.normalizeEmail(ctx.form.fields.email);
  const password = String(ctx.form.fields.password || '');
  const pepper = await pepperFor(ctx);

  // الحد لكل IP مرتفع عن قصد: شبكة واحدة قد يخرج منها عشرات المستخدمين،
  // والدفاع الحقيقي ضد التخمين هو الحد لكل بريد أدناه (١٢ محاولة في ١٥ دقيقة).
  const ipLimit = await db.rateLimit(ctx.env, `login:ip:${await auth.ipHash(ctx.ip, pepper)}`, 200, 300);
  if (!ipLimit.allowed) return rl(ctx, '/login?e=rate_limited');
  const user = await db.getUserByEmail(ctx.env, email);
  // التحقق يجري حتى لو لم يوجد المستخدم، كي لا يكشف زمن الاستجابة وجود البريد.
  const verdict = await auth.verifyPasswordDetailed(password, user?.password_hash || (await dummyHash()));
  const ok = verdict.ok;
  if (!user || !ok) {
    // الحد لكل بريد يُطبَّق على المحاولات الفاشلة وحدها: كلمة المرور الصحيحة
    // تمر دائماً، فلا يستطيع أحد قفل حساب غيره بمحاولات خاطئة.
    const emailLimit = await db.rateLimit(ctx.env, `login:email:${email}`, 12, 900);
    if (!emailLimit.allowed) return rl(ctx, '/login?e=rate_limited');
    // لا بريد في العنوان: رابط الخطأ يُشارَك ويُحفظ، والبريد ليس منه.
    return rl(ctx, '/login?e=invalid_credentials');
  }
  await db.clearRateLimit(ctx.env, `login:email:${email}`);
  if (user.status !== 'active') return rl(ctx, '/login?e=suspended');
  // ترقية البصمة القديمة إلى العدد الحالي بعد دخول ناجح، خارج زمن الاستجابة.
  if (verdict.needsRehash) {
    const upgrade = auth.hashPassword(password)
      .then((hash) => db.updatePassword(ctx.env, user.id, hash))
      .then(() => db.audit(ctx.env, user, 'password_rehash', `user:${user.id}`, `from:${verdict.iterations}`));
    if (ctx.executionCtx && ctx.executionCtx.waitUntil) ctx.executionCtx.waitUntil(upgrade);
    else await upgrade;
  }

  const token = await startSession(ctx, user);
  await db.touchLogin(ctx.env, user.id);
  await db.audit(ctx.env, user, 'login', `user:${user.id}`, '', await auth.ipHash(ctx.ip, pepper));

  // الوجهة بعد الدخول تحمل لغة الصفحة التي أُرسل منها النموذج.
  const next = safeNext(ctx.form.fields.next);
  const response = rl(ctx, needsVerification(user)
    ? '/verify?e=verify_required'
    : (next || '/app?m=login_ok'));
  response.headers.append(
    'set-cookie',
    auth.cookie(auth.SESSION_COOKIE, token, { maxAge: 30 * 86400 }),
  );
  response.headers.append('set-cookie', auth.cookie(auth.CSRF_COOKIE, auth.randomToken(24), { httpOnly: true }));
  return response;
});

// مفتاح التسجيل: مع '0' لا يُنشأ حساب جديد من هذه النسخة. يُستعمل في نسخة
// العرض كي لا يفتح زائر باباً على نطاق يحمل اسم المنصة، ويصلح لأي إغلاق مؤقت.
async function signupClosed(ctx) {
  return (await db.getSetting(ctx.env, 'signup_enabled')) === '0';
}

// مفتاح جوجل يعمل فوق وجود معرّف العميل: متوقف يعني لا دخول بجوجل ولو وُجد
// المعرّف، ومفتوح بلا معرّف يعني ألا يظهر الزر للعميل. الإدارة وحدها ترى السبب.
async function googleSigninEnabled(ctx) {
  if (!google.googleConfig(ctx.env).configured) return false;
  return (await db.getSettingCached(ctx.env, 'google_signin_enabled')) === '1';
}

get(/^\/signup\/?$/, async (ctx) => {
  if (ctx.user) return rl(ctx, '/app');
  if (await signupClosed(ctx)) return html(errorPage(ctx, 403, 'signup_closed', { message: { ar: 'التسجيل مغلق في هذه النسخة، فلن يُنشأ حساب جديد الآن. إن كان لديك حساب فسجّل الدخول، أو اطلب حساباً من مسار التواصل أدناه.', en: 'Registration is closed in this release, so no new account can be created now. If you already have an account, sign in, or request one from the contact path below.' }, contact: await contactPath(ctx) }), 403);
  return html(publicViews.signup(ctx, { googleEnabled: await googleSigninEnabled(ctx) }));
});

post(/^\/signup\/?$/, async (ctx) => {
  if (await signupClosed(ctx)) return html(errorPage(ctx, 403, 'signup_closed', { message: { ar: 'التسجيل مغلق في هذه النسخة، فلن يُنشأ حساب جديد الآن. إن كان لديك حساب فسجّل الدخول، أو اطلب حساباً من مسار التواصل أدناه.', en: 'Registration is closed in this release, so no new account can be created now. If you already have an account, sign in, or request one from the contact path below.' }, contact: await contactPath(ctx) }), 403);
  const fields = ctx.form.fields;
  const nextPath = safeNext(fields.next);
  // كل أخطاء التسجيل تعود إلى الصفحة نفسها ومعها اختيار الخطة، فلا يضيع الاختيار.
  const back = (query) => `/signup?${query}${nextPath ? `&next=${encodeURIComponent(nextPath)}` : ''}`;
  const email = auth.normalizeEmail(fields.email);
  const name = String(fields.name || '').trim().slice(0, 60);
  const password = String(fields.password || '');
  const confirm = String(fields.password2 || '');
  const pepper = await pepperFor(ctx);

  // في اليمن يقف آلاف المشتركين خلف عنوان مشغّل واحد، فحدّ العنوان الواحد هو
  // الحارس الحقيقي: عشرون تسجيلاً في الساعة للشبكة تكفي مقهى أو مكتباً، وثلاثة
  // لعنوان البريد نفسه هي ما يمنع تفريخ الحسابات.
  const limit = await db.rateLimit(ctx.env, `signup:ip:${await auth.ipHash(ctx.ip, pepper)}`, 20, 3600);
  if (!limit.allowed) return rl(ctx, back('e=rate_limited'));
  const perEmail = await db.rateLimit(ctx.env, `signup:email:${email}`, 3, 3600);
  if (!perEmail.allowed) return rl(ctx, back('e=email_rate_limited'));

  if (auth.emailProblem(email)) return rl(ctx, back('e=invalid_email'));
  if (auth.passwordProblem(password)) return rl(ctx, back('e=weak_password'));
  if (password !== confirm) return rl(ctx, back('e=password_mismatch'));

  if (await db.getUserByEmail(ctx.env, email)) return rl(ctx, back('e=email_taken'));

  // الإدارة تُمنح بالبريد المعلن في ADMIN_EMAIL، لا بالأسبقية. الخدمة عنوانها
  // عام، فلو كان أول مسجّل هو المدير لأصبح أي زائر مديراً في نافذة الإعداد.
  const adminEmail = auth.normalizeEmail(ctx.env.ADMIN_EMAIL || '');
  const isFirst = Boolean(adminEmail) && email === adminEmail;

  // البريد موصول؟ إن كان، فالحساب لا يكتمل إلا بكود يثبت العنوان. وإن لم يكن،
  // فلا تُطلب خطوة لا يمكن إتمامها: الحساب يعمل، ويُسجَّل السبب في التدقيق.
  const mailReady = mailConfigured(ctx.env);
  const ipHash = await auth.ipHash(ctx.ip, pepper);

  const user = await db.createUser(ctx.env, {
    email,
    passwordHash: await auth.hashPassword(password),
    displayName: name,
    plan: 'free',
    isAdmin: isFirst,
    emailVerified: false,
    verificationRequired: mailReady,
  });

  const token = await startSession(ctx, user);
  await db.touchLogin(ctx.env, user.id);
  await db.audit(
    ctx.env,
    user,
    isFirst ? 'signup_first_admin' : 'signup',
    `user:${user.id}`,
    mailReady ? 'verification_required' : 'verification_unavailable',
    ipHash,
  );

  let destination = nextPath || '/app?m=welcome';
  if (mailReady) {
    const issued = await emailCode.issueCode(ctx.env, { user, pepper, ipHash });
    destination = issued.ok ? '/verify?m=code_sent' : `/verify?e=${encodeURIComponent(issued.reason || 'send_failed')}`;
  }

  const response = redirect(destination);
  response.headers.append('set-cookie', auth.cookie(auth.SESSION_COOKIE, token, { maxAge: 30 * 86400 }));
  response.headers.append('set-cookie', auth.cookie(auth.CSRF_COOKIE, auth.randomToken(24), { httpOnly: true }));
  return response;
});

// ---------------------------------------------------------------- التحقق بالبريد

// صفحة إدخال الكود. لا تستخدم requireUser كي لا تدخل في تحويل دائري معه.
get(/^\/verify\/?$/, async (ctx) => {
  if (!ctx.user) return rl(ctx, '/login?e=invalid_credentials');
  if (ctx.user.status !== 'active') return html(errorPage(ctx, 403, 'account_suspended', { message: { ar: 'هذا الحساب موقوف، فلا تعمل رموزه ولا خدماته. راسل المشغّل للاستئناف.', en: 'This account is suspended, so its codes and services do not work. Contact the operator to appeal.' } }), 403);
  if (!needsVerification(ctx.user)) return rl(ctx, '/app');

  if (!mailConfigured(ctx.env)) {
    return html(authViews.verifyUnavailable(ctx, { masked: emailCode.maskEmail(ctx.user.email) }));
  }
  return html(authViews.verifyPage(ctx, {
    masked: emailCode.maskEmail(ctx.user.email),
    error: ctx.url.searchParams.get('e') || '',
    info: ctx.url.searchParams.get('m') === 'code_sent' ? 'أرسلنا كوداً جديداً إلى بريدك.' : '',
    cooldown: emailCode.RESEND_COOLDOWN_SECONDS,
  }));
});

post(/^\/verify\/?$/, async (ctx) => {
  if (!ctx.user) return rl(ctx, '/login?e=invalid_credentials');
  if (ctx.user.status !== 'active') return html(errorPage(ctx, 403, 'account_suspended', { message: { ar: 'هذا الحساب موقوف، فلا تعمل رموزه ولا خدماته. راسل المشغّل للاستئناف.', en: 'This account is suspended, so its codes and services do not work. Contact the operator to appeal.' } }), 403);
  if (!needsVerification(ctx.user)) return rl(ctx, '/app');

  const code = String(ctx.form.fields.code || '').trim();
  if (!emailCode.looksLikeCode(code)) return rl(ctx, '/verify?e=invalid_code');

  const pepper = await pepperFor(ctx);
  const ipHash = await auth.ipHash(ctx.ip, pepper);
  const result = await emailCode.verifyCode(ctx.env, { user: ctx.user, code, pepper, ipHash });

  if (!result.ok) {
    await db.audit(ctx.env, ctx.user, 'email_verify_failed', `user:${ctx.user.id}`, String(result.reason || ''), ipHash);
    return rl(ctx, `/verify?e=${encodeURIComponent(result.reason || 'invalid_code')}`);
  }

  await db.audit(ctx.env, ctx.user, 'email_verified', `user:${ctx.user.id}`, '', ipHash);
  return rl(ctx, '/app?m=email_verified');
});

post(/^\/verify\/resend$/, async (ctx) => {
  if (!ctx.user) return rl(ctx, '/login?e=invalid_credentials');
  if (ctx.user.status !== 'active') return html(errorPage(ctx, 403, 'account_suspended', { message: { ar: 'هذا الحساب موقوف، فلا تعمل رموزه ولا خدماته. راسل المشغّل للاستئناف.', en: 'This account is suspended, so its codes and services do not work. Contact the operator to appeal.' } }), 403);
  if (!needsVerification(ctx.user)) return rl(ctx, '/app');
  if (!mailConfigured(ctx.env)) return rl(ctx, '/verify?e=mail_not_configured');

  const pepper = await pepperFor(ctx);
  const ipHash = await auth.ipHash(ctx.ip, pepper);
  const issued = await emailCode.issueCode(ctx.env, { user: ctx.user, pepper, ipHash });

  if (!issued.ok) {
    await db.audit(ctx.env, ctx.user, 'email_code_blocked', `user:${ctx.user.id}`, String(issued.reason || ''), ipHash);
    return rl(ctx, `/verify?e=${encodeURIComponent(issued.reason || 'send_failed')}`);
  }
  await db.audit(ctx.env, ctx.user, 'email_code_sent', `user:${ctx.user.id}`, '', ipHash);
  return rl(ctx, '/verify?m=code_sent');
});

// ---------------------------------------------------------------- دخول جوجل

// الخطوة الأولى: حالة عشوائية تُحفظ في القاعدة وتُربط بكوكي هذا المتصفح،
// مع code_verifier لـ PKCE. لا يبدأ التدفّق أصلاً إن لم يكن جوجل مُعدّاً.
get(/^\/auth\/google\/?$/, async (ctx) => {
  const config = google.googleConfig(ctx.env);
  if (!config.configured) return html(authViews.googleUnavailable(ctx));

  const pepper = await pepperFor(ctx);
  const ipHash = await auth.ipHash(ctx.ip, pepper);
  const limit = await db.rateLimit(ctx.env, `oauth:start:ip:${ipHash}`, 20, 900);
  if (!limit.allowed) return rl(ctx, '/login?e=rate_limited');

  const state = google.randomState();
  const nonce = google.randomState();
  const { verifier, challenge } = await google.pkcePair();

  await db.createOAuthState(ctx.env, {
    stateHash: await auth.sha256Hex(state),
    codeVerifier: verifier,
    nonce,
    expiresAt: db.isoIn({ minutes: google.STATE_TTL_MINUTES }),
    ipHash,
  });

  const response = redirect(google.authorizeUrl({
    env: ctx.env,
    clientId: config.clientId,
    redirectUri: `${ctx.base}/auth/google/callback`,
    state,
    challenge,
    nonce,
  }), 302);
  response.headers.append(
    'set-cookie',
    auth.cookie(google.GOOGLE_STATE_COOKIE, state, { maxAge: google.STATE_TTL_MINUTES * 60, sameSite: 'Lax' }),
  );
  return response;
});

// الخطوة الثانية: الحالة تُقارن بالكوكي وبالصف المحفوظ، وتُستهلك مرة واحدة.
get(/^\/auth\/google\/callback$/, async (ctx) => {
  const config = google.googleConfig(ctx.env);
  if (!config.configured) return html(authViews.googleUnavailable(ctx));

  const clearState = auth.clearCookie(google.GOOGLE_STATE_COOKIE);
  const fail = (code, status = 400) => {
    const response = html(authViews.googleLinkFailed(ctx, { code }), status);
    response.headers.append('set-cookie', clearState);
    return response;
  };

  const state = ctx.url.searchParams.get('state') || '';
  const cookieState = ctx.cookies[google.GOOGLE_STATE_COOKIE] || '';
  if (!state || !cookieState || !auth.safeEqual(state, cookieState)) return fail('state_invalid');

  const record = await db.consumeOAuthState(ctx.env, await auth.sha256Hex(state));
  if (!record) return fail('state_invalid');

  if (ctx.url.searchParams.get('error')) {
    const response = rl(ctx, '/login?e=google_cancelled', 303);
    response.headers.append('set-cookie', clearState);
    return response;
  }

  const code = ctx.url.searchParams.get('code') || '';
  if (!code) return fail('exchange_failed');

  const pepper = await pepperFor(ctx);
  const ipHash = await auth.ipHash(ctx.ip, pepper);

  let identity;
  try {
    const { idToken } = await google.exchangeCode({
      env: ctx.env,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      redirectUri: `${ctx.base}/auth/google/callback`,
      verifier: record.code_verifier,
    });
    identity = await google.verifyIdToken({
      env: ctx.env,
      idToken,
      clientId: config.clientId,
      nonce: record.nonce,
    });
  } catch (error) {
    // رمز الخطأ فقط في السجل: لا توكن ولا سرّ ولا رمز تفويض.
    await db.audit(ctx.env, null, 'google_login_failed', '', String(error?.code || 'unknown').slice(0, 80), ipHash);
    const reason = String(error?.code || '');
    if (reason === 'id_token_email_unverified') return fail('email_unverified');
    if (reason.startsWith('id_token_')) return fail('identity_invalid');
    return fail('exchange_failed');
  }

  let user = await db.getUserByEmail(ctx.env, identity.email);
  let created = false;

  if (user) {
    // البريد نفسه لكن معرّف جوجل مختلف: الحساب مرتبط بحساب جوجل آخر.
    if (user.google_sub && user.google_sub !== identity.sub) return fail('linked_elsewhere', 403);
    if (user.status !== 'active') return fail('suspended', 403);
    if (!user.google_sub) await db.setGoogleSub(ctx.env, user.id, identity.sub);
    else if (user.email_verified !== 1) await db.markEmailVerified(ctx.env, user.id);
    user = await db.getUser(ctx.env, user.id);
  } else {
    // باب مغلق لا يُفتح من نافذة: «التسجيل مغلق» يعني مغلقاً بجوجل أيضاً.
    // الحساب القائم يدخل كما هو؛ الحساب الجديد يُرفض بالصفحة نفسها التي يراها
    // من يحاول التسجيل بالبريد، ويُسجَّل الرفض بسببه.
    if (google.googleAccountAction({ existing: false, signupClosed: await signupClosed(ctx) }) === 'refuse') {
      await db.audit(ctx.env, null, 'google_signup_refused', `email:${identity.email}`.slice(0, 120), 'signup_closed', ipHash);
      const refused = html(errorPage(ctx, 403, 'signup_closed', {
        message: {
          ar: 'التسجيل مغلق في هذه النسخة، فلن يُنشأ حساب جديد الآن. إن كان لديك حساب فسجّل الدخول بالبريد، أو اطلب حساباً من مسار التواصل أدناه.',
          en: 'Registration is closed in this release, so no new account can be created now. If you already have an account, sign in with your email, or request one from the contact path below.',
        },
        contact: await contactPath(ctx),
      }), 403);
      refused.headers.append('set-cookie', clearState);
      return refused;
    }
    // جوجل أثبت البريد، فيُحفظ مُتحقَّقاً بلا كود. والإدارة بالبريد المعلن، لا بالأسبقية.
    const adminEmail = auth.normalizeEmail(ctx.env.ADMIN_EMAIL || '');
    user = await db.createUser(ctx.env, {
      email: identity.email,
      // كلمة مرور عشوائية لا يعرفها أحد: الحساب يُدار بجوجل، ومن أراد كلمة
      // مرور يستخدم «نسيت كلمة المرور» ليعيّن واحدة.
      passwordHash: await auth.hashPassword(auth.randomToken(32)),
      displayName: identity.name,
      plan: 'free',
      isAdmin: Boolean(adminEmail) && identity.email === adminEmail,
      emailVerified: true,
      verificationRequired: false,
      googleSub: identity.sub,
    });
    created = true;
  }

  // الجلسات في D1 عبر startSession (انظر أعلى الملف)، لا في KV.
  const token = await startSession(ctx, user);
  await db.touchLogin(ctx.env, user.id);
  await db.audit(ctx.env, user, created ? 'signup_google' : 'login_google', `user:${user.id}`, '', ipHash);

  const response = redirect('/app?m=google_ok');
  response.headers.append('set-cookie', auth.cookie(auth.SESSION_COOKIE, token, { maxAge: 30 * 86400 }));
  response.headers.append('set-cookie', auth.cookie(auth.CSRF_COOKIE, auth.randomToken(24), { httpOnly: true }));
  response.headers.append('set-cookie', clearState);
  return response;
});

post(/^\/logout\/?$/, async (ctx) => {
  const token = ctx.cookies[auth.SESSION_COOKIE];
  if (token) await db.deleteSessionRow(ctx.env, await auth.sessionTokenHash(token));
  const response = redirect('/?m=logged_out');
  response.headers.append('set-cookie', auth.clearCookie(auth.SESSION_COOKIE));
  response.headers.append('set-cookie', auth.cookie(auth.CSRF_COOKIE, auth.randomToken(24), { httpOnly: true }));
  return response;
});

get(/^\/forgot\/?$/, (ctx) => html(publicViews.forgot(ctx)));

post(/^\/forgot\/?$/, async (ctx) => {
  const email = auth.normalizeEmail(ctx.form.fields.email);
  const pepper = await pepperFor(ctx);
  const limit = await db.rateLimit(ctx.env, `forgot:ip:${await auth.ipHash(ctx.ip, pepper)}`, 10, 3600);
  if (!limit.allowed) return rl(ctx, '/forgot?e=rate_limited');

  // حدّ العنوان نفسه صامت: تجاوزه لا يغيّر الرد، فلا يعرف أحد أن العنوان موجود.
  // الأثر أنه لا يُنشأ رابط جديد بعد الثالث في الساعة.
  const perEmail = await db.rateLimit(ctx.env, `forgot:email:${email}`, 3, 3600);

  const user = await db.getUserByEmail(ctx.env, email);
  if (user && user.status === 'active' && perEmail.allowed) {
    // رابط جديد يُبطل ما قبله: لا يبقى رابط قديم صالحاً في بريد قديم أو نسخة قديمة.
    await db.deleteUserResets(ctx.env, user.id);
    const token = auth.randomToken(32);
    await db.createReset(ctx.env, user.id, await auth.sha256Hex(token), db.isoIn({ minutes: 60 }));
    const link = `${ctx.base}/reset/${token}`;
    const subject = 'إعادة تعيين كلمة المرور';
    const body = `رابط إعادة تعيين كلمة المرور (صالح ساعة واحدة):\n${link}\n\nإن لم تطلبه، تجاهل هذه الرسالة.`;
    // الرابط يُسلَّم عبر قناة الحساب وحدها، ولا يُكتب في أي سجل دائم:
    // الصندوق يُقرأ للمشغّل ويخرج مع كل نسخة احتياطية، فلو دخله الرابط صار
    // نسخة ثانية من كلمة مرور مؤقتة. يُحفظ الحدث وحالة التسليم ومرجع غير سرّي.
    let delivered = false;
    try {
      await sendEmail(ctx.env, { to: user.email, subject, body });
      delivered = true;
    } catch (error) {
      console.log('password_reset_mail_failed', `user:${user.id}`);
    }
    await db.addOutbox(ctx.env, user.email, subject, delivered
      ? `أُرسل رابط إعادة تعيين إلى بريد الحساب. الرابط لا يُحفظ هنا. (مرجع: user:${user.id})`
      : `طُلب رابط إعادة تعيين، وتعذّر إرساله الآن. أعد المحاولة بعد قليل أو تواصل مع الدعم.`);
    console.log('password_reset_link_issued', `user:${user.id}`);
  }
  return rl(ctx, '/forgot?m=reset_sent');
});

get(/^\/reset\/([A-Za-z0-9_-]{16,})$/, async (ctx, params) => {
  const record = await db.getReset(ctx.env, await auth.sha256Hex(params[0]));
  if (!record || record.used_at || record.expires_at < db.nowIso()) {
    return html(errorPage(ctx, 404, 'invalid_link'), 404);
  }
  return html(publicViews.reset(ctx, params[0]));
});

post(/^\/reset\/([A-Za-z0-9_-]{16,})$/, async (ctx, params) => {
  const token = params[0];
  const record = await db.getReset(ctx.env, await auth.sha256Hex(token));
  if (!record || record.used_at || record.expires_at < db.nowIso()) {
    return html(errorPage(ctx, 404, 'invalid_link'), 404);
  }
  const password = String(ctx.form.fields.password || '');
  const confirm = String(ctx.form.fields.password2 || '');
  if (auth.passwordProblem(password)) return rl(ctx, `/reset/${token}?e=weak_password`);
  if (password !== confirm) return rl(ctx, `/reset/${token}`);

  const user = await db.getUser(ctx.env, record.user_id);
  if (!user) return html(errorPage(ctx, 404, 'invalid_link'), 404);

  await db.updatePassword(ctx.env, user.id, await auth.hashPassword(password));
  await db.markResetUsed(ctx.env, record.token_hash);
  await db.deleteUserResets(ctx.env, user.id);
  // استرجاع كلمة المرور يعني أن الحساب ربما كان مكشوفاً: كل جلسة قديمة تُبطَل،
  // فلا يبقى دخول قائم لمن سرق الجلسة قبل التغيير.
  await db.deleteUserSessions(ctx.env, user.id);
  await db.audit(ctx.env, user, 'password_reset', `user:${user.id}`);
  return rl(ctx, '/login?m=reset_done');
});

// ---------------------------------------------------------------- الرموز العامة

get(/^\/r\/([a-z0-9]{4,32})$/, async (ctx, params) => {
  // قراءة واحدة لكل مسحة: الصف يحمل الوجهة والعدّادات معاً. ذاكرة الحافة
  // جُرّبت ثم أُزيلت: العدّاد والتقييد يحتاجان الصف طازجاً في كل مسحة، فما
  // يوفّره التخزين هو الوصل بحساب المالك وحده، ولا يساوي خطر نسخة قديمة.
  const code = await db.getCodeBySlug(ctx.env, params[0]);
  if (!code) return html(await unavailablePage(ctx, params[0], 'missing', code), 404);
  if (code.owner_status !== 'active') return html(await unavailablePage(ctx, params[0], 'suspended', code), 410);
  if (!code.is_active) {
    const reason = unavailableReason(code);
    return html(await unavailablePage(ctx, params[0], reason, code), 410);
  }

  if (await blockHitFor(ctx, code)) return html(abuseViews.blockedPage(ctx, params[0]), 410);

  if (types.countsScans(code.type)) {
    const state = code;
    const scanCap = planScans(code.owner_plan || 'free');
    if (await scanRateLimited(ctx, state, code)) {
      return html(await unavailablePage(ctx, params[0], 'rate_limited', code), 429);
    }
    // العدّ لكل مسحة لا يُوقف الرد: كانت الكتابة تُضيف 150-280 مللي إلى زمن
    // فتح الرابط، فتُنفَّذ بعد إرسال الرد عبر waitUntil.
    const scanned = noteScan(ctx, code, scanCap).catch((error) => {
      console.warn('note_scan_failed', code.slug, error?.message || error);
    });
    if (ctx.executionCtx && ctx.executionCtx.waitUntil) ctx.executionCtx.waitUntil(scanned);
    else await scanned;
    // إشعار السقف بخلافه: يُطلق مرة في الشهر لكل حساب، فكلفته لا تُقاس،
    // ولا يجوز أن يعتمد على waitUntil (يمدّ عمر العامل ولا يضمن التنفيذ).
    // كتابته تزامنية، فتصل قبل الرد ولا سباق ولا انتظار في أي فحص.
    if (crossesScanCap(state, scanCap)) await noteScanCap(ctx, code, scanCap);
  }

  // رمز الصفحة يُخدم من المسار نفسه: لا قفزة إلى /p/ ولا قراءة ثانية للصف.
  if (code.type !== 'link') return serveHostedPage(ctx, code, params[0]);
  // صفحة التحذير: رمز حديث، أو مضيف غير مألوف للحساب، وحين يكون المفتاح مفعّلاً.
  if ((await interstitialEnabled(ctx)) && (await interstitialNeeded(ctx, code))) {
    // حالة الصفحة تتغيّر مع كل بلاغ وحسم، فلا تُخزَّن في أي وسيط.
    const response = withFreshCsrf(ctx, () => html(abuseViews.interstitial(ctx, code)));
    // كوكي التحذير: دليل أن هذا المتصفح رأى التحذير لهذا الرمز بعينه. بدونه
    // لا يعبر POST /continue، فلا يكفي أن يحمل الزائر توكن CSRF عاماً.
    response.headers.append('set-cookie', auth.cookie(WARN_COOKIE, code.slug, { maxAge: 600, httpOnly: true }));
    response.headers.set('cache-control', 'no-store');
    return response;
  }
  return redirect(code.destination, 302);
});

// المتابعة بعد صفحة التحذير: طلب POST بتوكن، فلا يكفي معامل في العنوان لتجاوز التحذير.
post(/^\/r\/([a-z0-9]{4,32})\/continue$/, async (ctx, params) => {
  const code = await db.getCodeBySlug(ctx.env, params[0]);
  if (!code) return html(await unavailablePage(ctx, params[0], 'missing', code), 404);
  if (code.owner_status !== 'active') return html(await unavailablePage(ctx, params[0], 'suspended', code), 410);
  if (!code.is_active) {
    const reason = unavailableReason(code);
    return html(await unavailablePage(ctx, params[0], reason, code), 410);
  }
  if (await blockHitFor(ctx, code)) return html(abuseViews.blockedPage(ctx, params[0]), 410);
  // المتابعة بعد التحذير: إعادة فحص الشرط هنا تُعيد رسم التحذير نفسه فلا يعبر
  // الزائر أبداً (حلقة). الحاجز هو كوكي التحذير الذي لا يُصدره إلا عرض التحذير
  // لهذا الرمز نفسه؛ توكن CSRF عام وحده لم يكن كافياً.
  if (code.type === 'link' && (await interstitialEnabled(ctx)) && (await interstitialNeeded(ctx, code))) {
    if (ctx.cookies[WARN_COOKIE] !== code.slug) {
      const response = withFreshCsrf(ctx, () => html(abuseViews.interstitial(ctx, code)));
      response.headers.append('set-cookie', auth.cookie(WARN_COOKIE, code.slug, { maxAge: 600, httpOnly: true }));
      response.headers.set('cache-control', 'no-store');
      return response;
    }
  }
  if (code.type !== 'link') return serveHostedPage(ctx, code, params[0]);
  return redirect(code.destination, 302);
});

// صفحة الرمز المستضافة: مسار واحد يخدم /p/ و/r/ بلا إعادة قراءة ولا تحويل.
async function serveHostedPage(ctx, code, slug) {
  ctx.pageLang = ctx.langExplicit ? ctx.lang : (code && code.lang === 'en' ? 'en' : 'ar');
  ctx.locale = ctx.pageLang;
  ctx.t = i18n.makeT(ctx.pageLang);
  ctx.texts = await contentLib.loadTexts(db, ctx.env, ctx.pageLang);
  if (!code) return html(await unavailablePage(ctx, slug, 'missing', code), 404);
  if (code.owner_status !== 'active') return html(await unavailablePage(ctx, slug, 'suspended', code), 410);
  if (!code.is_active) {
    const reason = code.paused_reason === 'plan_limit' ? 'plan_limit' : 'disabled';
    return html(await unavailablePage(ctx, slug, reason, code), 410);
  }
  if (await blockHitFor(ctx, code)) return html(abuseViews.blockedPage(ctx, slug), 410);

  ctx.noindex = code.indexed === 0;
  const data = types.parseContent(code.content);
  const renderer = pageViews.RENDERERS[code.type];
  // نوع بلا عارض ووجهة فارغة كان يعطي تحويلاً إلى /p/ نفسه: حلقة. الآن 404.
  if (!renderer) {
    if (code.destination) return redirect(code.destination, 302);
    return html(await unavailablePage(ctx, slug, 'missing', code), 404);
  }
  // الصور: تُخفى بعد انتهاء المهلة إذا كانت خطة المالك لا تتضمن صوراً.
  const ownerPhotos = Number(plan(code.owner_plan || 'free').photoLimit ?? 0) !== 0;
  if (code.type === 'menu' && !ownerPhotos && !graceActive(code.owner_grace_ends_at, db.nowIso())) {
    const stripped = { ...data, sections: (data.sections || []).map((section) => ({
      ...section,
      items: (section.items || []).map((item) => ({ ...item, image: '' })),
    })) };
    return html(renderer(ctx, code, stripped));
  }
  return html(renderer(ctx, code, data));
}

get(/^\/p\/([a-z0-9]{4,32})$/, async (ctx, params) => {
  // لا حدّ لكل عنوان على /p/: الحد كان يكتب صفاً في rate_limits مع كل فتحة صفحة،
  // وهي الكتابة الوحيدة في هذا المسار، بينما قياس 1,400 فتحة من عنوان واحد في
  // 78 ثانية لم يلقَ 429 واحداً (المتصفح لا يتجاوز 18 طلباً في الثانية أصلاً).
  // فالثمن كان مؤكداً والحماية غير قائمة. حدود /r/ وحدها تبقى كما هي.
  const code = await db.getCodeBySlug(ctx.env, params[0]);
  // لغة الصفحة: ما اختاره الزائر بالبادئة، وإلا لغة صاحب الرمز، وإلا العربية.
  if (code && code.type !== 'link') return serveHostedPage(ctx, code, params[0]);
  ctx.pageLang = ctx.langExplicit ? ctx.lang : (code && code.lang === 'en' ? 'en' : 'ar');
  ctx.locale = ctx.pageLang;
  ctx.t = i18n.makeT(ctx.pageLang);
  ctx.texts = await contentLib.loadTexts(db, ctx.env, ctx.pageLang);
  if (!code) return html(await unavailablePage(ctx, params[0], 'page_missing', code), 404);
  if (code.owner_status !== 'active') return html(await unavailablePage(ctx, params[0], 'suspended', code), 410);
  if (!code.is_active) {
    const reason = unavailableReason(code);
    return html(await unavailablePage(ctx, params[0], reason, code), 410);
  }
  if (await blockHitFor(ctx, code)) return html(abuseViews.blockedPage(ctx, params[0]), 410);
  // رمز الرابط: وجهة مباشرة من أول طلب، أو صفحة التحذير على المسار نفسه.
  if (code.type === 'link') {
    if ((await interstitialEnabled(ctx)) && (await interstitialNeeded(ctx, code))) {
      const response = withFreshCsrf(ctx, () => html(abuseViews.interstitial(ctx, code)));
      response.headers.set('cache-control', 'no-store');
      return response;
    }
    return redirect(code.destination, 302);
  }
  return serveHostedPage(ctx, code, params[0]);
});

get(/^\/v\/([a-z0-9]{4,32})\.vcf$/, async (ctx, params) => {
  const code = await db.getCodeBySlug(ctx.env, params[0]);
  // نوعان يحملان بيانات جهة اتصال: `vcard` و`card`. صفحة `card` تعرض زر «حفظ
  // جهة الاتصال» بالرابط نفسه، وكان المسار يخدم `vcard` وحده فيرد 404 على كل
  // صفحة بطاقة تعريف. الرابط قد يكون شورك أو محفوظاً في هاتف، فيجب أن يفتح.
  if (!code || (code.type !== 'vcard' && code.type !== 'card')) return html(errorPage(ctx, 404, 'file_not_found'), 404);
  if (code.owner_status !== 'active' || !code.is_active) return html(errorPage(ctx, 404, 'file_not_found'), 404);
  const data = types.parseContent(code.content);
  // `card` يسمّي الشركة `company`، وvCard يسمّيها `org`.
  const card = { ...data, org: data.org || data.company || '' };
  return new Response(types.vcardPayload(card), {
    headers: {
      'content-type': 'text/vcard; charset=utf-8',
      'content-disposition': `attachment; filename="${code.slug}.vcf"`,
      ...NO_STORE,
    },
  });
});

get(/^\/media\/(menu\/[a-z0-9-]+\.(?:jpg|png|webp))$/, async (ctx, params) => {
  if (!ctx.env.MEDIA) return new Response('غير موجود', { status: 404 });
  // الحافة كانت لا تخزّن الصور: كل فتحة قائمة تمرّ على R2 بكل صورة. الحصة
  // المجانية عشر ملايين قراءة شهرياً، وقائمة واحدة تُقرأ ٤١٧ ألف مرة تستهلكها.
  const cacheKey = new Request(`${ctx.base}/__media-cache/${params[0]}`, { method: 'GET' });
  const cached = await caches.default.match(cacheKey);
  if (cached) {
    const hit = new Response(cached.body, { status: 200, headers: cached.headers });
    hit.headers.set('x-media-cache', 'HIT');
    return hit;
  }
  const object = await ctx.env.MEDIA.get(params[0]);
  if (!object) return new Response('غير موجود', { status: 404 });
  const headers = {
    'content-type': object.httpMetadata?.contentType || 'application/octet-stream',
    'cache-control': 'public, max-age=31536000, immutable',
    'cdn-cache-control': 'max-age=31536000',
    'x-content-type-options': 'nosniff',
    'x-media-cache': 'MISS',
  };
  const response = new Response(object.body, { headers });
  try {
    const forCache = new Response(response.clone().body, { status: 200, headers: { ...headers, 'x-media-cache': 'HIT' } });
    if (ctx.executionCtx && ctx.executionCtx.waitUntil) ctx.executionCtx.waitUntil(caches.default.put(cacheKey, forCache));
    else await caches.default.put(cacheKey, forCache);
  } catch (error) {
    console.warn('media_cache_put_failed', error?.message || error);
  }
  return response;
});

// ---------------------------------------------------------------- لوحة التحكم


// إشعار المشترك بإيقاف رمزه: السبب بلا هوية المبلّغ، والرمز، وما يفعله الآن.
// الملاحظة الداخلية تُمرَّر إلى القاعدة ولا تصل إلى أي عرض للمشترك.
async function notifyCodePaused(env, { owner, code, reasonAr, reasonEn, note }) {
  const href = `/appeal?code=${encodeURIComponent(code.slug)}`;
  return db.addNotice(env, {
    userId: owner.id,
    codeId: code.id,
    kind: 'code_paused',
    titleAr: 'أُوقف أحد رموزك بعد بلاغ',
    titleEn: 'One of your codes was paused after a report',
    bodyAr: `الرمز «${code.name}» (${code.slug}) أُوقف بعد بلاغ. السبب المسجّل: ${reasonAr}. `
      + 'الرابط القصير والصفحة المستضافة يعيدان 410 الآن. '
      + 'إن رأيت أن القرار غير صحيح، أرسل تظلّماً من الزر أدناه واذكر ما يوضح السياق.',
    bodyEn: `The code "${code.name}" (${code.slug}) was paused after a report. Recorded reason: ${reasonEn}. `
      + 'The short link and the hosted page now return 410. '
      + 'If you believe this is wrong, send an appeal from the button below with the context you want reviewed.',
    actionHref: href,
    internalNote: note || '',
  });
}



// ---------------------------------------------------------------- مُنشئ الخطط

const QUOTE_CONFIG_KEY = 'quote_config';
async function loadQuoteConfig(env) {
  try {
    const raw = await db.getSetting(env, QUOTE_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

const comboFromQuery = (params) => {
  const combo = {};
  for (const key of ITEMS) combo[key] = Number(params.get(key) || 0);
  return combo;
};

const moneyText = (value, locale) => (locale === 'en' ? '$' + Number(value).toFixed(2) : Number(value).toFixed(2) + '$');

// القيم الافتراضية: حدود أرخص خطة مدفوعة («البداية») بالحرف، كي تفتح الصفحة على سعرها بالضبط لا على صفر.
const DEFAULT_COMBO = { codes: 25, items: 100, storageMb: 100, scans: 100000, analyticsDays: 90, seats: 1, domains: 0 };
const starterCombo = (plans) => {
  const starter = (plans || []).find((p) => p.key === 'starter');
  if (!starter) return { ...DEFAULT_COMBO };
  const limits = planLimitsOf(starter);
  const combo = {};
  for (const key of ITEMS) combo[key] = Number(limits[key]) >= 0 ? Number(limits[key]) : DEFAULT_COMBO[key];
  return combo;
};


// ---------------------------------------------------------------- الإدارة: معدلات التسعير

get(/^\/admin\/quote\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const plans = await db.listPlans(ctx.env);
  const config = await loadQuoteConfig(ctx.env);
  const q = ctx.url.searchParams;
  return html(adminViews.adminQuote(ctx, { plans, config, saved: q.get('m') === 'quote_saved', error: q.get('e') || '' }));
});

// تشغيل مهمة الصيانة الآن بدل انتظار 02:17: المجدول وحده لا يُختبر يدوياً،
// وقد قضينا يوماً نصدّق ميزة لم تُنفَّذ ولا مرة على المعاينة.
post(/^\/admin\/maintenance\/run$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const started = Date.now();
  let summary = null;
  let failure = '';
  try {
    summary = await runMaintenance(ctx.env);
  } catch (error) {
    failure = error?.message || String(error);
  }
  const ms = Date.now() - started;
  await db.audit(ctx.env, ctx.user, 'maintenance_run', 'manual', failure ? `failed: ${failure}` : JSON.stringify(summary));
  // نص خام لا صفحة: هذا مسار تشغيلي يُقرأ في الطرفية، ولا يحتاج قالباً.
  return text(JSON.stringify({ ok: !failure, ms, summary, failure }, null, 2), failure ? 500 : 200);
});

post(/^\/admin\/quote\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const plans = await db.listPlans(ctx.env);
  const config = {};
  for (const plan of plans) {
    if (plan.key === 'free') continue;
    const entry = {};
    for (const key of ITEMS) {
      const limit = String(ctx.form.fields[`limit_${plan.key}_${key}`] ?? '').trim();
      const rate = String(ctx.form.fields[`rate_${plan.key}_${key}`] ?? '').trim();
      if (limit === '' && rate === '') continue;
      entry[key] = {};
      if (limit !== '') {
        const n = Number(limit);
        if (!Number.isFinite(n) || n < -1) return redirect('/admin/quote?e=quote_bad_number');
        entry[key].limit = n;
      }
      if (rate !== '') {
        const n = Number(rate);
        if (!Number.isFinite(n) || n < 0) return redirect('/admin/quote?e=quote_bad_number');
        entry[key].rate = n;
      }
    }
    if (Object.keys(entry).length) config[plan.key] = entry;
  }
  await db.setSetting(ctx.env, QUOTE_CONFIG_KEY, JSON.stringify(config));
  await db.audit(ctx.env, ctx.user, 'quote_config_saved', 'settings:quote_config', `${Object.keys(config).length} plans`);
  return redirect('/admin/quote?m=quote_saved');
});

get(/^\/plan\/?$/, async (ctx) => {
  const plans = await db.listPlans(ctx.env);
  const period = ctx.url.searchParams.get('period') === 'annual' ? 'annual' : 'monthly';
  const touched = ITEMS.some((key) => ctx.url.searchParams.has(key));
  const combo = touched ? comboFromQuery(ctx.url.searchParams) : starterCombo(plans);
  const check = validateCombo(combo);
  const config = await loadQuoteConfig(ctx.env);
  const quote = check.ok ? quoteCombo({ plans, combo, period, config }) : null;
  // رسالة واتساب تحمل أرقام الخادم لا أرقام العميل.
  let waHref = '';
  if (quote && !quote.free) {
    const lines = ITEMS.map((key) => `${key}: ${combo[key]}`).join('\n');
    const text = `طلب خطة من رمز\n${lines}\nالمدة: ${period === 'annual' ? 'سنوي' : 'شهري'}\nالسعر المحسوب: ${moneyText(quote.price, 'ar')} (${quote.planKey})`;
    waHref = `https://wa.me/967773180974?text=${encodeURIComponent(text)}`;
  }
  return html(planBuilder(ctx, { plans, combo, period, quote, errors: check.errors, touched, waHref, paymentsOn: PAYMENTS_ENABLED }));
});

get(/^\/api\/plan-quote\/?$/, async (ctx) => {
  const plans = await db.listPlans(ctx.env);
  const period = ctx.url.searchParams.get('period') === 'annual' ? 'annual' : 'monthly';
  const touched = ITEMS.some((key) => ctx.url.searchParams.has(key));
  const combo = touched ? comboFromQuery(ctx.url.searchParams) : starterCombo(plans);
  const check = validateCombo(combo);
  if (!check.ok) {
    return json({ ok: false, errors: check.errors, price: 0, text: '—' }, 400);
  }
  const config = await loadQuoteConfig(ctx.env);
  const quote = quoteCombo({ plans, combo, period, config });
  const debug = ctx.url.searchParams.get('debug') === '1'
    ? { plans: plans.map((p) => ({ key: p.key, price: p.price_monthly, limits: planLimitsOf(p) })) }
    : undefined;
  return json({ ok: true, price: quote.price, planKey: quote.planKey, text: moneyText(quote.price, ctx.locale), debug });
});

get(/^\/support\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const q = ctx.url.searchParams;
  const tickets = await db.listTicketsForUser(ctx.env, ctx.user.id);
  return html(appViews.supportPage(ctx, { tickets, sent: q.get('m') === 'ticket_sent', error: q.get('e') || '' }));
});

post(/^\/support\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'support', 5, 3600);
  if (limited) return limited;
  const subject = String(ctx.form.fields.subject || '').trim().slice(0, 160);
  const message = String(ctx.form.fields.message || '').trim().slice(0, 4000);
  if (message.length < 10 || subject.length < 3) return redirect('/support?e=ticket_short');
  const ref = `SUP-${newActionRef().slice(4)}`;
  await db.addTicket(ctx.env, { ref, userId: ctx.user.id, email: ctx.user.email, subject, message });
  await db.audit(ctx.env, ctx.user, 'support_ticket', `ticket:${ref}`, subject);
  const to = ctx.env.ADMIN_EMAIL;
  if (to) await db.addOutbox(ctx.env, to, 'تذكرة دعم جديدة', `${ref} — ${subject}\n\n${message.slice(0, 800)}`);
  return redirect('/support?m=ticket_sent');
});

post(/^\/admin\/tickets\/(\d+)\/reply$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const ticket = await db.getTicket(ctx.env, Number(params[0]));
  if (!ticket) return redirect('/admin/reports?e=not_found');
  const reply = String(ctx.form.fields.reply || '').trim().slice(0, 4000);
  if (reply.length < 3) return redirect('/admin/reports?e=ticket_reply_required');
  const close = String(ctx.form.fields.close || '') === '1';
  await db.replyTicket(ctx.env, ticket.id, { reply, status: close ? 'closed' : 'answered', adminId: ctx.user.id });
  if (ticket.email) await db.addOutbox(ctx.env, ticket.email, 'رد على تذكرتك', `${ticket.ref} — ${ticket.subject}\n\n${reply}`);
  await db.audit(ctx.env, ctx.user, 'support_reply', `ticket:${ticket.ref}`, close ? 'closed' : 'answered');
  return redirect('/admin/reports?m=ticket_answered');
});

get(/^\/appeal\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const q = ctx.url.searchParams;
  const slug = String(q.get('code') || '').slice(0, 60);
  const mine = await db.listAppealsForUser(ctx.env, ctx.user.id);
  return html(appViews.appealPage(ctx, { slug, appeals: mine, sent: q.get('m') === 'appeal_sent', error: q.get('e') || '' }));
});

post(/^\/appeal\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'appeal', 5, 3600);
  if (limited) return limited;
  const slug = String(ctx.form.fields.code || '').slice(0, 60);
  const message = String(ctx.form.fields.message || '').trim().slice(0, 2000);
  if (message.length < 10) return redirect(`/appeal?e=appeal_short&code=${encodeURIComponent(slug)}`);
  const code = slug ? await db.getCodeBySlug(ctx.env, slug) : null;
  const ref = `APL-${newActionRef().slice(4)}`;
  await db.addAppeal(ctx.env, {
    ref,
    userId: ctx.user.id,
    codeId: code && code.user_id === ctx.user.id ? code.id : null,
    slug,
    message,
  });
  await db.audit(ctx.env, ctx.user, 'appeal_sent', `appeal:${ref}`, slug);
  const to = ctx.env.ADMIN_EMAIL;
  if (to) {
    await db.addOutbox(ctx.env, to, 'تظلّم جديد من مشترك',
      `تظلّم ${ref} على الرمز ${slug || '(بلا رمز)'}.\n\n${message.slice(0, 800)}`);
  }
  return redirect('/appeal?m=appeal_sent');
});

post(/^\/app\/notices\/(\d+)\/read$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  await db.markNoticeRead(ctx.env, Number(params[0]), ctx.user.id);
  return redirect('/app');
});

get(/^\/app\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const codes = await db.listCodes(ctx.env, ctx.user.id);
  const used = codes.length;
  const limit = planLimit(ctx.user.plan);
  const totalScans = codes.reduce((sum, code) => sum + (code.scans_total || 0), 0);
  const pending = await db.pendingPlanRequest(ctx.env, ctx.user.id);
  const notices = await db.listNotices(ctx.env, ctx.user.id);
  const unread = notices.filter((n) => !n.read_at);
  return html(appViews.dashboard(ctx, { codes, used, limit, totalScans, pendingRequest: pending, notices: unread }));
});

get(/^\/app\/new\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const used = await db.countCodes(ctx.env, ctx.user.id);
  return html(appViews.newTypeChooser(ctx, { used, limit: planLimit(ctx.user.plan) }));
});

get(/^\/app\/new\/(link|menu|card|links|wifi|vcard)$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const used = await db.countCodes(ctx.env, ctx.user.id);
  const limit = planLimit(ctx.user.plan);
  return html(appViews.codeForm(ctx, {
    kind: params[0],
    data: {},
    uploadsEnabled: Boolean(ctx.env.MEDIA) && planAllowsPhotos(ctx),
    // الحد يُعلن قبل الكتابة لا بعدها: الزائر يرى اللافتة ولا يفقد ما كتبه.
    atLimit: limit >= 0 && used >= limit,
    used,
    limit,
  }));
});

post(/^\/app\/new\/(link|menu|card|links|wifi|vcard)$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const kind = params[0];
  const name = String(ctx.form.fields.name || '').trim().slice(0, 60);
  const errors = [];
  if (!name) errors.push('اسم الرمز مطلوب.');

  let uploaded = [];
  let photoDenied = false;
  // رمز سبب الرفض كما أعاده الخادم، يظهر في الصفحة كي يُقرأ لا يُخمَّن.
  let photoReason = '';
  if ((kind === 'menu' || kind === 'card') && Object.keys(ctx.form.files).length) {
    const stored = await storeUploads(ctx, ctx.form.files, ctx.form.fields);
    uploaded = stored.uploaded;
    if (stored.error) errors.push(stored.error);
    if (stored.code) photoReason = stored.code;
    if (stored.denied) photoDenied = true;
  }

  const { data, errors: fieldErrors } = types.validate(kind, ctx.form.fields);
  errors.push(...fieldErrors);
  // صورة من حساب بلا صور: 403 قبل أي كتابة، سواء جاءت مرفوعة أو في حقل الرابط.
  if ((kind === 'menu' || kind === 'card') && (photoDenied || (!planAllowsPhotos(ctx) && countMenuImages(data) > 0))) {
    return photoDeniedPage(ctx, uploaded);
  }
  if (errors.length) {
    await deleteMedia(ctx, uploaded);
    return formOrError(ctx, { kind, data, errors, photoReason });
  }

  // الحدّ يُفحص على المحتوى المُتحقَّق منه: صور مرفوعة أو روابط صور، كلها صور.
  if (kind === 'menu' || kind === 'card') {
    const refused = await photoGate(ctx, { incoming: countMenuImages(data) });
    if (refused) {
      await deleteMedia(ctx, uploaded);
      return formOrError(ctx, { kind, data, errors: [refused] });
    }
  }

  // الحجب يُفحص قبل الإنشاء: وجهة الرابط، وكل عنوان خارجي في محتوى الصفحة.
  const entries = await db.listBlocklistCached(ctx.env);
  const targets = kind === 'link' ? [data.destination] : collectUrls(data);
  const hit = targets.map((url) => findBlock(entries, url)).find(Boolean);
  if (hit) {
    await deleteMedia(ctx, uploaded);
    return formOrError(ctx, {
      kind, data,
      errors: [`الوجهة مدرجة في قائمة الحجب (${hit.pattern}). جرّب وجهة أخرى أو راجع سياسة الاستخدام المقبول.`],
    });
  }

  // حد إنشاء الرموز: يمنع حساباً جديداً من توليد مئات الروابط في دقيقة.
  const burst = await db.rateLimit(ctx.env, `code:u:${ctx.user.id}:m`, 10, 60);
  if (!burst.allowed) return redirect('/app?e=rate_limited');
  const hourly = await db.rateLimit(ctx.env, `code:u:${ctx.user.id}:h`, 120, 3600);
  if (!hourly.allowed) return redirect('/app?e=rate_limited');

  const destination = kind === 'link' ? data.destination : '';
  const content = kind === 'link' ? '{}' : types.dumpContent(data);
  const limit = planLimit(ctx.user.plan);
  const result = await db.createCodeWithinLimit(ctx.env, {
    userId: ctx.user.id, limit, name, type: kind, destination, content,
  });

  if (result.limited) {
    await deleteMedia(ctx, uploaded);
    return redirect('/app?e=limit');
  }
  await db.audit(ctx.env, ctx.user, 'code_created', `code:${result.code.id}`, `${kind} ${name}`);
  return redirect(`/app/codes/${result.code.id}?m=code_created`);
});

// تصدير الرموز: ملف واحد يفتح في Excel بالعربية، وفيه ما يكفي لنقل الرموز
// إلى حساب آخر أو لنسخة احتياطية. الأعمدة ثابتة الأسماء كي يصلح ما صدّرناه
// للاستيراد ثانية.
get(/^\/app\/codes\/export\.csv$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const rows = await db.listCodes(ctx.env, ctx.user.id);
  const columns = [
    ['name', 'الاسم'],
    ['type', 'النوع'],
    ['destination', 'الوجهة'],
    ['slug', 'الرابط القصير'],
    ['status', 'الحالة'],
    ['scans_total', 'المسحات'],
    ['created_at', 'تاريخ الإنشاء (UTC+03)'],
  ];
  // القيم بلغة الواجهة وتاريخ بتوقيت المستخدم: الترويسة عربية والقيم كانت
  // إنجليزية، والتواريخ UTC بينما الشاشة +03 — ملف يُفتح في Excel فيتناقض.
  const localTime = (iso) => {
    const t = Date.parse(String(iso || ''));
    if (!Number.isFinite(t)) return String(iso || '');
    return new Date(t + 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16);
  };
  const TYPE_AR = { link: 'رابط', menu: 'قائمة', card: 'بطاقة', links: 'روابط', wifi: 'واي فاي', vcard: 'بطاقة اتصال' };
  const data = rows.map((row) => ({
    name: row.name,
    type: TYPE_AR[row.type] || row.type,
    destination: row.destination || '',
    slug: `/r/${row.slug}`,
    status: row.is_active ? 'مفعّل' : 'موقوف',
    scans_total: Number(row.scans_total || 0),
    created_at: localTime(row.created_at),
  }));
  return new Response(toCsv(data, columns), {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="ramz-codes-${db.nowIso().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
});

get(/^\/app\/codes\/import\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const used = await db.countCodes(ctx.env, ctx.user.id);
  const limit = Number(plan(ctx.user.plan).codeLimit ?? 0);
  return html(appViews.codesImport(ctx, { used, limit, result: null }));
});

post(/^\/app\/codes\/import\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const used = await db.countCodes(ctx.env, ctx.user.id);
  const limit = Number(plan(ctx.user.plan).codeLimit ?? 0);
  const upload = ctx.form.files && ctx.form.files.csv;
  let text = String(ctx.form.fields.csv || '');
  if (upload && typeof upload.text === 'function') text = await upload.text();
  if (!text.trim()) {
    return html(appViews.codesImport(ctx, { used, limit, result: { created: [], skipped: [], empty: true } }), 400);
  }
  const parsed = readCodeRows(text);
  const created = [];
  const skipped = [];
  for (const row of parsed.rows) {
    if (created.length >= 500) { skipped.push({ name: row.name, reason: 'too_many' }); continue; }
    // الاستيراد ينشئ رموز روابط فقط: بقية الأنواع تحتاج محتوى لا يحمله ملف بسيط،
    // وإنشاء رمز ناقص أسوأ من تخطّيه بسببه.
    if (row.type !== 'link') { skipped.push({ name: row.name, reason: 'unsupported_type', type: row.type }); continue; }
    const destination = String(row.destination || '').trim();
    if (!/^https?:\/\/[^\s]+$/i.test(destination)) { skipped.push({ name: row.name, reason: 'bad_destination' }); continue; }
    const result = await db.createCodeWithinLimit(ctx.env, {
      userId: ctx.user.id,
      limit,
      name: row.name || destination.slice(0, 60),
      type: 'link',
      destination: destination.slice(0, 2000),
      content: '{}',
    });
    if (result.limited) { skipped.push({ name: row.name, reason: 'plan_limit' }); continue; }
    created.push({ name: row.name, slug: result.code.slug });
  }
  if (created.length) {
    await db.audit(ctx.env, ctx.user, 'codes_imported', `user:${ctx.user.id}`,
      `created=${created.length} skipped=${skipped.length}`);
  }
  const afterUsed = await db.countCodes(ctx.env, ctx.user.id);
  return html(appViews.codesImport(ctx, {
    used: afterUsed,
    limit,
    result: { created, skipped, empty: false, hadHeader: parsed.hadHeader },
  }));
});

get(/^\/app\/codes\/(\d+)$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  // إحصاء مجمّع: لا جدول مسحات فردية. الخطة المجانية ترى الإجمالي فقط.
  const summary = types.countsScans(code.type) ? await db.scanSummary(ctx.env, code.id) : null;
  return html(appViews.codeDetail(ctx, {
    code,
    stats: summary,
    detailed: Boolean(ctx.user) && String(ctx.user.plan || 'free') !== 'free',
    payloadText: payloadFor(ctx, code),
  }));
});

get(/^\/app\/codes\/(\d+)\/edit$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  const locked = enforcementDenied(ctx, code);
  if (locked) return locked;
  // وجهة رمز الرابط محفوظة في العمود لا في المحتوى، فكان النموذج يُرسم بوجهة
  // فارغة: من يفتح رمزه لتغيير اسمه فقط يُرفض بـ«الوجهة يجب أن تكون رابطاً».
  const editData = code.type === 'link'
    ? { destination: code.destination || '' }
    : types.parseContent(code.content);
  return html(appViews.codeForm(ctx, {
    kind: code.type, data: editData, code,
    uploadsEnabled: Boolean(ctx.env.MEDIA) && planAllowsPhotos(ctx),
  }));
});

post(/^\/app\/codes\/(\d+)\/edit$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'codeedit', 120, 900);
  if (limited) return limited;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  const locked = enforcementDenied(ctx, code);
  if (locked) return locked;

  const name = String(ctx.form.fields.name || '').trim().slice(0, 60);
  const errors = [];
  if (!name) errors.push('اسم الرمز مطلوب.');

  let uploaded = [];
  let photoDeniedEdit = false;
  let photoReason = '';
  // البطاقة تُعدَّل من هنا أيضاً، وصورتها تمرّ بالمسار نفسه: كان الشرط على
  // 'menu' وحده، فحفظ بطاقة بصورة يُنشئها بلا صورة ويترك content.photo فارغاً.
  if ((code.type === 'menu' || code.type === 'card') && Object.keys(ctx.form.files).length) {
    const stored = await storeUploads(ctx, ctx.form.files, ctx.form.fields, { exceptCodeId: code.id });
    uploaded = stored.uploaded;
    if (stored.error) errors.push(stored.error);
    if (stored.code) photoReason = stored.code;
    if (stored.denied) photoDeniedEdit = true;
  }

  const { data, errors: fieldErrors } = types.validate(code.type, ctx.form.fields);
  errors.push(...fieldErrors);
  // الرفض لإضافة صورة جديدة فقط. حساب هبطت خطته وما زالت صوره في القاعدة
  // يستطيع تعديل قائمته كما هي، وإلا صار محبوساً بلا مخرج ولا حقل يزيل به الصورة.
  const storedContent = types.parseContent(code.content);
  const photosBefore = code.type === 'menu' ? Math.max(countMenuImages(storedContent), types.mediaKeys(storedContent).size) : 0;
  if ((code.type === 'menu' || code.type === 'card')
    && (photoDeniedEdit
      || (!planAllowsPhotos(ctx) && Math.max(countMenuImages(data), types.mediaKeys(data).size) > photosBefore))) {
    return photoDeniedPage(ctx, uploaded);
  }
  if (errors.length) {
    await deleteMedia(ctx, uploaded);
    return html(appViews.codeForm(ctx, {
      kind: code.type, data: types.parseContent(code.content), code, errors, fields: ctx.form.fields,
      uploadsEnabled: Boolean(ctx.env.MEDIA) && planAllowsPhotos(ctx), photoReason,
    }), 400);
  }

  const entries = await db.listBlocklistCached(ctx.env);
  const targets = code.type === 'link' ? [data.destination] : collectUrls(data);
  const hit = targets.map((url) => findBlock(entries, url)).find(Boolean);
  if (hit) {
    await deleteMedia(ctx, uploaded);
    return html(appViews.codeForm(ctx, {
      kind: code.type, data: types.parseContent(code.content), code, fields: ctx.form.fields,
      uploadsEnabled: Boolean(ctx.env.MEDIA) && planAllowsPhotos(ctx),
      errors: [`الوجهة مدرجة في قائمة الحجب (${hit.pattern}).`],
    }), 400);
  }

  if (code.type === 'menu' || code.type === 'card') {
    // الحدّ يُحسب على الصور المضافة في هذا الطلب، لا على كل صور الرمز: الصور
    // المحفوظة ملك صاحبها ولا تُحتسب عليه مرة ثانية عند كل تعديل.
    const refused = await photoGate(ctx, {
      incoming: Math.max(0, Math.max(countMenuImages(data), types.mediaKeys(data).size) - photosBefore),
      exceptCodeId: code.id,
    });
    if (refused) {
      await deleteMedia(ctx, uploaded);
      return html(appViews.codeForm(ctx, {
        kind: code.type, data: types.parseContent(code.content), code, fields: ctx.form.fields,
        uploadsEnabled: Boolean(ctx.env.MEDIA) && planAllowsPhotos(ctx), errors: [refused],
      }), 400);
    }
  }

  const oldContent = types.parseContent(code.content);
  const newContent = code.type === 'link' ? {} : data;
  const destination = code.type === 'link' ? data.destination : '';
  await db.updateCode(ctx.env, code.id, {
    name,
    destination,
    content: types.dumpContent(newContent),
  });

  const oldKeys = types.mediaKeys(oldContent);
  const newKeys = types.mediaKeys(newContent);
  await deleteMedia(ctx, [...oldKeys].filter((key) => !newKeys.has(key)));

  await db.audit(ctx.env, ctx.user, 'code_updated', `code:${code.id}`, code.type);
  return redirect(`/app/codes/${code.id}?m=code_updated`);
});

// قواعد العدد العربية: 1 مفرد، 2 مثنى، 3-10 جمع، 11+ تمييز منصوب.
const arCodePlural = (n) => (n === 1 ? 'رمز نشط' : n === 2 ? 'رمزان نشطان' : n >= 3 && n <= 10 ? 'رموز نشطة' : 'رمزاً نشطاً');

post(/^\/app\/codes\/(\d+)\/toggle$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'codetoggle', 120, 900);
  if (limited) return limited;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  const locked = enforcementDenied(ctx, code);
  if (locked) return locked;
  const next = code.is_active ? 0 : 1;
  // التفعيل فوق حدّ الخطة مرفوض: الإيقاف الذي تفرضه الخطة كان يُلغى بضغطة واحدة،
  // فيتجاوز المستخدم حدّه كل يوم بين تشغيلين للصيانة. الإيقاف يبقى متاحاً دائماً.
  if (next === 1) {
    const limit = Number(planLimit(ctx.user.plan));
    const used = Number(await db.countActiveCodes(ctx.env, ctx.user.id));
    if (limit >= 0 && used >= limit) {
      return html(errorPage(ctx, 403, { ar: 'تجاوزت حدّ خطتك', en: 'You are over your plan limit' }, {
        message: {
          ar: `خطتك تسمح بـ${limit} ${arCodePlural(limit)}، ولديك ${used} نشطاً. احذف رمزاً أو ارقِ خطتك، ثم أعد المحاولة.`,
          en: `Your plan allows ${limit} active codes and you have ${used}. Delete a code or upgrade your plan, then try again.`,
        },
        contact: ctx.contact || null,
      }), 403);
    }
  }
  await db.updateCode(ctx.env, code.id, { is_active: next });
  await db.audit(ctx.env, ctx.user, next ? 'code_published' : 'code_unpublished', `code:${code.id}`);
  return redirect(`/app/codes/${code.id}?m=${next ? 'code_enabled' : 'code_disabled'}`);
});

// الفهرسة قرار صاحب الرمز: يُقرأ من الصندوق ويُطبَّق على الطلب التالي مباشرة،
// بلا انتظار نشر ولا إعادة بناء.
post(/^\/app\/codes\/(\d+)\/indexing$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  const locked = enforcementDenied(ctx, code);
  if (locked) return locked;
  const next = ctx.form.fields.indexed ? 1 : 0;
  await db.updateCode(ctx.env, code.id, { indexed: next });
  await db.audit(ctx.env, ctx.user, next ? 'code_indexing_on' : 'code_indexing_off', `code:${code.id}`);
  return redirect(`/app/codes/${code.id}?m=${next ? 'indexing_on' : 'indexing_off'}`);
});

post(/^\/app\/codes\/(\d+)\/delete$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'codedelete', 30, 900);
  if (limited) return limited;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  // القرار النهائي لا يُرفع بالحذف: الحذف يمحو الرمز وسجله، فيصير القرار بلا أثر.
  if (code.enforce_action_id && Number(code.enforce_final_flag || 0) === 1) {
    return html(errorPage(ctx, 409, { ar: 'الرمز موقوف بقرار نهائي', en: 'This code is stopped by a final decision' }, {
      message: {
        ar: `لا يمكن حذف رمز صدر فيه قرار نهائي. المرجع ${code.enforce_ref || ''}. راسل المشغّل للاستئناف.`,
        en: `A code under a final decision cannot be deleted. Reference ${code.enforce_ref || ''}. Contact the operator to appeal.`,
      },
      contact: { url: lp(ctx, `/abuse?slug=${code.slug}`), label: ctx.lang === 'en' ? 'Contact the operator' : 'راسل المشغّل' },
    }), 409);
  }
  const content = types.parseContent(code.content);
  await db.deleteCode(ctx.env, code.id);
  await deleteMedia(ctx, types.mediaKeys(content));
  await db.audit(ctx.env, ctx.user, 'code_deleted', `code:${code.id}`, code.name);
  return redirect('/app?m=code_deleted');
});

get(/^\/app\/codes\/(\d+)\/qr\.png$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return new Response('غير موجود', { status: 404 });
  // المقاس بالبكسل: ١٠٢٤ أو ٢٠٤٨ أو ٤٠٩٦، والافتراضي للتنزيل ٢٠٤٨.
  // الصورة تُنتَج بالعرض المطلوب تماماً، والقياس المطبوع محسوب منه لا مُدّعى.
  // بلا ?size يُخدم المقاس المحفوظ في التصميم، لا مقاس ثابت: الوعد في اللوحة
  // هو المقاس المختار، والملف يجب أن يكون هو.
  const design = designFor(code);
  const requested = Number(ctx.url.searchParams.get('size'));
  // سقف صلب على تنقيط الخادم: ٤٠٩٦ في عامل واحد يقترب من حد الذاكرة (1102)،
  // والتنزيل الكبير يُركَّب في المتصفح من SVG. هذا السقف في الكود لا في اللوحة.
  const MAX_SERVER_PNG = 1024;
  const wanted = DESIGN_SIZES.includes(requested)
    ? requested
    : (design && DESIGN_SIZES.includes(design.exportSize) ? design.exportSize : DEFAULT_DESIGN_SIZE);
  const size = Math.min(wanted, MAX_SERVER_PNG);
  const png = await qrPng(payloadFor(ctx, code), { pixelSize: size, border: design ? design.quietZone : 4, design });
  const download = ctx.url.searchParams.get('download') === '1';
  // التنزيل يعطي PNG فعلاً: من ينزّله ليطبعه أو يرفعه على منصة تشترط PNG
  // يحتاج ملفاً بامتداده الصحيح. كان هذا السطر يحوّل الطلب إلى SVG، فيصل
  // الملف بامتداد .png وصيغة أخرى. SVG يبقى مساراً مستقلاً يختاره المستخدم.
  return new Response(png, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'no-store',
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="qr-${code.slug}-${size}.png"`,
      'x-qr-pixels': String(size),
      'x-qr-print-cm': String(printSizeCm(size)),
    },
  });
});

get(/^\/app\/codes\/(\d+)\/qr\.svg$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return new Response('غير موجود', { status: 404 });
  // العرض الفيزيائي: ?mm= يعطي عرضاً بالمليمتر ليطبعه العميل بمقاسه الحقيقي.
  const mm = Number(ctx.url.searchParams.get('mm'));
  const widthMm = Number.isFinite(mm) && mm >= 20 && mm <= 2000 ? Math.round(mm) : 0;
  // ?size مثل PNG: عرض بالبكسل من المقاسات المدعومة، ومقاس الطباعة محسوب منه
  // بـ 300 نقطة/بوصة لا مُدّعى.
  const requestedSvg = Number(ctx.url.searchParams.get('size'));
  const pixelSize = DESIGN_SIZES.includes(requestedSvg) ? requestedSvg : 0;
  const design = designFor(code);
  // ?bare=1 بلا نص الإطار: القالب الذي يرسمه المتصفح على canvas ويضيف النص بنفسه.
  const frame = ctx.url.searchParams.get('bare') !== '1';
  const svg = qrSvg(payloadFor(ctx, code), { modulePx: 10, widthMm, pixelSize, border: design ? design.quietZone : 4, design, frame });
  const download = ctx.url.searchParams.get('download') === '1';
  const px = pixelSize || 0;
  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'no-store',
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="qr-${code.slug}-${px || 'mm'}.svg"`,
      ...(px ? { 'x-qr-pixels': String(px), 'x-qr-print-cm': String(printSizeCm(px)) } : {}),
    },
  });
});

// حفظ تصميم الرمز: للمالك وحده، وبعد فحص القواعد التي تحفظ قابلية المسح.
// معاينة حيّة للتصميم: ترسم الرمز من قيم المقابض كما هي الآن، بلا حفظ وبلا
// كتابة. المعاينة هي الرمز نفسه لا مربع لون بجانبه.
get(/^\/app\/codes\/(\d+)\/preview\.svg$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return new Response('not found', { status: 404 });
  const q = ctx.url.searchParams;
  const hex = (value, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? String(value) : fallback);
  const quiet = Math.max(4, Math.min(16, Number(q.get('quiet')) || 4));
  const dot = ['rounded', 'dots'].includes(q.get('dot')) ? q.get('dot') : 'square';
  const design = {
    foreground: hex(q.get('fg'), '#111827'),
    background: hex(q.get('bg'), '#ffffff'),
    dotShape: dot,
    quietZone: quiet,
    exportSize: 2048,
    frameTextAr: '',
    frameTextEn: '',
  };
  const svg = qrSvg(payloadFor(ctx, code), { modulePx: 10, border: quiet, design });
  return new Response(svg, {
    headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store' },
  });
});

post(/^\/app\/codes\/(\d+)\/design$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'codedesign', 120, 900);
  if (limited) return limited;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  const locked = enforcementDenied(ctx, code);
  if (locked) return locked;

  // النموذج يرسل حقولاً مسمّاة (fg, bg, quiet, ...) لا كائناً واحداً. كان المسار
  // يقرأ حقل design وحده، فلا يجد شيئاً، فيحفظ الافتراضيات ويحوّل بـ303: حفظ
  // بلا أثر. الآن يُقبل الشكلان، ويُرفض الطلب إن لم يصل تصميم مفهوم.
  const fields = ctx.form.fields || {};
  const hasNamed = ['fg', 'bg', 'quiet', 'size', 'dot', 'corner'].some((key) => fields[key] !== undefined);
  let design;
  if (hasNamed) {
    const num = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
    design = {
      foreground: String(fields.fg || '').trim() || '#111827',
      background: String(fields.bg || '').trim() || '#ffffff',
      dotShape: fields.dot === 'rounded' || fields.dot === 'dots' ? fields.dot : 'square',
      // شكل الزوايا لا يصل إلى الرسم (SVG متطابق بين الحالتين)، فالحقل أُزيل من
      // النموذج ويُحفظ مربعاً حتى يُبنى فعلاً. design.js يظل يقرأ القديم.
      cornerShape: 'square',
      // الشعار غير قابل للضبط من الواجهة: لا يوجد رفع للشعار، فالخانة أُزيلت
      // من النموذج. القيمة تُحفظ فارغة حتى توجد مهمة الشعار كاملة (رفع + مستوى
      // تصحيح أعلى للرمز). design.js يظل يقرأ التصاميم القديمة إن وُجدت.
      logoKey: '',
      logoSize: 0,
      quietZone: num(fields.quiet, 4),
      frameText: String(fields.frame_ar || fields.frame_en || '').trim(),
      frameTextAr: String(fields.frame_ar || '').trim(),
      frameTextEn: String(fields.frame_en || '').trim(),
      exportSize: num(fields.size, 2048),
    };
  } else if (fields.design !== undefined) {
    try {
      design = JSON.parse(String(fields.design));
    } catch {
      design = null;
    }
  } else {
    design = null;
  }
  if (!design || typeof design !== 'object') {
    const message = ctx.lang === 'en'
      ? 'The design request arrived without a design. Nothing was saved.'
      : 'طلب التصميم وصل بلا تصميم. لم يُحفظ شيء.';
    return html(errorPage(ctx, 400, message), 400);
  }
  const problemAr = designProblem(design, 'ar');
  if (problemAr) {
    // الرسالة تسمّي القاعدة التي فشلت، بلغة الصفحة، فلا يُرفض التصميم بلا سبب مفهوم.
    const problemEn = designProblem(design, 'en');
    return html(errorPage(ctx, 400, { ar: problemAr, en: problemEn }), 400);
  }
  await db.saveCodeDesign(ctx.env, code.id, JSON.stringify(normalizeDesign(design)));
  await db.audit(ctx.env, ctx.user, 'code_design_saved', `code:${code.id}`, code.name);
  return redirect(`/app/codes/${code.id}?m=design_saved`);
});

// ---------------------------------------------------------------- الحساب

get(/^\/account\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const used = await db.countCodes(ctx.env, ctx.user.id);
  const paused = await db.countPausedByPlan(ctx.env, ctx.user.id);
  return html(appViews.account(ctx, { used, paused }));
});

post(/^\/account\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const name = String(ctx.form.fields.name || '').trim().slice(0, 60);
  await db.updateDisplayName(ctx.env, ctx.user.id, name);
  await db.audit(ctx.env, ctx.user, 'profile_updated', `user:${ctx.user.id}`);
  return redirect('/account?m=profile_saved');
});

post(/^\/account\/password$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  // حدّ محاولات على تغيير كلمة المرور: من سرق جلسة يستطيع تخمين الكلمة الحالية
  // بلا سقف، لأن كل محاولة خاطئة كانت ترجع بلا عدّ. عشر محاولات في ربع ساعة،
  // وتُصفَّر بعد نجاح واحد كي لا يُعاقَب صاحب الحساب على خطأ سابق.
  const attempt = await db.rateLimit(ctx.env, `pwchange:user:${ctx.user.id}`, 10, 900);
  if (!attempt.allowed) return redirect('/account?e=rate_limited');
  const current = String(ctx.form.fields.current || '');
  const password = String(ctx.form.fields.password || '');
  const confirm = String(ctx.form.fields.password2 || '');
  if (!(await auth.verifyPassword(current, ctx.user.password_hash))) {
    return redirect('/account?e=invalid_credentials');
  }
  if (auth.passwordProblem(password)) return redirect('/account?e=weak_password');
  if (password !== confirm) return redirect('/account?e=password_mismatch');
  if (current === password) return redirect('/account?e=same_password');

  await db.clearRateLimit(ctx.env, `pwchange:user:${ctx.user.id}`);
  await db.updatePassword(ctx.env, ctx.user.id, await auth.hashPassword(password));
  await db.audit(ctx.env, ctx.user, 'password_changed', `user:${ctx.user.id}`);
  // كل الجلسات تُحذف صراحةً، ثم تُنشأ جلسة للجهاز الحالي فقط.
  await db.deleteUserSessions(ctx.env, ctx.user.id);
  const token = await startSession(ctx, ctx.user);
  const response = redirect('/account?m=password_changed');
  response.headers.append('set-cookie', auth.cookie(auth.SESSION_COOKIE, token, { maxAge: 30 * 86400 }));
  return response;
});

// ---------------------------------------------------------------- الخطة

get(/^\/billing\/?$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const used = await db.countCodes(ctx.env, ctx.user.id);
  const pending = await db.pendingPlanRequest(ctx.env, ctx.user.id);
  // الطلب يُحفظ في القاعدة قبل أي رابط: إن أغلق المستخدم النافذة يبقى الطلب
  // ورقمه في الإدارة، والزر يعيد فتح المحادثة بالرسالة نفسها.
  const live = await paymentsLive(ctx.env);
  const waUrl = !live && pending && ctx.contact?.url
    ? messagingUrl(ctx.contact.url, planRequestMessage({
        locale: ctx.lang === 'en' ? 'en' : 'ar',
        planKey: pending.plan || 'pro',
        email: ctx.user.email,
        requestId: pending.id,
        kind: pending.plan === 'free' ? 'downgrade' : 'upgrade',
        period: ctx.url.searchParams.get('period') === 'monthly' ? 'monthly' : 'annual',
      }))
    : '';
  // الرفض لا يُسكِت الباب: يقول للعميل إن طلبه رُفض، ويبقى نموذج الطلب أمامه
  // كي يرسل طلباً جديداً في اللحظة نفسها.
  const lastResolved = pending ? null : await db.lastResolvedPlanRequest(ctx.env, ctx.user.id);
  const rejectedRequest = lastResolved && lastResolved.status === 'rejected' ? lastResolved : null;
  const period = ctx.url.searchParams.get('period') === 'monthly' ? 'monthly' : 'annual';
  // الخطة المطلوبة من صفحة الأسعار: تُقبل فقط إن كانت خطة معروضة فعلاً.
  const wanted = String(ctx.url.searchParams.get('plan') || '');
  const chosenPlan = currentOrder().includes(wanted) ? wanted : '';
  return html(appViews.billing(ctx, { used, pendingRequest: pending, rejectedRequest, waUrl, period, chosenPlan }));
});

// «الدفع يعمل» تعني مفتاح الترجمة مفتوحاً وإعداد المشغّل مفتوحاً. أي واحد
// مغلق يعني الدفع موقوف، والمسار الظاهر حينها واتساب وحده لا زر دفع.
async function paymentsLive(env) {
  if (PAYMENTS_ENABLED) return true;
  return String(await db.getSetting(env, 'payments_enabled')) === '1';
}

get(/^\/billing\/upgrade$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  return html(appViews.billingUpgrade(ctx));
});

post(/^\/billing\/request$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'billreq', 3, 3600);
  if (limited) return limited;
  // الخطة المطلوبة تُقرأ من النموذج: أي خطة مدفوعة نشطة. الافتراضي الاحترافية
  // كي لا يتغير سلوك الطلب القديم.
  const requested = String(ctx.form.fields.plan || 'pro');
  const order = currentOrder();
  const allowed = order.includes(requested) && Number(plan(requested).priceUsd) > 0;
  const target = allowed ? requested : 'pro';
  if (ctx.user.plan === target) return redirect('/billing');
  const existing = await db.pendingPlanRequest(ctx.env, ctx.user.id);
  if (!existing) {
    await db.createPlanRequest(ctx.env, ctx.user.id, target, String(ctx.form.fields.note || ''));
    await db.audit(ctx.env, ctx.user, 'plan_requested', `user:${ctx.user.id}`, target);
  }
  return redirect('/billing?m=plan_requested');
});

// إلغاء الطلب من صاحب الحساب: يُغلق الطلب ويُسجَّل من ألغاه ومتى، فلا يبقى
// طلب ملغى معلّقاً في قائمة الإدارة.
post(/^\/billing\/request\/cancel$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const pending = await db.pendingPlanRequest(ctx.env, ctx.user.id);
  if (pending) {
    await db.resolvePlanRequest(ctx.env, pending.id, 'canceled', ctx.user.id);
    await db.audit(ctx.env, ctx.user, 'plan_request_canceled', `request:${pending.id}`, ctx.user.email);
  }
  return redirect('/billing?m=plan_canceled');
});

// الخروج من الخطة: طلب لا زر دفع، لأن الدفع بالبطاقة غير مُفعّل في هذه النسخة.
post(/^\/billing\/downgrade$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const limited = await userWriteLimit(ctx, 'billdown', 3, 3600);
  if (limited) return limited;
  // الخطة غير الاحترافية: لا تخفيض ذاتیاً عليها. كان التحويل صامتاً إلى /billing
  // بلا رسالة، فيضغط صاحب الخطة ولا يرى أثراً ولا يعرف أن الطريق غيره.
  if (ctx.user.plan !== 'pro') return redirect('/billing?e=downgrade_unavailable');
  const existing = await db.pendingPlanRequest(ctx.env, ctx.user.id);
  if (!existing) {
    await db.createPlanRequest(ctx.env, ctx.user.id, 'free', String(ctx.form.fields.note || ''));
    await db.audit(ctx.env, ctx.user, 'plan_downgrade_requested', `user:${ctx.user.id}`, 'free');
  }
  return redirect('/billing?m=downgrade_requested');
});

// ---------------------------------------------------------------- الإدارة

get(/^\/admin\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const stats = {
    users: await db.countUsers(ctx.env),
    codes: await db.countAllCodes(ctx.env),
    scansToday: await db.scansToday(ctx.env),
    scansTotal: await db.totalScans(ctx.env),
    openReports: await db.countOpenReports(ctx.env),
  };
  const recentUsers = (await db.listUsers(ctx.env, '', 8));
  const pending = await db.listPlanRequests(ctx.env, 'pending', 5);
  return html(adminViews.overview(ctx, { stats, recentUsers, pending }));
});

get(/^\/admin\/users\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const search = (ctx.url.searchParams.get('q') || '').trim();
  const rows = await db.listUsers(ctx.env, search, 200);
  const trialDays = Number(await db.getSetting(ctx.env, 'trial_days') || 1) || 1;
  return html(adminViews.users(ctx, { rows, search, trialDays }));
});

get(/^\/admin\/users\/(\d+)\/?$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const user = await db.getUser(ctx.env, Number(params[0]));
  if (!user) return html(errorPage(ctx, 404, 'user_not_found'), 404);
  const codes = await db.listCodes(ctx.env, user.id);
  return html(adminViews.adminUserAccount(ctx, { user, codes }));
});

post(/^\/admin\/users\/(\d+)\/status$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const target = await db.getUser(ctx.env, Number(params[0]));
  if (!target) return html(errorPage(ctx, 404, 'user_not_found'), 404);
  if (target.id === ctx.user.id) return redirect('/admin/users');
  const action = String(ctx.form.fields.action || '');
  // قيمة غير معروفة كانت تُعامل كإيقاف صامت. الآن تُرفض بصراحة ولا تغيّر حالة:
  // مسار إداري يخمّن نية صاحبه أخطر من مسار يرفض.
  if (action !== 'activate' && action !== 'suspend') {
    return redirect(`/admin/users/${target.id}?e=unknown_action`);
  }
  // الإيقاف يحتاج تأكيداً كتابياً باسم الحساب نفسه: لا نقرة واحدة تعطّل تاجراً.
  if (action === 'suspend') {
    const typed = String(ctx.form.fields.confirm_email || '').trim().toLowerCase();
    if (typed !== String(target.email || '').toLowerCase()) {
      return redirect(`/admin/users/${target.id}?e=confirm_mismatch`);
    }
  }
  const status = action === 'activate' ? 'active' : 'suspended';
  await db.setStatus(ctx.env, target.id, status);
  await db.audit(ctx.env, ctx.user, status === 'active' ? 'user_activated' : 'user_suspended', `user:${target.id}`);
  return redirect(`/admin/users?m=${status === 'active' ? 'admin_user_activated' : 'admin_user_suspended'}`);
});

// تغيير خطة بحساب السياسة: مهلة 14 يوماً مرة واحدة في السنة عند تجاوز الحد،
// ثم إيقاف الزائد (لا حذفه)، والترقية تعيد كل شيء فوراً.
async function applyPlanChange(ctx, target, newPlan) {
  const now = db.nowIso();
  const limit = Number(plan(newPlan).codeLimit ?? 0);
  const used = Number(await db.countCodes(ctx.env, target.id));
  const over = limit >= 0 && used > limit;
  const fresh = await db.getUser(ctx.env, target.id);
  await db.setPlan(ctx.env, target.id, newPlan);
  const restored = await db.resumePausedCodes(ctx.env, target.id);
  if (!over) {
    await db.clearGrace(ctx.env, target.id);
    return { grace: false, paused: 0, restored, over: false, used, limit };
  }
  if (graceAvailable(fresh?.last_grace_at, now)) {
    await db.startGrace(ctx.env, target.id, now, graceEndIso(now));
    return { grace: true, paused: 0, restored, over: true, used, limit };
  }
  const paused = await db.pauseExcessCodes(ctx.env, target.id, limit);
  // الإخفاء يبدأ الآن: تاريخ نهاية المهلة يصير مرجع عدّاد المسح، ولا يُمحى.
  await db.setHideStart(ctx.env, target.id, now);
  return { grace: false, paused, restored, over: true, used, limit };
}

post(/^\/admin\/users\/(\d+)\/plan$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const target = await db.getUser(ctx.env, Number(params[0]));
  if (!target) return html(errorPage(ctx, 404, 'user_not_found'), 404);
  const requested = String(ctx.form.fields.plan || '');
  if (!currentOrder({ activeOnly: false }).includes(requested)) return redirect('/admin/users?e=bad_request');
  const outcome = await applyPlanChange(ctx, target, requested);
  // تغيير الخطة صراحةً ينهي التجربة: لا عودة تلقائية بعدها تفاجئ العميل.
  await db.clearTrial(ctx.env, target.id);
  // لا تُبطَل الجلسات هنا: كل طلب يقرأ الخطة والصلاحيات من صف المستخدم نفسه
  // (getSessionUser يجمع users مع sessions)، فجلسة قديمة لا تحمل صلاحية قديمة.
  // وإبطالها يعني أن ترقية عميل تطرده من هاتفه، وهذا عقاب على الترقية.
  await db.audit(ctx.env, ctx.user, 'plan_changed', `user:${target.id}`,
    `${requested} grace=${outcome.grace} paused=${outcome.paused} restored=${outcome.restored}`);
  return redirect('/admin/users?m=admin_plan_set');
});

// التجربة المجانية: مرة واحدة لكل حساب، بمدة من الإعدادات قابلة للتعديل من
// النموذج، بلا دفع. العودة إلى المجانية تلقائية عند انتهائها (applyDueTrials).
post(/^\/admin\/users\/(\d+)\/trial$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const target = await db.getUser(ctx.env, Number(params[0]));
  if (!target) return html(errorPage(ctx, 404, 'user_not_found'), 404);
  const configured = Number(await db.getSetting(ctx.env, 'trial_days') || 1);
  const asked = Number(String(ctx.form.fields.days || '').trim());
  const days = Number.isFinite(asked) && asked >= 1 ? Math.min(Math.round(asked), 30) : (configured >= 1 ? Math.min(configured, 30) : 1);
  // لا تجربة لحساب دفع، ولا تجربة ثانية لحساب استعملها.
  if (target.plan !== 'free' || target.trial_used_at) return redirect('/admin/users?e=bad_request');
  const now = db.nowIso();
  const ends = new Date(Date.parse(now) + days * 86400000).toISOString();
  const outcome = await applyPlanChange(ctx, target, 'pro');
  await db.startTrial(ctx.env, target.id, now, ends);
  await db.audit(ctx.env, ctx.user, 'trial_started', `user:${target.id}`, `days=${days} ends=${ends} paused=${outcome.paused}`);
  return redirect('/admin/users?m=admin_trial_started');
});

post(/^\/admin\/users\/(\d+)\/reset$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const target = await db.getUser(ctx.env, Number(params[0]));
  if (!target) return html(errorPage(ctx, 404, 'user_not_found'), 404);
  const token = auth.randomToken(32);
  // رابط واحد صالح لكل حساب: إنشاء رابط جديد يُبطل ما قبله، فلا تبقى روابط
  // قديمة صالحة بعد أن ظنّ المدير أنه جدّدها.
  await db.deleteUserResets(ctx.env, target.id);
  await db.createReset(ctx.env, target.id, await auth.sha256Hex(token), db.isoIn({ minutes: 60 }));
  const link = `${ctx.base}/reset/${token}`;
  await db.addOutbox(ctx.env, target.email, 'إعادة تعيين كلمة المرور (من الإدارة)',
    `رابط إعادة تعيين كلمة المرور (صالح ساعة واحدة):\n${link}`);
  await db.audit(ctx.env, ctx.user, 'admin_password_reset', `user:${target.id}`);
  return redirect('/admin/outbox?m=admin_password_reset');
});

get(/^\/admin\/codes\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const rows = await db.listAllCodes(ctx.env, 200);
  return html(adminViews.codes(ctx, { rows }));
});

get(/^\/admin\/scans\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  // سجل الإدارة يعرض إحصاء كل رمز من صفوف الأيام، لا مسحات فردية.
  const rows = await db.all(
    ctx.env,
    `SELECT c.id, c.name, c.slug, c.type, u.email AS owner_email,
            COALESCE(SUM(d.scans), 0) AS total,
            COALESCE(SUM(CASE WHEN d.day >= ? THEN d.scans ELSE 0 END), 0) AS week
       FROM codes c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN scan_daily d ON d.code_id = c.id
      GROUP BY c.id
      HAVING total > 0
      ORDER BY total DESC
      LIMIT 100`,
    db.daysAgoIso(7).slice(0, 10),
  );
  return html(adminViews.scans(ctx, { rows }));
});

get(/^\/admin\/requests\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const rows = await db.listPlanRequests(ctx.env, 'all', 100);
  return html(adminViews.requests(ctx, { rows }));
});

post(/^\/admin\/requests\/(\d+)\/approve$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const request = await db.getPlanRequest(ctx.env, Number(params[0]));
  if (!request || request.status !== 'pending') return redirect('/admin/requests?e=not_found');
  await db.setPlan(ctx.env, request.user_id, request.plan);
  await db.resolvePlanRequest(ctx.env, request.id, 'approved', ctx.user.id);
  await db.audit(ctx.env, ctx.user, 'plan_request_approved', `user:${request.user_id}`, request.plan);
  return redirect('/admin/requests?m=admin_request_approved');
});

post(/^\/admin\/requests\/(\d+)\/reject$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const request = await db.getPlanRequest(ctx.env, Number(params[0]));
  if (!request || request.status !== 'pending') return redirect('/admin/requests?e=not_found');
  await db.resolvePlanRequest(ctx.env, request.id, 'rejected', ctx.user.id);
  await db.audit(ctx.env, ctx.user, 'plan_request_rejected', `user:${request.user_id}`);
  return redirect('/admin/requests?m=admin_request_rejected');
});

get(/^\/admin\/reports\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const open = await db.listAbuseReports(ctx.env, 'open', 100);
  const closed = (await db.listAbuseReports(ctx.env, 'all', 60)).filter((row) => row.status !== 'open').slice(0, 50);
  const appeals = await db.listAppeals(ctx.env);
  const tickets = await db.listTickets(ctx.env);
  return html(adminViews.adminShell(ctx, abuseViews.adminReports(ctx, { open, closed, appeals, tickets })));
});

post(/^\/admin\/reports\/(\d+)\/disable$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const report = await db.getAbuseReport(ctx.env, Number(params[0]));
  if (!report || report.status !== 'open') return redirect('/admin/reports?e=not_found');
  // سبب القرار يُختار من تصنيفات البلاغ نفسها، ويُخزَّن نصّه بلغتين كي يُرسل
  // إلى المشترك والمبلّغ بلا ترجمة وقت الإرسال. الغياب يعني "أمر آخر".
  // الدرجة من النموذج؛ والأدمن لا يختار إجراءً مستقلاً عنها. الخطرة والسياسة
  // توقفان، والتجارية تنبيه، والكيدية رفض — وهذا في مسارها.
  const severity = ['critical', 'policy'].includes(String(ctx.form.fields.severity || ''))
    ? String(ctx.form.fields.severity)
    : 'policy';
  const reasonKey = String(ctx.form.fields.reason || report.category || 'other');
  const reasonCode = REPORT_CATEGORY_KEYS.includes(reasonKey) ? reasonKey : 'other';
  const reasonAr = categoryLabelFor(reasonCode);
  const reasonEn = categoryLabel(reasonCode, 'en');

  let note = 'لا رمز مرتبط بالبلاغ';
  if (report.code_id) {
    const code = await db.getCode(ctx.env, report.code_id);
    if (code) {
      // القرار يُسجَّل أولاً ثم يُشار إليه من صف الرمز. الترتيب مقصود: إن سقط
      // أي جزء بعد ذلك لم يبق رمز مقيّد بلا قرار يشرحه.
      const actionId = await db.recordModerationAction(ctx.env, {
        ref: newActionRef(),
        targetType: 'code',
        targetId: code.id,
        action: 'disable_code',
        reasonCode,
        reasonAr,
        reasonEn,
        final: 0,
        reportRef: report.ref,
        actor: ctx.user,
        ipHash: await auth.ipHash(ctx.ip, await pepperFor(ctx)),
        destinationSnapshot: code.destination || '',
        slugSnapshot: code.slug,
      });
      await db.lockCode(ctx.env, code.id, actionId, {
        prevActive: code.is_active ? 1 : 0,
        prevReason: code.paused_reason || '',
      });
      const owner = await db.getUser(ctx.env, code.user_id);
      if (owner) {
        await db.addOutbox(ctx.env, owner.email, 'تم إيقاف أحد رموزك بعد بلاغ',
          `أُوقف الرمز «${code.name}» بعد البلاغ رقم ${report.ref}.\nالسبب: ${reasonAr}.\nرابطه القصير /r/${code.slug} يعيد الآن 410.\n\nإن كان الإيقاف خطأً، أرسل استئنافاً من /abuse واذكر رقم البلاغ.`);
      }
      await db.audit(ctx.env, ctx.user, 'abuse_code_disabled', `code:${code.id}`, `report:${report.ref} ${reasonCode}`);
      note = `أُوقف الرمز ${code.slug} — ${reasonAr}`;
    } else {
      note = 'الرمز لم يعد موجوداً';
    }
  }
  await db.setReportSeverity(ctx.env, report.id, severity);
  await db.resolveAbuseReport(ctx.env, report.id, 'actioned', ctx.user.id, note);
  return redirect('/admin/reports?m=report_actioned');
});

// رفع القرار الإداري: فعل إداري مستقل، بمرجع وسبب، ولا يعيد النشر أعمى.
// إن كان الرمز منشوراً قبل القرار، وحسابه نشط، وهو ضمن حدّ خطته، عاد منشوراً؛
// وإلا بقي موقوفاً بسببه الحقيقي.
post(/^\/admin\/codes\/(\d+)\/unlock$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const code = await db.getCode(ctx.env, Number(params[0]));
  if (!code) return html(errorPage(ctx, 404, 'code_not_found'), 404);
  if (!code.enforce_action_id) return redirect('/admin/codes?e=not_locked');
  const reason = String(ctx.form.fields.reason || '').trim().slice(0, 300);
  if (reason.length < 3) return redirect('/admin/codes?e=unlock_reason_required');

  const owner = await db.getUser(ctx.env, code.user_id);
  // النشط وحده: الرمز الموقوف لا يشغل مقعداً، فعدّه كان يجعل إعادة النشر
  // مستحيلة على حساب تجاوز حدّه مرة واحدة (كل رموزه الموقوفة تُحسب عليه).
  // والرمز الذي نعيده سيشغل مقعداً، فالمقارنة صارمة: النشط أقل من الحد.
  const used = owner ? Number(await db.countActiveCodes(ctx.env, owner.id)) : 0;
  const limit = planLimit(owner?.plan || 'free');
  const withinPlan = limit < 0 || used < limit;
  // الشروط الأربعة لإعادة النشر التلقائي. أي شرط يسقط يعني: يبقى الرمز موقوفاً
  // ويُنبَّه الأدمن بالسبب، ولا يُعاد النشر بصمت.
  const locked = await db.getModerationAction(ctx.env, code.enforce_action_id);
  const trialOver = Boolean(owner?.trial_ends_at && owner.trial_ends_at !== '' && owner.trial_ends_at <= nowIso());
  const checks = {
    code_exists: Boolean(code && code.id),
    plan_active: Boolean(owner && owner.status === 'active' && withinPlan && !trialOver),
    owner_unchanged: Boolean(locked && Number(locked.owner_id_snapshot) > 0 && Number(locked.owner_id_snapshot) === Number(code.user_id)),
    account_active: Boolean(owner && owner.status === 'active'),
  };
  const blockedBy = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  const restore = blockedBy.length === 0 && Number(code.enforce_prev_active) === 1;

  await db.recordModerationAction(ctx.env, {
    ref: newActionRef(),
    targetType: 'code',
    targetId: code.id,
    action: 'lift_lock',
    reasonCode: 'admin_review',
    reasonAr: reason,
    reasonEn: '',
    final: 1,
    reversesActionId: code.enforce_action_id,
    actor: ctx.user,
    ipHash: await auth.ipHash(ctx.ip, await pepperFor(ctx)),
    destinationSnapshot: code.destination || '',
    slugSnapshot: code.slug,
  });
  await db.unlockCode(ctx.env, code.id, { restore });
  await db.audit(ctx.env, ctx.user, 'code_lock_lifted', `code:${code.id}`,
    `${code.enforce_ref || ''} ${reason}${restore ? '' : ` (kept paused: ${blockedBy.join(',')})`}`);
  if (!restore) {
    // تنبيه الأدمن: الرمز بقي موقوفاً رغم رفع القرار، وسبب البقاء مكتوب.
    const to = ctx.env.ADMIN_EMAIL || ctx.user.email;
    if (to) {
      await db.addOutbox(ctx.env, to, 'رفع قرار الإيقاف لم يُعِد النشر',
        `الرمز «${code.name}» (${code.slug}) بقي موقوفاً بعد رفع القرار ${code.enforce_ref || ''}.\n` +
        `السبب: ${blockedBy.join(', ')}.\n` +
        (blockedBy.includes('owner_unchanged') ? 'تغيّر مالك الرمز عن المالك وقت القرار.\n' : '') +
        (blockedBy.includes('plan_active') ? 'الخطة غير سارية أو تجاوزت حدّها.\n' : '') +
        (blockedBy.includes('account_active') ? 'الحساب غير نشط.\n' : ''));
    }
  }
  return redirect(`/admin/codes?m=${restore ? 'lock_lifted' : 'lock_lifted_paused'}`);
});

// إيقاف الحساب قرار المالك من الطابور. البلاغ نفسه لا يوقف شيئاً.
post(/^\/admin\/reports\/(\d+)\/suspend$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const report = await db.getAbuseReport(ctx.env, Number(params[0]));
  if (!report || report.status !== 'open') return redirect('/admin/reports?e=not_found');
  const code = report.code_id ? await db.getCode(ctx.env, report.code_id) : null;
  const owner = code ? await db.getUser(ctx.env, code.user_id) : null;
  if (!owner) return redirect('/admin/reports?e=not_found');
  if (owner.id === ctx.user.id) return redirect('/admin/reports?e=bad_request');

  await db.setStatus(ctx.env, owner.id, 'suspended');
  await db.addOutbox(ctx.env, owner.email, 'تم إيقاف حسابك بعد مراجعة بلاغ',
    `أُوقف الحساب بعد البلاغ رقم ${report.ref}. تتوقف كل رموزك عن العمل، ورابطها القصير يعيد 410.\n\nإن كان الإيقاف خطأً، أرسل استئنافاً من /abuse واذكر رقم البلاغ.`);
  await db.audit(ctx.env, ctx.user, 'abuse_account_suspended', `user:${owner.id}`, `report:${report.ref}`);
  await db.resolveAbuseReport(ctx.env, report.id, 'actioned', ctx.user.id, `أُوقف الحساب ${owner.email}`);
  return redirect('/admin/reports?m=report_actioned');
});

// الشكوى التجارية أو شكوى الجودة: إشعار للمشترك بملخص الشكوى بلا هوية المبلّغ،
// ومهلة تصحيح، ولا إيقاف. الإيقاف بلا درجة خطرة أو مخالفة سياسة قرار زائد.
// قرار واحد لكل بلاغ: الدرجة تختار النتيجة، فلا أزرار متجاورة لأفعال مختلفة.
// خطرة أو مخالفة سياسة → إيقاف الرمز؛ تجارية → إشعار بلا إيقاف؛ كيدية → رفض بسبب.

// قرار التظلّم: القبول لا يرفع الإيقاف مباشرة — يمر بالشروط الأربعة نفسها.
post(/^\/admin\/appeals\/(\d+)\/decide$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const appeal = await db.getAppeal(ctx.env, Number(params[0]));
  if (!appeal || appeal.status !== 'open') return redirect('/admin/reports?e=not_found');
  const action = String(ctx.form.fields.action || '');
  const note = String(ctx.form.fields.note || '').trim().slice(0, 300);
  const code = appeal.code_id ? await db.getCode(ctx.env, appeal.code_id) : null;
  const owner = code ? await db.getUser(ctx.env, code.user_id) : null;

  if (action === 'reject') {
    if (note.length < 3) return redirect('/admin/reports?e=appeal_note_required');
    await db.decideAppeal(ctx.env, appeal.id, { status: 'rejected', decision: note, adminId: ctx.user.id });
    if (owner) {
      await db.addNotice(ctx.env, {
        userId: owner.id, codeId: code ? code.id : null, kind: 'appeal_rejected',
        titleAr: 'نتيجة تظلّمك', titleEn: 'Your appeal result',
        bodyAr: 'راجعنا تظلّمك ' + appeal.ref + '. القرار السابق يبقى قائماً. السبب: ' + note,
        bodyEn: 'We reviewed your appeal ' + appeal.ref + '. The earlier decision stands. Reason: ' + note,
        actionHref: '', internalNote: '',
      });
    }
    await db.audit(ctx.env, ctx.user, 'appeal_rejected', 'appeal:' + appeal.ref, note);
    return redirect('/admin/reports?m=appeal_rejected');
  }

  if (action !== 'accept') return redirect('/admin/reports?e=bad_request');
  if (!code || !code.enforce_action_id) return redirect('/admin/reports?e=not_locked');
  const used = owner ? Number(await db.countActiveCodes(ctx.env, owner.id)) : 0;
  const limit = planLimit(owner && owner.plan ? owner.plan : 'free');
  const trialOver = Boolean(owner && owner.trial_ends_at && owner.trial_ends_at !== '' && owner.trial_ends_at <= nowIso());
  const locked = await db.getModerationAction(ctx.env, code.enforce_action_id);
  const checks = {
    code_exists: Boolean(code && code.id),
    plan_active: Boolean(owner && owner.status === 'active' && (limit < 0 || used < limit) && !trialOver),
    owner_unchanged: Boolean(locked && Number(locked.owner_id_snapshot) > 0 && Number(locked.owner_id_snapshot) === Number(code.user_id)),
    account_active: Boolean(owner && owner.status === 'active'),
  };
  const blockedBy = Object.entries(checks).filter((entry) => !entry[1]).map((entry) => entry[0]);
  const restore = blockedBy.length === 0 && Number(code.enforce_prev_active) === 1;
  await db.recordModerationAction(ctx.env, {
    ref: newActionRef(), targetType: 'code', targetId: code.id, action: 'lift_lock',
    reasonCode: 'appeal_accepted', reasonAr: note || 'قبول التظلّم', reasonEn: '',
    final: 1, reversesActionId: code.enforce_action_id, appealRef: appeal.ref, actor: ctx.user,
    ipHash: await auth.ipHash(ctx.ip, await pepperFor(ctx)),
    destinationSnapshot: code.destination || '', slugSnapshot: code.slug, ownerIdSnapshot: code.user_id == null ? null : code.user_id,
  });
  await db.unlockCode(ctx.env, code.id, { restore });
  await db.decideAppeal(ctx.env, appeal.id, {
    status: 'accepted',
    decision: restore ? (note || 'قبول التظلّم وإعادة النشر') : ('قبول التظلّم، وبقي موقوفاً: ' + blockedBy.join(',')),
    adminId: ctx.user.id,
  });
  if (owner) {
    await db.addNotice(ctx.env, {
      userId: owner.id, codeId: code.id, kind: 'appeal_accepted',
      titleAr: 'قُبل تظلّمك', titleEn: 'Your appeal was accepted',
      bodyAr: restore
        ? ('قبلنا تظلّمك ' + appeal.ref + '، وأُعيد نشر الرمز «' + code.name + '».')
        : ('قبلنا تظلّمك ' + appeal.ref + '، لكن الرمز بقي موقوفاً: ' + blockedBy.join(', ') + '.'),
      bodyEn: restore
        ? ('We accepted your appeal ' + appeal.ref + ' and republished the code "' + code.name + '".')
        : ('We accepted your appeal ' + appeal.ref + ', but the code stays paused: ' + blockedBy.join(', ') + '.'),
      actionHref: '', internalNote: '',
    });
  }
  await db.audit(ctx.env, ctx.user, 'appeal_accepted', 'appeal:' + appeal.ref, code.slug + ' ' + (restore ? 'republished' : 'kept paused: ' + blockedBy.join(',')));
  return redirect('/admin/reports?m=' + (restore ? 'appeal_accepted' : 'appeal_accepted_paused'));
});

// نتيجة البلاغ للمبلّغ: جملة واحدة، بلا بريد المشترك ولا ملاحظات داخلية ولا
// تفاصيل القرار. تُحفظ في صندوق الصادر أولاً فلا تضيع، ثم تُرسل منه.
async function notifyReporterResult(ctx, report, outcome) {
  const email = String(report?.reporter_email || '').trim();
  if (!email) return;
  const tt = ctx.t || i18n.makeT(ctx.locale);
  const subject = tt('abuse.resultSubject', { ref: report.ref });
  const body = tt(outcome === 'paused' ? 'abuse.resultPaused' : 'abuse.resultUnfounded', { ref: report.ref });
  await db.addOutbox(ctx.env, email, subject, body);
  await db.setReporterNotice(ctx.env, report.ref, { status: 'result_queued', providerId: '' });
}

post(/^\/admin\/reports\/(\d+)\/decide$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const report = await db.getAbuseReport(ctx.env, Number(params[0]));
  if (!report || report.status !== 'open') return redirect('/admin/reports?e=not_found');
  const severity = String(ctx.form.fields.severity || '');
  const note = String(ctx.form.fields.note || '').trim().slice(0, 300);
  const pepper = await pepperFor(ctx);
  const ipHash = await auth.ipHash(ctx.ip, pepper);
  const code = report.code_id ? await db.getCode(ctx.env, report.code_id) : null;
  const owner = code ? await db.getUser(ctx.env, code.user_id) : null;

  if (severity === 'unfounded') {
    if (note.length < 3) return redirect('/admin/reports?e=report_note_required');
    await db.setReportSeverity(ctx.env, report.id, 'unfounded');
    await db.resolveAbuseReport(ctx.env, report.id, 'dismissed', ctx.user.id, note);
    await db.audit(ctx.env, ctx.user, 'abuse_report_dismissed', `report:${report.ref}`, note);
    await notifyReporterResult(ctx, report, 'unfounded');
    return redirect('/admin/reports?m=report_dismissed');
  }

  if (severity === 'commercial') {
    if (!owner) return redirect('/admin/reports?e=not_found');
    await db.addOutbox(ctx.env, owner.email, 'شكوى على أحد رموزك تحتاج مراجعة',
      `وصلت شكوى تجارية أو شكوى جودة عن الرمز «${code.name}» (البلاغ ${report.ref}).\n` +
      (note ? `الملخص: ${note}\n` : '') +
      'الرمز ما زال يعمل. راجع المحتوى أو الخدمة.');
    await db.setReportSeverity(ctx.env, report.id, 'commercial');
    await db.resolveAbuseReport(ctx.env, report.id, 'actioned', ctx.user.id, note || 'تنبيه تجاري بلا إيقاف');
    await db.audit(ctx.env, ctx.user, 'abuse_report_warned', `code:${code.id}`, `report:${report.ref}`);
    return redirect('/admin/reports?m=report_actioned');
  }

  if (severity !== 'critical' && severity !== 'policy') return redirect('/admin/reports?e=bad_request');
  if (!code) {
    await db.setReportSeverity(ctx.env, report.id, severity);
    await db.resolveAbuseReport(ctx.env, report.id, 'actioned', ctx.user.id, 'لا رمز مرتبط بالبلاغ');
    return redirect('/admin/reports?m=report_actioned');
  }
  const reasonCode = REPORT_CATEGORY_KEYS.includes(String(report.category)) ? String(report.category) : 'other';
  const actionId = await db.recordModerationAction(ctx.env, {
    ref: newActionRef(),
    targetType: 'code',
    targetId: code.id,
    action: 'disable_code',
    reasonCode,
    reasonAr: categoryLabelFor(reasonCode),
    reasonEn: categoryLabel(reasonCode, 'en'),
    final: severity === 'critical' ? 0 : 0,
    reportRef: report.ref,
    actor: ctx.user,
    ipHash,
    destinationSnapshot: code.destination || '',
    slugSnapshot: code.slug,
    ownerIdSnapshot: code.user_id ?? null,
  });
  await db.lockCode(ctx.env, code.id, actionId, { prevActive: code.is_active ? 1 : 0, prevReason: code.paused_reason || '' });
  if (owner) {
    await db.addOutbox(ctx.env, owner.email, 'تم إيقاف أحد رموزك بعد بلاغ',
      `أُوقف الرمز «${code.name}» بعد البلاغ رقم ${report.ref}.\nالسبب: ${categoryLabelFor(reasonCode)}.\nرابطه القصير /r/${code.slug} يعيد الآن 410.`);
  }
  await db.audit(ctx.env, ctx.user, 'abuse_code_disabled', `code:${code.id}`, `report:${report.ref} ${reasonCode} ${severity}`);
  await db.setReportSeverity(ctx.env, report.id, severity);
  await db.resolveAbuseReport(ctx.env, report.id, 'actioned', ctx.user.id, `أُوقف الرمز ${code.slug} — ${categoryLabelFor(reasonCode)}`);
  if (owner) await notifyCodePaused(ctx.env, { owner, code, reasonAr: categoryLabelFor(reasonCode), reasonEn: categoryLabel(reasonCode, 'en'), note });
  await notifyReporterResult(ctx, report, 'paused');
  return redirect('/admin/reports?m=report_actioned');
});

post(/^\/admin\/reports\/(\d+)\/warn$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const report = await db.getAbuseReport(ctx.env, Number(params[0]));
  if (!report || report.status !== 'open') return redirect('/admin/reports?e=not_found');
  const code = report.code_id ? await db.getCode(ctx.env, report.code_id) : null;
  const owner = code ? await db.getUser(ctx.env, code.user_id) : null;
  if (!owner) return redirect('/admin/reports?e=not_found');
  const note = String(ctx.form.fields.note || '').trim().slice(0, 300);
  const body = `وصلت شكوى تجارية أو شكوى جودة عن الرمز «${code.name}» (البلاغ ${report.ref}).\n` +
    (note ? `الملخص: ${note}\n` : '') +
    `الرمز ما زال يعمل. راجع المحتوى أو الخدمة، فالبلاغ يُحسم بعد مهلة التصحيح.`;
  await db.addOutbox(ctx.env, owner.email, 'شكوى على أحد رموزك تحتاج مراجعة', body);
  await db.setReportSeverity(ctx.env, report.id, 'commercial');
  await db.resolveAbuseReport(ctx.env, report.id, 'actioned', ctx.user.id, note || 'تنبيه تجاري بلا إيقاف');
  await db.audit(ctx.env, ctx.user, 'abuse_report_warned', `code:${code.id}`, `report:${report.ref}`);
  return redirect('/admin/reports?m=report_actioned');
});

post(/^\/admin\/reports\/(\d+)\/dismiss$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const report = await db.getAbuseReport(ctx.env, Number(params[0]));
  if (!report || report.status !== 'open') return redirect('/admin/reports?e=not_found');
  const note = String(ctx.form.fields.note || '').trim().slice(0, 300);
  if (note.length < 3) return redirect('/admin/reports?e=report_note_required');
  await db.setReportSeverity(ctx.env, report.id, 'unfounded');
  await db.resolveAbuseReport(ctx.env, report.id, 'dismissed', ctx.user.id, note);
  await db.audit(ctx.env, ctx.user, 'abuse_report_dismissed', `report:${report.ref}`, note);
  await notifyReporterResult(ctx, report, 'unfounded');
  return redirect('/admin/reports?m=report_dismissed');
});

get(/^\/admin\/blocklist\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const rows = await db.listBlocklist(ctx.env);
  return html(adminViews.adminShell(ctx, abuseViews.adminBlocklist(ctx, {
    rows, interstitialOn: await interstitialEnabled(ctx),
  })));
});

// ---------------------------------------------------------------- الإعدادات
//
// صفحة واحدة تُمكّن المشغّل من تغيير منتجه بلا كود. قواعدها:
//   · الحفظ الفارغ لا يمحو قيمة قائمة؛ المسح فعل صريح (action=clear_contact).
//   · كل تغيير يكتب سطر تدقيق باسم المفتاح، والقيمة القديمة والجديدة.
//   · المفاتيح التي لا يقرأها شيء بعد تُحفظ وتُعرض، ويقولها النموذج بصراحة.

const SETTING_TEXT_KEYS = [
  'contact_url', 'contact_label_ar', 'contact_label_en',
  'pay_provider', 'pay_mode', 'pay_public_key', 'pay_checkout_url',
];

async function settingsPageData(ctx) {
  const values = {};
  for (const key of [...SETTING_TEXT_KEYS, 'signup_enabled', 'google_signin_enabled',
    'payments_enabled', 'interstitial_enabled']) {
    values[key] = await db.getSetting(ctx.env, key);
  }
  const contactUrl = await contactPath(ctx);
  // الحقل يعرض القيمة الفعّالة لا الفراغ: صف غائب يعني الافتراضي، ومن يفتح
  // الصفحة يجب أن يرى ما يعمل فعلاً لا ما لم يُكتب بعد.
  if (!values.contact_url) values.contact_url = contactUrl?.url || '';
  if (!values.contact_label_ar) values.contact_label_ar = contactPathLabels.ar;
  if (!values.contact_label_en) values.contact_label_en = contactPathLabels.en;
  return {
    values,
    lastAudit: await db.lastSettingAudit(ctx.env),
    effective: {
      signupOpen: values.signup_enabled !== '0',
      // «يعمل» تعني مفتاحاً مفتوحاً ومعرّف عميل موجوداً. مفتوح بلا معرّف ليس
      // عملاً، وسطر الحالة يجب أن يقول ما يحدث فعلاً لا ما اختاره المشغّل.
      googleOn: values.google_signin_enabled === '1' && google.googleConfig(ctx.env).configured,
      googleSwitchOn: values.google_signin_enabled === '1',
      paymentsOn: values.payments_enabled === '1',
      googleConfigured: google.googleConfig(ctx.env).configured,
      contactUrl: contactUrl?.url || '',
      contactLabel: contactUrl?.label || '',
    },
  };
}

get(/^\/admin\/settings\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  return html(adminViews.settings(ctx, await settingsPageData(ctx)));
});

post(/^\/admin\/settings\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const action = String(ctx.form.fields.action || '');
  const before = await settingsPageData(ctx);

  if (action === 'clear_contact') {
    if (String(before.values.contact_url || '') !== '') {
      await db.setSetting(ctx.env, 'contact_url', '');
      await db.audit(ctx.env, ctx.user, 'setting_changed', 'setting:contact_url',
        `cleared (was ${String(before.values.contact_url).slice(0, 60)})`);
    }
    return redirect('/admin/settings?m=saved');
  }

  const toggles = [
    ['signup_open', 'signup_enabled', true],
    ['google_signin', 'google_signin_enabled', false],
    ['payments', 'payments_enabled', false],
    ['interstitial', 'interstitial_enabled', false],
  ];
  for (const [field, key, inverted] of toggles) {
    const checked = String(ctx.form.fields[field] || '') === '1';
    const next = inverted ? (checked ? '1' : '0') : (checked ? '1' : '0');
    const previous = String(before.values[key] ?? (key === 'signup_enabled' ? '1' : '0'));
    if (next === previous) continue;
    await db.setSetting(ctx.env, key, next);
    await db.audit(ctx.env, ctx.user, 'setting_changed', `setting:${key}`, `${previous} -> ${next}`);
  }

  for (const key of SETTING_TEXT_KEYS) {
    const submitted = String(ctx.form.fields[key] ?? '').trim();
    // الحفظ الفارغ لا يمحو: القيمة القديمة تبقى كما هي.
    if (!submitted) continue;
    const previous = String(before.values[key] ?? '');
    if (submitted === previous) continue;
    await db.setSetting(ctx.env, key, submitted);
    await db.audit(ctx.env, ctx.user, 'setting_changed', `setting:${key}`,
      `${previous.slice(0, 60)} -> ${submitted.slice(0, 60)}`);
  }
  return redirect('/admin/settings?m=saved');
});

// مفتاح صفحة التحذير: يُبدّله المالك. الافتراضي متوقف.
post(/^\/admin\/protection$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const on = String(ctx.form.fields.interstitial || '') === 'on';
  await db.setSetting(ctx.env, 'interstitial_enabled', on ? '1' : '0');
  await db.audit(ctx.env, ctx.user, on ? 'interstitial_enabled' : 'interstitial_disabled', 'setting:interstitial');
  return redirect('/admin/blocklist?m=block_added');
});

post(/^\/admin\/blocklist\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const kind = String(ctx.form.fields.kind || 'host');
  const pattern = BLOCK_KIND_KEYS.includes(kind) ? normalizePattern(kind, ctx.form.fields.pattern) : null;
  if (!pattern) return redirect('/admin/blocklist?e=block_invalid');
  try {
    await db.addBlockEntry(ctx.env, {
      pattern, kind, note: String(ctx.form.fields.note || ''), createdBy: ctx.user.id,
    });
  } catch (error) {
    // فهرس فريد على (kind, pattern): الإضافة المكررة تُسجَّل ولا تُنشئ صفاً ثانياً.
    console.error('blocklist_duplicate', pattern, error?.message || error);
  }
  await db.audit(ctx.env, ctx.user, 'blocklist_added', `${kind}:${pattern}`);
  return redirect('/admin/blocklist?m=block_added');
});

post(/^\/admin\/blocklist\/(\d+)\/delete$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const entry = await db.getBlockEntry(ctx.env, Number(params[0]));
  if (!entry) return redirect('/admin/blocklist?e=not_found');
  await db.deleteBlockEntry(ctx.env, entry.id);
  await db.audit(ctx.env, ctx.user, 'blocklist_removed', `${entry.kind}:${entry.pattern}`);
  return redirect('/admin/blocklist?m=block_removed');
});

// صيانة يدوية: نفس دالة الـ Cron، بيد مدير، ليمكن تشغيلها والتحقق منها دون
// انتظار الساعة اليومية. تُرجع ملخصاً صريحاً بما حُذف وما رُحّل.
// صفحة الصيانة: كانت POST وحدها فترد 405 على من يفتحها من التوجيه.
get(/^\/admin\/maintenance$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const rows = await db.listAudit(ctx.env, 200);
  const last = (rows || []).find((row) => String(row.action || '').startsWith('maintenance_run')) || null;
  return html(adminViews.maintenancePage(ctx, { last }));
});

post(/^\/admin\/maintenance$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const summary = await runMaintenance(ctx.env);
  await db.audit(ctx.env, ctx.user, 'maintenance_run',
    `rolled:${summary.rolledFrom || '-'}..${summary.rolledTo || '-'} pruned:${summary.prunedRows} days:${summary.prunedDays}`);
  return json(summary);
});

// تصدير سجل البلاغات والقرارات: هذا هو الدليل على خطوات ملموسة أمام مزوّد الاستضافة.
get(/^\/admin\/reports\/export\.csv$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const rows = await db.listAbuseReports(ctx.env, 'all', 5000);
  return csvResponse(
    `ramz-abuse-reports-${db.nowIso().slice(0, 10)}.csv`,
    ['ref', 'created_at', 'status', 'category', 'slug', 'destination', 'code_id', 'owner_email',
      'reporter_email', 'resolved_at', 'resolution_note'],
    rows.map((row) => [row.ref, row.created_at, row.status, row.category, row.slug, row.destination,
      row.code_id ?? '', row.owner_email || '', row.reporter_email, row.resolved_at || '', row.resolution_note]),
  );
});

get(/^\/admin\/audit\/export\.csv$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  // التصدير يحترم نفس فلتر الصفحة (?action=)، وإلا خرج الملف بكل السجل
  // بينما الصفحة تعرض إجراءً واحداً — ملف يخالف ما تراه العين.
  const action = String(ctx.url.searchParams.get('action') || '').trim().slice(0, 60);
  const rows = await db.listAuditByAction(ctx.env, action, 5000);
  return csvResponse(
    `ramz-audit-${db.nowIso().slice(0, 10)}.csv`,
    ['created_at', 'actor_email', 'action', 'target', 'detail'],
    rows.map((row) => [row.created_at, row.actor_email, row.action, row.target, row.detail]),
  );
});

get(/^\/admin\/outbox\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  // الصندوق لم يعد يحمل روابط إعادة تعيين: الرابط يُسلَّم بالبريد وحده،
  // والمحفوظ هنا الحدث وحالة التسليم ومرجع غير سرّي. لا شيء يُفتح للمشغّل.
  const rows = await db.listOutbox(ctx.env, 100);
  return html(adminViews.outbox(ctx, { rows: rows.map((row) => ({ ...row, reset: null })) }));
});

get(/^\/admin\/audit\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const action = String(ctx.url.searchParams.get('action') || '').trim().slice(0, 60);
  const rows = await db.listAuditByAction(ctx.env, action, 100);
  return html(adminViews.auditLog(ctx, { rows, action }));
});

// ---------------------------------------------------------------- المحتوى والخطط

get(/^\/admin\/content\/?$/, async (ctx) => {
  const rows = await db.listContent(ctx.env);
  const links = await db.listFooterLinks(ctx.env);
  const message = ctx.url.searchParams.get('m') === 'content_saved' ? 'حُفظ المحتوى.' : '';
  // مقطع التذييل يدخل داخل صفحة المحتوى نفسها، لا كصفحة ثانية محقونة.
  const footer = adminContentView.footerSection(ctx, { links });
  return html(adminContentView.contentEditor(ctx, { rows, message, footer }));
});

post(/^\/admin\/content\/?$/, async (ctx) => {
  const fields = ctx.form.fields;
  let saved = 0;
  for (const entry of CONTENT_KEYS) {
    // مفتاح لم يصل في النموذج لا يُمسّ: الحفظ الجزئي لا يمحو بقية النصوص.
    if (!(`${'ar__'}${entry.key}` in fields) && !(`${'en__'}${entry.key}` in fields)) continue;
    const ar = String(fields[`ar__${entry.key}`] ?? '').trim();
    const en = String(fields[`en__${entry.key}`] ?? '').trim();
    const problem = bilingualProblem(ar, en, { required: false, limit: 4000 });
    if (problem) return redirect('/admin/content?e=invalid_text');
    // لا يُخزَّن النص الافتراضي بوصفه تحريراً: القاعدة تحمل ما كتبه المدير فقط.
    if (!ar && !en) {
      if (await db.getContentRow(ctx.env, entry.key)) await db.setContent(ctx.env, entry.key, '', '');
      continue;
    }
    const current = await db.getContentRow(ctx.env, entry.key);
    if (current && current.value_ar === ar && current.value_en === en) continue;
    await db.setContent(ctx.env, entry.key, ar, en);
    saved += 1;
  }
  await db.audit(ctx.env, ctx.user, 'content_saved', `content:${saved}`);
  await purgeMarketingCache(ctx);
  return redirect('/admin/content?m=content_saved');
});

get(/^\/admin\/plans\/?$/, async (ctx) => {
  await db.seedPlans(ctx.env);
  const plans = await db.listPlans(ctx.env);
  const m = ctx.url.searchParams.get('m');
  const e = ctx.url.searchParams.get('e');
  const message = m === 'plan_saved' ? 'حُفظت الخطة.' : (m === 'plan_deleted' ? 'حُذفت الخطة.' : '');
  const error = e === 'plan_in_use'
    ? `لا يمكن حذف خطة عليها ${Number(ctx.url.searchParams.get('n') || 0)} مستخدماً. انقلهم إلى خطة أخرى أولاً.`
    : (e === 'key_exists' ? 'هذا المعرّف مستخدم لخطة أخرى.' : (e === 'bad_key' ? 'المعرّف بحروف إنجليزية صغيرة وأرقام وشرطات فقط.' : (e === 'invalid_text' ? 'الاسم بالعربية والإنجليزية مطلوب.' : '')));
  return html(adminContentView.plansEditor(ctx, { plans, message, error }));
});

post(/^\/admin\/plans\/?$/, async (ctx) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const key = String(ctx.form.fields.key ?? '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,40}$/.test(key)) return redirect('/admin/plans?e=bad_key');
  if (await db.getPlan(ctx.env, key)) return redirect('/admin/plans?e=key_exists');
  const nameAr = String(ctx.form.fields.name_ar ?? '').trim();
  const nameEn = String(ctx.form.fields.name_en ?? '').trim();
  if (!nameAr || !nameEn) return redirect('/admin/plans?e=invalid_text');
  const intOr = (value, fallback) => {
    const parsed = Number(String(value ?? '').trim());
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  await db.savePlan(ctx.env, {
    key,
    name_ar: nameAr.slice(0, 80),
    name_en: nameEn.slice(0, 80),
    blurb_ar: String(ctx.form.fields.blurb_ar ?? '').trim().slice(0, 300),
    blurb_en: String(ctx.form.fields.blurb_en ?? '').trim().slice(0, 300),
    price_monthly: intOr(ctx.form.fields.price_monthly, 0),
    price_annual: intOr(ctx.form.fields.price_annual, 0),
    currency: 'USD',
    limits: {
      codes: intOr(ctx.form.fields.limit_codes, 3),
      items: intOr(ctx.form.fields.limit_items, 10),
      photos: intOr(ctx.form.fields.limit_photos, 0),
    },
    features: [],
    features_en: [],
    terms_ar: '',
    terms_en: '',
    is_active: ctx.form.fields.is_active === '1',
    is_custom: true,
    sort_order: intOr(ctx.form.fields.sort_order, 50),
  });
  invalidatePlans();
  await db.audit(ctx.env, ctx.user, 'plan_created', `plan:${key}`);
  await purgeMarketingCache(ctx);
  return redirect('/admin/plans?m=plan_saved');
});

post(/^\/admin\/plans\/([a-z0-9_-]{1,40})\/delete$/, async (ctx, params) => {
  const denied = requireAdmin(ctx);
  if (denied) return denied;
  const key = params[0];
  const onPlan = await db.countUsersOnPlan(ctx.env, key);
  // خطة عليها عميل لا تُحذف، والرسالة تسمّي العدد فيعرف المشغّل ماذا ينقل أولاً.
  if (onPlan > 0) return redirect(`/admin/plans?e=plan_in_use&n=${onPlan}`);
  await db.deletePlan(ctx.env, key);
  invalidatePlans();
  await db.audit(ctx.env, ctx.user, 'plan_deleted', `plan:${key}`);
  return redirect('/admin/plans?m=plan_deleted');
});

post(/^\/admin\/plans\/([a-z0-9_-]{1,40})$/, async (ctx, params) => {
  const key = params[0];
  const existing = await db.getPlan(ctx.env, key);
  if (!existing) return html(errorPage(ctx, 404, 'plan_not_found'), 404);
  const fields = ctx.form.fields;
  const nameAr = String(fields.name_ar ?? '').trim();
  const nameEn = String(fields.name_en ?? '').trim();
  const problem = bilingualProblem(nameAr, nameEn, { limit: 80 });
  if (problem) return redirect('/admin/plans?e=invalid_text');
  const lines = (value) => String(value ?? '').split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 12);
  const featuresAr = lines(fields.features_ar);
  const featuresEn = lines(fields.features_en);
  const numberOr = (value, fallback) => {
    const parsed = Number(String(value ?? '').trim());
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  // الحدود من الحقول: -1 يعني بلا حد، والفراغ يعني القيمة القائمة.
  const existingLimits = (() => {
    try { return JSON.parse(existing.limits_json || '{}'); } catch { return {}; }
  })();
  // حصص الأعمدة: تُقرأ من عمود الصف نفسه، لا من limits_json.
  const quotaOr = (field, column, fallback) => {
    const raw = String(fields[field] ?? '').trim();
    const current = Number(existing[column]);
    const base = Number.isFinite(current) ? current : fallback;
    if (raw === '') return base;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= -1 ? Math.round(parsed) : base;
  };
  const limitOr = (field, key, fallback) => {
    const raw = String(fields[field] ?? '').trim();
    if (raw === '') return Number(existingLimits[key] ?? fallback);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= -1 ? parsed : Number(existingLimits[key] ?? fallback);
  };
  // شارة «الأكثر اختياراً»: واحدة على الأكثر؛ تفعيلها هنا يطفئها عن غيرها.
  const wantsFeatured = String(fields.featured ?? '') === '1';
  if (wantsFeatured) {
    const all = await db.listPlans(ctx.env);
    for (const other of all) {
      if (other.key !== key && (other.featured === 1 || other.featured === true)) {
        let parsed = {};
        try { parsed = JSON.parse(other.limits_json || '{}'); } catch { parsed = {}; }
        // المزايا تُقرأ من صفها وتُعاد كما هي: إطفاء الشارة عن خطة لا يمحو مزاياها.
        const keepJson = (text) => {
          try { const list = JSON.parse(text || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
        };
        await db.savePlan(ctx.env, {
          key: other.key, name_ar: other.name_ar, name_en: other.name_en,
          price_monthly: other.price_monthly, price_annual: other.price_annual, currency: other.currency,
          limits: parsed,
          features: keepJson(other.features_json),
          features_en: keepJson(other.features_en_json),
          blurb_ar: other.blurb_ar || '', blurb_en: other.blurb_en || '',
          terms_ar: other.terms_ar || '', terms_en: other.terms_en || '',
          scans: other.scans, analytics_days: other.analytics_days,
          seats: other.seats, domains: other.domains,
          is_active: other.is_active === 1, is_custom: other.is_custom === 1, featured: false,
          sort_order: other.sort_order,
        });
      }
    }
  }
  await db.savePlan(ctx.env, {
    key,
    name_ar: nameAr,
    name_en: nameEn,
    blurb_ar: String(fields.blurb_ar ?? '').trim().slice(0, 300),
    blurb_en: String(fields.blurb_en ?? '').trim().slice(0, 300),
    price_monthly: numberOr(fields.price_monthly, existing.price_monthly),
    // السنة تُحسب من المعامل (٩ أشهر) لا من حقل يُكتب يدوياً.
    price_annual: Math.round(numberOr(fields.price_monthly, existing.price_monthly) * ANNUAL_FACTOR),
    currency: existing.currency,
    limits: {
      codes: limitOr('limit_codes', 'codes', 3),
      items: limitOr('limit_items', 'items', 10),
      photos: limitOr('limit_photos', 'photos', 0),
    },
    terms_ar: String(fields.terms_ar ?? '').slice(0, 2000),
    terms_en: String(fields.terms_en ?? '').slice(0, 2000),
    // الحصص الأربع من حقولها: الفراغ يعني القيمة القائمة، و-1 تعني بلا حد.
    scans: quotaOr('quota_scans', 'scans', 5000),
    analytics_days: quotaOr('quota_analytics_days', 'analytics_days', 30),
    seats: quotaOr('quota_seats', 'seats', 1),
    features: featuresAr,
    features_en: featuresEn,
    is_active: fields.is_active === '1',
    is_custom: Boolean(existing.is_custom),
    featured: wantsFeatured,
    sort_order: existing.sort_order,
  });
  // الذاكرة تُبطَل بعد الحفظ، وإلا بقي الموقع يعرض السعر القديم حتى ٣٠ ثانية.
  invalidatePlans();
  await db.audit(ctx.env, ctx.user, 'plan_saved', `plan:${key}`);
  return redirect('/admin/plans?m=plan_saved');
});

post(/^\/admin\/content\/footer\/?$/, async (ctx) => {
  const fields = ctx.form.fields;
  const labelAr = String(fields.label_ar ?? '').trim();
  const labelEn = String(fields.label_en ?? '').trim();
  const url = String(fields.url ?? '').trim();
  if (!/^\/(?!\/)[A-Za-z0-9/_-]*$/.test(url)) return redirect('/admin/content?e=invalid_url');
  if (bilingualProblem(labelAr, labelEn, { limit: 60 })) return redirect('/admin/content?e=invalid_text');
  await db.saveFooterLink(ctx.env, {
    labelAr, labelEn, url,
    sortOrder: Number(fields.sort_order || 0) || 0,
    isActive: fields.is_active === '1',
  });
  await db.audit(ctx.env, ctx.user, 'footer_link_added', `url:${url}`);
  return redirect('/admin/content?m=content_saved');
});

post(/^\/admin\/content\/footer\/(\d+)$/, async (ctx, params) => {
  const fields = ctx.form.fields;
  const labelAr = String(fields.label_ar ?? '').trim();
  const labelEn = String(fields.label_en ?? '').trim();
  const url = String(fields.url ?? '').trim();
  if (!/^\/(?!\/)[A-Za-z0-9/_-]*$/.test(url)) return redirect('/admin/content?e=invalid_url');
  if (bilingualProblem(labelAr, labelEn, { limit: 60 })) return redirect('/admin/content?e=invalid_text');
  await db.saveFooterLink(ctx.env, {
    id: Number(params[0]), labelAr, labelEn, url,
    sortOrder: Number(fields.sort_order || 0) || 0,
    isActive: fields.is_active === '1',
  });
  await db.audit(ctx.env, ctx.user, 'footer_link_saved', `footer:${params[0]}`);
  return redirect('/admin/content?m=content_saved');
});

// ---------------------------------------------------------------- نقطة الدخول

// عنوان أساسي واحد: www يُحوَّل تحويلاً دائماً إلى المضيف المضبوط في APP_BASE_URL،
// فتبقى الجلسة والروابط القانونية وخريطة الموقع على مضيف واحد. لا يعمل التحويل
// إلا إذا كان APP_BASE_URL مضبوطاً وكان الطلب على www.<مضيفه> حصراً.
function canonicalHostRedirect(env, url) {
  // http أولاً: الجلسة والكوكيز لا تُرسل على نص صريح. أي طلب http يُحوَّل إلى
  // https قبل أن يُقرأ أو يُكتب أي شيء، فلا يوجد مسار يخدم محتوى بلا تشفير.
  // تحويل http إلى https في الإنتاج وحده، وليس على عنوان محلي: لا شهادة
  // ولا TLS على 127.0.0.1، فتحويله يجعل كل فحص محلي يفشل بلا سبب.
  const localHost = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(url.hostname);
  if (url.protocol === 'http:' && env.ENVIRONMENT === 'production' && !localHost) {
    const upgraded = new URL(url.href);
    upgraded.protocol = 'https:';
    return new Response(null, {
      status: 301,
      headers: { location: upgraded.href, 'cache-control': 'no-store' },
    });
  }
  const raw = String(env.APP_BASE_URL || '').trim();
  if (!raw) return null;
  let target;
  try {
    target = new URL(raw);
  } catch {
    return null;
  }
  if (!target.hostname || url.hostname === target.hostname) return null;
  if (url.hostname !== `www.${target.hostname}`) return null;
  return new Response(null, {
    status: 301,
    headers: { location: `${target.origin}${url.pathname}${url.search}`, 'cache-control': 'no-store' },
  });
}

export default {
  // Cron يومي: الترحيل اليومي وحذف الخام القديم والجلسات المنتهية.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      runMaintenance(env)
        .then((summary) => console.log('maintenance', JSON.stringify(summary)))
        .catch((error) => console.error('maintenance_failed', error?.message || error)),
    );
  },

  async fetch(request, env, executionCtx) {
    // ترويسة تشخيص دائمة: عدد استعلامات D1 ومجموع زمنها. أرقام فقط، لا نص
    // استعلام ولا اسم جدول ولا معرّف — أداة يقيس بها أي أحد، لا مقياس مؤقت.
    const stats = { queries: 0, ms: 0 };
    const response = await handleRequest(request, instrumentDb(env, stats), executionCtx);
    if (response && response.headers && !response.headers.has('Server-Timing')) {
      response.headers.set('Server-Timing', `db;dur=${Math.round(stats.ms * 10) / 10};desc="${stats.queries}"`);
    }
    return response;
  },
};

// يغلّف D1 لعدّ الاستعلامات وقياس زمنها. لا يغيّر سلوكاً: كل استدعاء يمرّ إلى
// الكائن الأصلي، والنتيجة كما هي. bind() يعيد بياناً جديداً فيُغلَّف بدوره.
function instrumentDb(env, stats) {
  const db = env && env.DB;
  if (!db || typeof db.prepare !== 'function' || db.__timed) return env;
  const wrapStatement = (stmt) => new Proxy(stmt, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function') return value;
      if (prop === 'bind') return (...args) => wrapStatement(value.apply(target, args));
      if (prop === 'first' || prop === 'all' || prop === 'run' || prop === 'raw') {
        return async (...args) => {
          const t0 = Date.now();
          try {
            return await value.apply(target, args);
          } finally {
            stats.ms += Date.now() - t0;
          }
        };
      }
      return value.bind(target);
    },
  });
  const timed = {
    prepare(sql) {
      stats.queries += 1;
      return wrapStatement(db.prepare(sql));
    },
    batch(statements) {
      stats.queries += Array.isArray(statements) ? statements.length : 1;
      const t0 = Date.now();
      return db.batch(statements).finally(() => { stats.ms += Date.now() - t0; });
    },
    exec(sql) { return db.exec(sql); },
    dump() { return db.dump(); },
    __timed: true,
  };
  return { ...env, DB: timed };
}

async function handleRequest(request, env, executionCtx) {

    const url = new URL(request.url);
    let ctx = null;
    try {
      const canonical = canonicalHostRedirect(env, url);
      if (canonical) return canonical;
      await db.ensureSchema(env);
      ctx = await buildContext(request, env, url);
      // سياق التنفيذ يُمرَّر هنا فقط؛ بدونه كان ctx.executionCtx غير معرَّف
      // دائماً، فتعمل كل المهام المؤجّلة (كتابة المسحة، إعادة تجزئة كلمة المرور)
      // في المسار الحرج رغم أن الشيفرة تطلب waitUntil.
      ctx.executionCtx = executionCtx || null;

      if (request.method === 'POST' || request.method === 'PUT' || request.method === 'DELETE') {
        const length = Number(request.headers.get('content-length') || 0);
        if (length > 6 * 1024 * 1024) {
          return applyCookies(ctx, text('الطلب كبير جداً', 413));
        }
        ctx.form = await readForm(request);
        const cookieToken = ctx.csrf;
        const formToken = ctx.form.fields.csrf || request.headers.get('x-csrf-token') || '';
        if (!cookieToken || !formToken || !auth.safeEqual(cookieToken, formToken)) {
          return applyCookies(ctx, html(errorPage(ctx, 403, 'request_refused'), 403));
        }
        const origin = request.headers.get('origin');
        if (origin && origin !== url.origin) {
          return applyCookies(ctx, html(errorPage(ctx, 403, 'request_refused'), 403));
        }
      }

      // حارس بنيوي لكل مسارات الإدارة: يُفحص مرة واحدة هنا، قبل أي معالج، فلا
      // تستطيع شاشة جديدة أن تنسى الفحص. الفحوص داخل المعالجات تبقى كطبقة ثانية.
      if (ctx.path === '/admin' || ctx.path.startsWith('/admin/')) {
        if (!ctx.user) return rl(ctx, '/login');
        if (!ctx.user.is_admin) {
          return applyCookies(ctx, html(errorPage(ctx, 403, 'admin_only', {
            message: {
              ar: 'هذه الصفحة للإدارة وحدها. سجّل الدخول بحساب إداري للوصول إليها.',
              en: 'This page is for administrators only. Sign in with an admin account to reach it.',
            },
          }), 403));
        }
        if (needsVerification(ctx.user)) return rl(ctx, '/verify?e=verify_required');
      }

      // اختيار اللغة: رابط المبدّل يحمل ?lang=en أو ?lang=ar، فيُحفظ الاختيار
      // ثم يُعاد الزائر إلى العنوان النظيف بلغته. وبعد ذلك، طلب بلا بادئة لغة
      // يحترم الاختيار المحفوظ قبل أي شيء آخر.
      if (request.method === 'GET') {
        const chosen = url.searchParams.get('lang');
        if (chosen === 'en' || chosen === 'ar') {
          const clean = new URL(url.toString());
          clean.searchParams.delete('lang');
          const target = chosen === 'en'
            ? `${ctx.base}/en${ctx.path === '/' ? '/' : ctx.path}${clean.search}`
            : `${ctx.base}${ctx.path}${clean.search}`;
          const response = redirect(target, 302);
          response.headers.append('set-cookie', langCookie(chosen));
          return response;
        }
        if (!ctx.langExplicit && ctx.storedLang === 'en' && LOCALIZABLE.test(ctx.path)) {
          return redirect(`${ctx.base}/en${ctx.path === '/' ? '/' : ctx.path}${url.search}`, 302);
        }
      }

      // /en بلا شرطة أخيرة إلى /en/، و/ar/... إلى الجذر: عنوان واحد لكل صفحة.
      const rawLang = LANG_PREFIX.exec(url.pathname);
      if (rawLang && request.method === 'GET') {
        const rest = url.pathname.slice(rawLang[0].length);
        if (rawLang[1] === 'ar') {
          // /ar/... يُحوَّل إلى الجذر ويُثبّت العربية في الكوكي، وإلا عاد الطلب
          // التالي إلى الإنجليزية لمن اختارها سابقاً.
          const toArabic = redirect(`${ctx.base}${rest || '/'}${url.search}`, 301);
          toArabic.headers.append('set-cookie', langCookie('ar'));
          return toArabic;
        }
        if (!rest) return redirect(`${ctx.base}/en/${url.search}`, 301);
      }
      const { handler, params, allowed } = matchRoute(request.method, ctx.path);
      if (!handler && allowed?.length) {
        return applyCookies(ctx, html(errorPage(ctx, 405, 'method_not_allowed'), 405, { allow: allowed.join(', ') }));
      }
      if (!handler) return applyCookies(ctx, html(errorPage(ctx, 404, 'page_not_found'), 404));

      // كاش الحافة لصفحات /p/: السطح العام الوحيد بلا حدّ معدّل. كل فتحة تقرأ
      // صفوفاً من D1، والحصة المجانية خمسة ملايين قراءة يومياً — سكربت واحد
      // يستهلكها فتتوقف صفحات كل المشتركين. ٦٠ ثانية: تعديل القائمة يظهر في دقيقة.
      // يُتجاوَز لـ?preview=1 ولأي زائر مسجّل، فلا يرى المالك أو المحرّر نسخة قديمة.
      // طبقة ثانية بلا كتابة: حدّ في ذاكرة العازل لكل عنوان. الكاش لا يحمي من
      // سكربت يطلب رموزاً مختلفة كل مرة، وكل طلب منها يدفع قراءات D1. الحدّ
      // تقريبي بطبيعته (كل عازل يعدّ وحده) وهذا كافٍ ضد مصدر واحد.
      if (request.method === 'GET' && /^\/p\/[a-z0-9]{4,32}$/.test(ctx.path)) {
        const limited = pageRateLimited(ctx);
        if (limited) return limited;
      }

      // الصفحتان التسويقيتان تُقرأ فيهما الخطط والنصوص من D1 بأربعة استعلامات
      // في كل زيارة، وهما أنسب ما يُكاش: تتغيران بقرار إداري نادر. ستون ثانية
      // على الحافة، وتُبطَلان صراحةً عند حفظ خطة أو نص.
      // /abuse مستثنى بقصد: نموذجه يحمل رمز CSRF مربوطاً بكوكي الزائر،
      // فصفحة مخزّنة تُعطي زائراً رمزاً ليس رمزه فيُرفض إرساله.
      const MARKETING_PATHS = new Set(['/', '/pricing', '/en', '/en/', '/en/pricing',
        '/credits', '/terms', '/privacy', '/robots.txt']);
      const pageMatch = request.method === 'GET'
        ? (/^\/p\/[a-z0-9]{4,32}$/.test(ctx.path) || MARKETING_PATHS.has(ctx.path))
        : false;
      let pageCacheKey = null;
      if (pageMatch) {
        const bypass = url.searchParams.get('preview') === '1' || Boolean(ctx.user);
        if (!bypass) {
          // المفتاح يحمل رقم الصفحة حيث تُرقَّم الصفحة، وإلا رأى الزائر صفحة ١ مكان ٢.
          const variant = PAGED_PATHS.has(url.pathname) ? url.search : '';
          pageCacheKey = new Request(`${url.origin}/__page-cache${url.pathname}${variant}`, { method: 'GET' });
          const hit = await caches.default.match(pageCacheKey);
          if (hit) {
            const cached = new Response(hit.body, { status: hit.status, headers: hit.headers });
            cached.headers.set('x-p-cache', 'HIT');
            cached.headers.set('server-timing', 'db;dur=0;desc="0"');
            return applyCookies(ctx, cached);
          }
        }
      }

      // /api/plan-quote: نداء GET بلا جلسة، بياناته تتغير مرة في الشهر، وكان
      // no-store ويقرأ القاعدة في كل نداء — ٤٠ طلباً متتالياً بلا 429.
      const quoteMatch = request.method === 'GET' && ctx.path === '/api/plan-quote';
      let quoteCacheKey = null;
      if (quoteMatch) {
        quoteCacheKey = new Request(`${url.origin}/__quote-cache/v2${url.pathname}${url.search}`, { method: 'GET' });
        const hit = await caches.default.match(quoteCacheKey);
        if (hit) {
          const cached = new Response(hit.body, { status: hit.status, headers: hit.headers });
          cached.headers.set('x-q-cache', 'HIT');
          cached.headers.set('server-timing', 'db;dur=0;desc="0"');
          return cached;
        }
      }

      const response = await handler(ctx, params);
      if (quoteCacheKey && response.status === 200) {
        try {
          const headers = new Headers(response.headers);
          headers.set('cache-control', 'public, max-age=300, s-maxage=300');
          headers.set('cdn-cache-control', 'max-age=300');
          const forCache = new Response(response.clone().body, { status: 200, headers });
          response.headers.set('x-q-cache', 'MISS');
          response.headers.set('cache-control', 'public, max-age=300, s-maxage=300');
          if (executionCtx && executionCtx.waitUntil) executionCtx.waitUntil(caches.default.put(quoteCacheKey, forCache));
          else await caches.default.put(quoteCacheKey, forCache);
        } catch (error) {
          console.warn('quote_cache_put_failed', error?.message || error);
        }
      }
      if (pageCacheKey && response.status === 200) {
        try {
          const headers = new Headers(response.headers);
          headers.delete('set-cookie');
          // ستون ثانية على كل طبقة: الحافة والمتصفح. كان الرد يحمل ١٤٤٠٠ ثانية
          // (٤ ساعات) فيرى الزائر قائمة قديمة بعد تعديل السعر.
          const ttl = PAGE_CACHE_TTL.get(url.pathname) || 60;
          headers.set('cache-control', `public, max-age=${ttl}, s-maxage=${ttl}`);
          headers.set('cdn-cache-control', `max-age=${ttl}`);
          headers.set('x-p-cache', 'MISS');
          const forCache = new Response(response.clone().body, { status: 200, headers });
          response.headers.set('x-p-cache', 'MISS');
          response.headers.set('cache-control', `public, max-age=${ttl}, s-maxage=${ttl}`);
          response.headers.set('cdn-cache-control', `max-age=${ttl}`);
          if (executionCtx && executionCtx.waitUntil) executionCtx.waitUntil(caches.default.put(pageCacheKey, forCache));
          else await caches.default.put(pageCacheKey, forCache);
        } catch (error) {
          console.warn('page_cache_put_failed', error?.message || error);
        }
      }
      if (request.method === 'HEAD') {
        return applyCookies(ctx, new Response(null, { status: response.status, headers: response.headers }));
      }
      return applyCookies(ctx, response);
    } catch (error) {
      // ١١٠٢ من المنصة ليس دائماً خطأ معالج. حين يُقتل العامل لنقص الذاكرة
      // تُبلّغ tail عنه بـ outcome=exceededCpu ونص "Worker exceeded CPU time
      // limit" وcpuTime=10، وهذا الرقم عند القتل لا قيمة له. قياس على المعاينة:
      // تخصيص ١٠٠-١٢٠ ميغابايت يُقتل بهذه الصورة، وتخصيص ١٣٠+ يرمي RangeError
      // يلتقطه هذا الحد. لذلك عند أي ١١٠٢ أول فرضية هي أكبر تخصيص في الطلب،
      // لا عدد الحلقات. حدّ المعالج الحقيقي نحو ثانية لكل طلب (٥٠٠ مللي ثانية
      // تنجح دائماً، ١٠٠٠-١١٠٠ على الحد)؛ ما دونه لا يفسّر ١١٠٢.
      console.error('unhandled_error', error?.stack || error);
      const fallbackCtx = ctx || { url, base: url.origin, site: SITE, user: null, csrf: '' };
      return applyCookies(fallbackCtx, html(errorPage(fallbackCtx, 500, 'خطأ في الخادم'), 500));
    }
}

// حدّ صفحات /p/ في الذاكرة: نافذة دقيقة لكل عنوان IP، بلا صف في D1.
const PAGE_LIMIT_PER_MIN = 240;
const pageHits = new Map();
function pageRateLimited(ctx) {
  const key = String(ctx.ip || 'unknown');
  const now = Date.now();
  const entry = pageHits.get(key);
  if (!entry || now - entry.start >= 60000) {
    pageHits.set(key, { start: now, count: 1 });
    if (pageHits.size > 5000) {
      for (const [k, v] of pageHits) if (now - v.start >= 60000) pageHits.delete(k);
    }
    return null;
  }
  entry.count += 1;
  if (entry.count <= PAGE_LIMIT_PER_MIN) return null;
  return html(errorPage(ctx, 429, { ar: 'طلبات كثيرة', en: 'Too many requests' }, {
    message: {
      ar: 'فتحت صفحات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.',
      en: 'You opened too many pages in a short time. Wait a minute and try again.',
    },
    contact: ctx.contact || null,
  }), 429);
}
