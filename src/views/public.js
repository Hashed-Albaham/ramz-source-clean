import { DEMO_CREDITS } from '../lib/demo-credits.js';
// الصفحات العامة: الرئيسية، الأسعار، الدخول والتسجيل، الصفحات القانونية، والإعداد الأول.
// تعديل تجريبي للمحتوى العام: يُثبت أن sitemap lastmod يتحرّك مع تعديل صفحة عامة.

import { h, raw, page, csrfInput, planBadge, esc } from '../lib/html.js';
import { PLANS, PLAN_ORDER, plan, priceLabel, SITE, MAX_UPLOAD_BYTES } from '../lib/config.js';
import { plansCountLabel } from '../lib/i18n.js';
import { currentOrder } from '../lib/plans.js';
import { TYPES, TYPE_ORDER } from '../lib/types.js';
import { PASSWORD_MIN_LENGTH } from '../lib/auth.js';
import { googleBlock } from './auth.js';
import { mailConfigured } from '../lib/mail.js';
import { LEGAL } from '../lib/config.js';
import { planRequestMessage, messagingUrl } from '../lib/upgrade.js';
import { graceLabel, purgeLabel } from '../lib/policy.js';
import { makeT, planText, localePath } from '../lib/i18n.js';

// زر التسجيل يتغيّر مع حالة التسجيل: حين يكون مغلقاً لا نرسل الزائر إلى صفحة
// ترفضه بـ403، بل نقول الحقيقة ونعطي من لديه حساب طريق الدخول.
function signupCta(ctx, t, open, cls = 'btn btn-primary btn-block', label = null) {
  if (open) return h`<a class="${cls}" href="/signup">${label || t('home.ctaStart')}</a>`;
  // التسجيل مغلق: لا نرسل الزائر إلى صفحة ترفضه. المسار الوحيد هو رابط التواصل
  // الذي يضبطه المشغّل؛ وإن مسحه تبقى الجملة وحدها بلا رابط ميت.
  const contact = ctx.contact;
  return h`<div class="alert alert-info"><strong>${t('home.ctaClosed')}</strong>${
    contact ? h`<br><a href="${contact.url}" target="_blank" rel="noopener">${contact.label}</a>` : ''
  }<br><a href="/login">${t('home.ctaClosedHint')}</a></div>`;
}

function jsonLd(payload) {
  return `<script type="application/ld+json">${JSON.stringify(payload).replace(/</g, '\\u003c')}</script>`;
}

function structuredData(base, locale = 'ar') {
  const t = makeT(locale);
  const free = plan('free');
  const other = locale === 'en' ? 'ar' : 'en';
  const otherT = makeT(other);
  const product = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: t('brand.name'),
    alternateName: otherT('brand.name'),
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'QR code manager',
    operatingSystem: 'Web',
    url: `${base}${localePath('/', locale)}`,
    description: t('site.description'),
    inLanguage: locale,
    offers: currentOrder().map((key) => ({
      '@type': 'Offer',
      name: t(`plan.${key}.name`),
      price: String(plan(key).priceUsd),
      priceCurrency: 'USD',
      priceSpecification: priceSpecs(key),
      description: t('schema.codeLimit', { count: plan(key).codeLimit }),
      url: `${base}${localePath('/pricing', locale)}`,
      availability: 'https://schema.org/InStock',
    })),
    featureList: [
      t('home.types.title'),
      t('home.trust.hosted'),
      t('home.feat1t'),
      t('home.feat2t'),
      t('home.trust.export'),
    ],
  };

  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: locale,
    mainEntity: faqItems(t, locale).map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  return jsonLd(product) + jsonLd(faq);
}

// الأسئلة الشائعة: مصدر واحد يغذّي القسم في الرئيسية وصفحة /faq وبيانات JSON-LD،
// فإضافة سؤال واحد تظهر في الثلاثة ولا تبقى نسخة قديمة في مكان.
export const FAQ_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function faqItems(t, locale = 'ar') {
  const count = plan('free').codeLimit;
  const grace = graceLabel(locale);
  const purge = purgeLabel(locale);
  return FAQ_NUMBERS.map((n) => ({
    q: t(`home.faq.q${n}`),
    a: t(`home.faq.a${n}`, { count, grace, purge }),
  }));
}

export function faqPage(ctx) {
  const t = ctx.t || makeT(ctx.locale);
  const items = faqItems(t, ctx.locale);
  const body = h`
<section class="section">
  <div class="container narrow">
    <div class="section-head">
      <p class="section-kicker">${t('home.faq.title')}</p>
      <h1 class="section-title">${t('faq.pageTitle')}</h1>
      <p class="section-sub">${t('faq.pageSub')}</p>
    </div>
    ${items.map((item) => h`<details class="faq"><summary>${item.q}</summary><p>${item.a}</p></details>`)}
    <p class="center mt-24"><a class="link-arrow" href="/pricing">${t('nav.pricing')}</a></p>
  </div>
</section>`;

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: ctx.locale,
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
  return page(ctx, {
    body,
    title: t('faq.metaTitle'),
    active: 'faq',
    canonicalPath: '/faq',
    headExtra: jsonLd(faqLd),
  });
}

export function home(ctx, { signupOpen = true } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  const free = plan('free');
  const pro = plan('pro');
  const freeText = planText(t, 'free');
  const proText = planText(t, 'pro');
  // بطاقتان في الرئيسية، من نفس مصدر صفحة الأسعار.
  // عدد الخطط من الجدول نفسه: النص والبطاقات كلها من مصدر واحد.
  const planCount = currentOrder().length;
  const planCountText = plansCountLabel(planCount, ctx.locale);
  const previewCards = currentOrder().map((key, index) => {
    const info = planText(t, key);
    // الشارة من سجل الخطة (قرار المشغّل)، وواحدة على الأكثر: أول خطة مفعّلة.
    const featured = plan(key).featured === true
      && currentOrder().filter((k) => plan(k).featured === true)[0] === key;
    return h`<article class="card plan${featured ? ' plan-featured' : ''}">
        ${featured ? h`<span class="plan-flag">${t('pr.mostPicked')}</span>` : ''}
        <h2>${info.name}</h2>
        <p class="price"><span class="price-num">${priceLabel(key, ctx.locale)}</span><span class="price-period"> / ${info.period}</span></p>
        <p class="muted">${info.blurb}</p>
        <ul class="plan-features">${info.features.map((item) => h`<li>${item}</li>`)}</ul>
        ${signupCta(ctx, t, signupOpen, featured ? 'btn btn-primary btn-block' : 'btn btn-outline btn-block', info.cta)}
      </article>`;
  });
  const typeName = (key) => t(`type.${key}.name`);
  const typeBlurb = (key) => t(`type.${key}.blurb`);

  const body = h`
<section class="hero">
  <div class="container hero-grid">
    <div class="hero-copy">
      <p class="eyebrow"><span class="dot"></span> ${t('home.eyebrow')}</p>
      <h1>${ctx.texts?.['home.hero.title'] || t('home.title')}</h1>
      <p class="lead">${ctx.texts?.['home.hero.sub'] || t('home.lead')}</p>
      <div class="hero-actions">
        ${signupCta(ctx, t, signupOpen, 'btn btn-primary btn-lg', ctx.texts?.['home.cta.start'])}
        <a class="btn btn-outline btn-lg" href="/pricing">${ctx.texts?.['home.cta.pricing'] || t('home.ctaPricing')}</a>
      </div>
      <ul class="hero-trust">
        <li><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9 17.5 20 6.5"/></svg> ${t('home.trust1', { count: free.codeLimit })}</li>
        <li><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9 17.5 20 6.5"/></svg> ${t('home.trust2')}</li>
        <li><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9 17.5 20 6.5"/></svg> ${t('home.trust3')}</li>
      </ul>
    </div>
    <div class="hero-visual">
      <div class="showcase">
        <div class="showcase-head">
          <span class="showcase-dot"></span><span class="showcase-dot"></span><span class="showcase-dot"></span>
          <span class="showcase-title">${t('home.showcase.code')}</span>
          <span class="badge badge-ok u-mis-auto">${t('home.showcase.published')}</span>
        </div>
        <div class="showcase-body">
          <div class="showcase-qr"><img src="/qr-demo.png" width="132" height="132" alt="${t('home.showcase.hint')}"></div>
          <div class="showcase-meta">
            <div class="showcase-link">${t('home.showcase.slug')}</div>
            <div class="showcase-stats">
              <div class="showcase-stat"><span>${t('home.showcase.scans')}</span></div>
              <div class="showcase-stat"><span>${t('home.showcase.week')}</span></div>
              <div class="showcase-stat"><span>${t('home.showcase.sections')}</span></div>
            </div>
            <div class="spark" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
          </div>
        </div>
        <p class="qr-hint u-center-m0">${t('home.showcase.hint')}</p>
      </div>
    </div>
  </div>
</section>

<section class="trust-strip">
  <div class="container trust-grid">
    <div class="trust-item"><span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 20h1"/></svg></span><div><b>${t('home.trust.types')}</b><span>${t('home.trust.typesSub')}</span></div></div>
    <div class="trust-item"><span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 14h6"/></svg></span><div><b>${t('home.trust.hosted')}</b><span>${t('home.trust.hostedSub')}</span></div></div>
    <div class="trust-item"><span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg></span><div><b>${t('home.trust.scans')}</b><span>${t('home.trust.scansSub')}</span></div></div>
    <div class="trust-item"><span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/></svg></span><div><b>${t('home.trust.export')}</b><span>${t('home.trust.exportSub')}</span></div></div>
  </div>
</section>

<section class="section" id="types">
  <div class="container">
    <div class="section-head">
      <p class="section-kicker">${t('home.types.kicker')}</p>
      <h2 class="section-title">${t('home.types.title')}</h2>
      <p class="section-sub">${t('home.types.sub')}</p>
    </div>
    <div class="type-grid">
      ${TYPE_ORDER.map((key) => h`
        <article class="type-card type-card-static">
          <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${raw(TYPES[key].icon)}</svg></span>
          <h3>${typeName(key)}</h3>
          <p class="muted small">${typeBlurb(key)}</p>
          <span class="type-note">${TYPES[key].counts ? t('type.counts') : t('type.noCounts')}</span>
        </article>`)}
    </div>
  </div>
</section>

<section class="section section-alt" id="how">
  <div class="container">
    <div class="section-head">
      <p class="section-kicker">${t('home.how.kicker')}</p>
      <h2 class="section-title">${ctx.texts?.['home.how.title'] || t('home.how.title')}</h2>
      <p class="section-sub">${t('home.how.sub')}</p>
    </div>
    <ol class="steps">
      <li><span class="step-num">1</span><h3>${t('home.how.s1t')}</h3><p>${t('home.how.s1d')}</p></li>
      <li><span class="step-num">2</span><h3>${t('home.how.s2t')}</h3><p>${t('home.how.s2d')}</p></li>
      <li><span class="step-num">3</span><h3>${t('home.how.s3t')}</h3><p>${t('home.how.s3d')}</p></li>
    </ol>
  </div>
</section>

<section class="section" id="features">
  <div class="container">
    <div class="section-head">
      <p class="section-kicker">${t('home.features.kicker')}</p>
      <h2 class="section-title">${ctx.texts?.['home.features.title'] || t('home.features.title')}</h2>
      <p class="section-sub">${t('home.features.sub')}</p>
    </div>
    <div class="grid-cards">
      <article class="card feature">
        <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h10M4 17h7"/></svg></span>
        <h3>${t('home.feat1t')}</h3><p>${t('home.feat1d')}</p>
      </article>
      <article class="card feature">
        <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg></span>
        <h3>${t('home.feat2t')}</h3><p>${t('home.feat2d')}</p>
      </article>
      <article class="card feature">
        <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/></svg></span>
        <h3>${t('home.feat3t')}</h3><p>${t('home.feat3d')}</p>
      </article>
      <article class="card feature">
        <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 8.5a16 16 0 0 1 20 0"/><path d="M5 12a11 11 0 0 1 14 0"/><path d="M8.5 15.5a6 6 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/></svg></span>
        <h3>${t('home.feat4t')}</h3><p>${t('home.feat4d')}</p>
      </article>
      <article class="card feature">
        <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3 4 6.5v6c0 4.4 3.3 7.5 8 8.5 4.7-1 8-4.1 8-8.5v-6z"/><path d="m9 12 2 2 4-4"/></svg></span>
        <h3>${t('home.feat5t')}</h3><p>${t('home.feat5d')}</p>
      </article>
      <article class="card feature">
        <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="3"/></svg></span>
        <h3>${t('home.feat6t')}</h3><p>${t('home.feat6d')}</p>
      </article>
    </div>
  </div>
</section>

<section class="section section-alt" id="pricing-preview">
  <div class="container">
    <div class="section-head">
      <p class="section-kicker">${t('home.pricing.kicker')}</p>
      <h2 class="section-title">${t('home.pricing.title')}</h2>
      <p class="section-sub">${t('home.pricing.sub', { plans: planCountText })}</p>
    </div>
    <div class="pricing-grid">
      ${previewCards}
    </div>
    <p class="center mt-24"><a class="link-arrow" href="/pricing">${t('home.pricing.compare', { count: planCount })}</a></p>
  </div>
</section>

<section class="section" id="faq">
  <div class="container narrow">
    <div class="section-head">
      <p class="section-kicker">${t('home.faq.title')}</p>
      <h2 class="section-title">${t('faq.pageTitle')}</h2>
    </div>
    ${faqItems(t, ctx.locale).map((item) => h`<details class="faq"><summary>${item.q}</summary><p>${item.a}</p></details>`)}
    <p class="center mt-24"><a class="link-arrow" href="/faq">${t('faq.all')}</a></p>
  </div>
</section>`;

  return page(ctx, {
    body,
    title: t('home.metaTitle'),
    active: 'home',
    canonicalPath: '/',
    headExtra: structuredData(ctx.base, ctx.locale),
  });
}

export function pricing(ctx, { signupOpen = true, paymentsLive = false } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  // المفتاح شهري/سنوي: السنوي هو المحدد افتراضياً لأنه أوضح للمشتري،
  // والاختيار في العنوان (?period=monthly) فلا يحتاج سكربتاً.
  const period = ctx.url && ctx.url.searchParams.get('period') === 'monthly' ? 'monthly' : 'annual';
  const periodPrice = (key) => (period === 'annual' ? plan(key).priceAnnual : plan(key).priceUsd);
  const periodLabel = (key, locale) => {
    const value = Number(periodPrice(key) || 0);
    if (!value) return locale === 'en' ? 'Free' : 'مجاناً';
    return locale === 'en' ? `$${value}` : `${value}$`;
  };
  // الصفحة تُبنى من الخطط النشطة في الجدول، لا من خانتين ثابتتين: خطة رابعة
  // تُضاف من الإدارة تظهر هنا بلا كود.
  const order = currentOrder();
  const limitLabel = (value, unlimited, none) => (value === -1 ? unlimited : (value === 0 ? none : String(value)));
  const planCard = (key, index) => {
    const info = planText(t, key);
    // الشارة من سجل الخطة (قرار المشغّل)، وواحدة على الأكثر: أول خطة مفعّلة.
    const featured = plan(key).featured === true
      && currentOrder().filter((k) => plan(k).featured === true)[0] === key;
    return h`<article class="card plan${featured ? ' plan-featured' : ''}">
        ${featured ? h`<span class="plan-flag">${t('pr.mostPicked')}</span>` : ''}
        <h2>${info.name}</h2>
        <p class="price"><span class="price-num">${periodLabel(key, ctx.locale)}</span><span class="price-period"> / ${plan(key).priceUsd > 0 ? (period === 'annual' ? t('pr.perYear') : t('pr.perMonth')) : t('pr.always')}</span></p>
        ${period === 'annual' && plan(key).priceUsd > 0 ? h`<p class="muted small">${t('pr.annualSave', { months: String(12 - Number(plan(key).priceAnnual / plan(key).priceUsd)) })}</p>` : ''}
        <p class="muted">${info.blurb}</p>
        <ul class="plan-features">${info.features.map((item) => h`<li>${item}</li>`)}</ul>
        ${(plan(key).termsAr || plan(key).termsEn) ? h`<p class="plan-terms muted small">${ctx.locale === 'en' ? (plan(key).termsEn || plan(key).termsAr) : (plan(key).termsAr || plan(key).termsEn)}</p>` : ''}
        ${(() => {
          // الدفع موقوف: زر «ترقية» يفتح واتساب برسالة تحمل الخطة والسعرين
          // وبريد الحساب إن كان مسجلاً. زر واحد فقط، ولا زر دفع وهمي بجانبه.
          const cls = featured ? 'btn btn-primary btn-block' : 'btn btn-outline btn-block';
          // مسار واحد: زائر يختار خطة فيُحال إلى الدخول ومعه اختياره، وبعد الدخول
          // يعود إلى /billing والخطة محددة. ومسجّل يضغط فيُنشأ الطلب فعلاً.
          if (paymentsLive || key === 'free') return signupCta(ctx, t, signupOpen, cls, info.cta);
          if (!ctx.user) {
            const next = `/billing?plan=${key}&period=${period}`;
            return h`<a class="${cls}" href="/login?next=${encodeURIComponent(next)}">${info.cta}</a>
        <p class="muted small">${t('pr.chooseThenLogin')}</p>`;
          }
          return h`<form method="post" action="/billing/request" class="form">${csrfInput(ctx)}
            <input type="hidden" name="plan" value="${esc(key)}">
            <button class="${cls}" type="submit">${info.cta}</button>
          </form>
          <p class="muted small">${t('pr.waHint')}</p>`;
        })()}
      </article>`;
  };
  // كل خلية تحمل اسم خطتها في data-label: على العرض الضيق يُخفى رأس الجدول،
  // فبدون الاسم يظهر الرقم وحده بلا خطة تُنسب إليه.
  const limitRow = (title, pick) => h`<tr><th scope="row">${title}</th>${order.map((key) => h`<td data-label="${planText(t, key).name}">${pick(plan(key))}</td>`)}</tr>`;

  const body = h`
<section class="section">
  <div class="container">
    <div class="section-head">
      <p class="section-kicker">${t('pr.kicker')}</p>
      <h1 class="page-title">${t('pr.title')}</h1>
      <p class="section-sub">${t('pr.sub')}</p>
    </div>
    <div class="billing-toggle" role="group" aria-label="${t('pr.billingLabel')}">
      <a class="toggle-opt${period === 'annual' ? ' is-on' : ''}" href="/pricing?period=annual" aria-current="${period === 'annual' ? 'true' : 'false'}">${t('pr.perYear')} · ${t('pr.annualBadge')}</a>
      <a class="toggle-opt${period === 'monthly' ? ' is-on' : ''}" href="/pricing?period=monthly" aria-current="${period === 'monthly' ? 'true' : 'false'}">${t('pr.perMonth')}</a>
    </div>
    <div class="pricing-grid">
      ${order.map((key, index) => planCard(key, index))}
    </div>

    <h2 class="section-title mt-48">${t('pr.compareTitle')}</h2>
    <div class="table-wrap mt-16">
      <table class="table">
        <thead><tr><th scope="col">${t('pr.colFeature')}</th>${order.map((key) => h`<th scope="col">${planText(t, key).name}</th>`)}</tr></thead>
        <tbody>
          ${limitRow(t('pr.limitCodes'), (item) => limitLabel(item.codeLimit, '∞', '0'))}
          ${limitRow(t('pr.limitItems'), (item) => limitLabel(item.itemLimit, t('pr.unlimited'), '0'))}
          ${limitRow(t('pr.limitPhotos'), (item) => limitLabel(item.photoLimit, t('pr.unlimited'), t('pr.noPhotos')))}
          ${limitRow(t('pr.limitPhotoSize'), () => t('pr.photoSizeValue', { mb: String(Math.round(MAX_UPLOAD_BYTES / 1048576)) }))}
          ${limitRow(t('pr.limitScans'), (item) => limitLabel(item.scanLimit, t('pr.unlimited'), '0'))}
        </tbody>
      </table>
    </div>

    <div class="note mt-32">
      <h2 class="note-title">${t('pr.noteTitle')}</h2>
      <p class="muted u-m0">${t('pr.note')}</p>
    </div>

    <div class="mt-48">
      <h2 class="section-title">${t('pr.faqTitle')}</h2>
      <details class="faq mt-16"><summary>${t('pr.q1')}</summary><p>${t('pr.a1', { grace: graceLabel(ctx.locale), purge: purgeLabel(ctx.locale) })}</p></details>
      <details class="faq"><summary>${t('pr.q2')}</summary><p>${t('pr.a2')}</p></details>
      <details class="faq"><summary>${t('pr.q3')}</summary><p>${t('pr.a3', { grace: graceLabel(ctx.locale), purge: purgeLabel(ctx.locale) })}</p></details>
      <details class="faq"><summary>${t('pr.q4')}</summary><p>${t('pr.a4')}</p></details>
      <p class="muted small mt-24">${t('bill.policy', { grace: graceLabel(ctx.locale) })}</p>
    </div>
  </div>
</section>`;

  return page(ctx, {
    title: t('pr.metaTitle'),
    description: t('pr.metaDesc'),
    body,
    active: 'pricing',
    canonicalPath: '/pricing',
    headExtra: pricingData(ctx.base, ctx.locale),
  });
}

// بيانات صفحة الأسعار: تُبنى من الخطط النشطة نفسها التي تُرسم منها الصفحة،
// فلا ينفصل السعر في البيانات المنظمة عن السعر المعروض.
// سعر واحد بلا مدة يقرأه المحرّك «٣ دولار» لخطة يراها الزائر «٢٧$ سنوياً».
// priceSpecification يقول المدة صراحةً: شهرية وسنوية، كل واحدة بسعرها.
function priceSpecs(key) {
  const item = plan(key);
  const monthly = Number(item.priceUsd || 0);
  const annual = Number(item.priceAnnual || 0);
  const spec = (amount, unit) => ({
    '@type': 'UnitPriceSpecification',
    price: String(amount),
    priceCurrency: 'USD',
    billingDuration: { '@type': 'QuantitativeValue', value: 1, unitCode: unit },
  });
  const out = [];
  if (monthly > 0) out.push(spec(monthly, 'MON'));
  if (annual > 0) out.push(spec(annual, 'ANN'));
  if (!out.length) out.push(spec(0, 'MON'));
  return out;
}

function pricingData(base, locale = 'ar') {
  const t = makeT(locale);
  const url = `${base}${localePath('/pricing', locale)}`;
  const product = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: t('brand.name'),
    description: t('site.description'),
    brand: { '@type': 'Brand', name: t('brand.name') },
    url,
    offers: currentOrder().map((key) => ({
      '@type': 'Offer',
      name: planText(t, key).name,
      price: String(plan(key).priceUsd),
      priceCurrency: 'USD',
      priceSpecification: priceSpecs(key),
      url,
      availability: 'https://schema.org/InStock',
      description: t('schema.codeLimit', { count: plan(key).codeLimit }),
    })),
  };
  return jsonLd(product);
}

function authSide(headline, points) {
  return h`<aside class="auth-side">
    <h2>${headline}</h2>
    <ul class="auth-points">
      ${points.map(([icon, text]) => h`<li><span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${raw(icon)}</svg></span><span>${text}</span></li>`)}
    </ul>
  </aside>`;
}

const CHECK_ICON = '<path d="M4 12.5 9 17.5 20 6.5"/>';
const EDIT_ICON = '<path d="M4 20h4L20 8l-4-4L4 16z"/>';
const CHART_ICON = '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>';

function authShell(title, subtitle, form, footer, side = '') {
  return h`
<section class="section">
  <div class="container auth-split">
    <div class="card auth-card">
      <h1 class="auth-title">${title}</h1>
      <p class="muted">${subtitle}</p>
      ${form}
      ${footer}
    </div>
    ${side}
  </div>
</section>`;
}

export function login(ctx, { email = '', googleEnabled = false, signupClosed = false } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  // اختيار الخطة يُحفظ عبر الدخول: الحقل المخفي يعيد الزائر إلى /billing بخطته.
  const next = String(ctx.url?.searchParams?.get('next') || '');
  // سبب الوصول إلى هذه الصفحة: انتهاء جلسة أو خروج مقصود، فيُقال بصراحة.
  const reason = String(ctx.url?.searchParams?.get('e') || '');
  const notice = reason === 'session_expired'
    ? h`<p class="form-note form-note-warn">${t('auth.login.expired')}</p>`
    : '';
  const form = h`
<form method="post" action="/login" class="form">
  ${csrfInput(ctx)}
  ${next ? h`<input type="hidden" name="next" value="${next}">` : ''}
  <label class="field">
    <span class="field-label">${t('auth.email')}</span>
    <input class="input" type="email" name="email" value="${email}" autocomplete="email" required autofocus placeholder="name@example.com" dir="ltr">
  </label>
  <label class="field">
    <span class="field-label">${t('auth.password')}</span>
    <input class="input" type="password" name="password" autocomplete="current-password" required>
  </label>
  <button class="btn btn-primary btn-block" type="submit">${t('auth.login.submit')}</button>
</form>`;
  const footer = h`
<p class="center small muted mt-24"><a href="/forgot">${t('auth.login.forgot')}</a></p>
<p class="center small muted">${t('auth.login.noAccount')} <a class="link-text" href="/signup${next ? `?next=${encodeURIComponent(next)}` : ''}">${t('auth.login.create')}</a></p>`;
  return page(ctx, {
    title: t('auth.login.title'),
    description: t('auth.login.metaDesc'),
    body: authShell(
      t('auth.login.title'),
      googleEnabled ? t('auth.login.subGoogle') : t('auth.login.sub'),
      h`${notice}${googleEnabled ? googleBlock(ctx, { action: t('auth.google.login') }) : ''}${googleEnabled && signupClosed ? h`<p class="center small muted">${t('auth.google.existingOnly')}</p>` : ''}${form}`,
      footer,
      authSide(t('auth.login.sideTitle'), [
        [CHART_ICON, t('auth.login.side1')],
        [EDIT_ICON, t('auth.login.side2')],
        [CHECK_ICON, t('auth.login.side3')],
      ]),
    ),
    noindex: true,
    canonicalPath: '/login',
  });
}

export function signup(ctx, { email = '', name = '', googleEnabled = false } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  // اختيار الخطة يعبر التسجيل أيضاً.
  const signupNext = String(ctx.url?.searchParams?.get('next') || '');
  const form = h`
<form method="post" action="/signup" class="form">
  ${csrfInput(ctx)}
  ${signupNext ? h`<input type="hidden" name="next" value="${signupNext}">` : ''}
  <label class="field">
    <span class="field-label">${t('auth.name')} <span class="muted small">(${t('auth.optional')})</span></span>
    <input class="input" type="text" name="name" value="${name}" autocomplete="name" maxlength="60">
  </label>
  <label class="field">
    <span class="field-label">${t('auth.email')}</span>
    <input class="input" type="email" name="email" value="${email}" autocomplete="email" required autofocus placeholder="name@example.com" dir="ltr">
  </label>
  <label class="field">
    <span class="field-label">${t('auth.password')}</span>
    <input class="input" type="password" name="password" autocomplete="new-password" required minlength="${PASSWORD_MIN_LENGTH}">
    <span class="hint">${t('auth.pwHint', { n: PASSWORD_MIN_LENGTH })}</span>
  </label>
  <label class="field">
    <span class="field-label">${t('auth.confirmPassword')}</span>
    <input class="input" type="password" name="password2" autocomplete="new-password" required minlength="${PASSWORD_MIN_LENGTH}">
  </label>
  <button class="btn btn-primary btn-block" type="submit">${t('auth.signup.submit')}</button>
</form>`;
  const agree = t('auth.signup.agree', {
    terms: `<a href="/terms">${t('footer.terms')}</a>`,
    privacy: `<a href="/privacy">${t('footer.privacy')}</a>`,
    aup: `<a href="/acceptable-use">${t('footer.aup')}</a>`,
  });
  const footer = h`
${mailConfigured(ctx.env || {})
  ? h`<p class="center small muted mt-24">${t('auth.signup.verifyNote')}</p>`
  : h`<p class="center small muted mt-24">${t('auth.signup.noVerifyNote')}</p>`}
<p class="center small muted mt-24">${raw(agree)}</p>
<p class="center small muted">${t('auth.signup.hasAccount')} <a class="link-text" href="/login">${t('auth.signup.signin')}</a></p>`;
  return page(ctx, {
    title: t('auth.signup.title'),
    description: t('auth.signup.metaDesc'),
    body: authShell(
      t('auth.signup.title'),
      t('auth.signup.sub'),
      h`${googleEnabled ? googleBlock(ctx, { action: t('auth.google.signup') }) : ''}${form}`,
      footer,
      authSide(t('auth.signup.sideTitle'), [
        [CHECK_ICON, t('auth.signup.side1')],
        [EDIT_ICON, t('auth.signup.side2')],
        [CHART_ICON, t('auth.signup.side3')],
      ]),
    ),
    noindex: true,
    canonicalPath: '/signup',
  });
}

export function forgot(ctx) {
  const t = ctx.t || makeT(ctx.locale);
  // لا نوعد برابط يصل بالبريد حين لا يكون البريد موصولاً: النموذج يبقى، والوعد يصحّح.
  const mailOn = mailConfigured(ctx.env || {});
  const mailNote = mailOn ? '' : h`<div class="alert alert-info">${raw(t('auth.forgot.mailOff', { email: `<a href="mailto:${esc(LEGAL.abuseEmail || 'abuse@ramz.page')}" dir="ltr">${esc(LEGAL.abuseEmail || 'abuse@ramz.page')}</a>` }))}</div>`;
  const form = h`
${mailNote}
<form method="post" action="/forgot" class="form">
  ${csrfInput(ctx)}
  <label class="field">
    <span class="field-label">${t('auth.email')}</span>
    <input class="input" type="email" name="email" autocomplete="email" required autofocus placeholder="name@example.com" dir="ltr">
  </label>
  <button class="btn btn-primary btn-block" type="submit">${t('auth.forgot.submit')}</button>
</form>`;
  const footer = h`<p class="center small muted mt-24"><a href="/login">${t('auth.forgot.back')}</a></p>`;
  return page(ctx, {
    title: t('auth.forgot.title'),
    description: t('auth.forgot.metaDesc'),
    body: authShell(t('auth.forgot.title'), mailOn ? t('auth.forgot.sub') : t('auth.forgot.subNoMail'), form, footer,
      authSide(t('auth.forgot.sideTitle'), [
        [CHECK_ICON, t('auth.forgot.side1')],
        [CHECK_ICON, t('auth.forgot.side2')],
      ])),
    noindex: true,
    canonicalPath: '/forgot',
  });
}

export function reset(ctx, token) {
  const t = ctx.t || makeT(ctx.locale);
  const form = h`
<form method="post" action="/reset/${token}" class="form">
  ${csrfInput(ctx)}
  <label class="field">
    <span class="field-label">${t('auth.newPassword')}</span>
    <input class="input" type="password" name="password" autocomplete="new-password" required minlength="${PASSWORD_MIN_LENGTH}" autofocus>
  </label>
  <label class="field">
    <span class="field-label">${t('auth.confirmPassword')}</span>
    <input class="input" type="password" name="password2" autocomplete="new-password" required minlength="${PASSWORD_MIN_LENGTH}">
  </label>
  <button class="btn btn-primary btn-block" type="submit">${t('auth.reset.submit')}</button>
</form>`;
  return page(ctx, {
    title: t('auth.reset.title'),
    description: t('auth.reset.metaDesc'),
    body: authShell(t('auth.reset.title'), t('auth.reset.sub'), form, ''),
    noindex: true,
    canonicalPath: `/reset/${token}`,
  });
}

// صفحة مصادر صور العرض: تُبنى من الملف المولَّد، لا تُكتب بيد. الصور في العرض
// مرخّصة بـCC BY / CC BY-SA، وشرطها ذكر المصوّر والرخصة والمصدر — وذكر التعديل
// (قصّ وتصغير إلى 4:3) شرطٌ إضافي في CC BY-SA.
export function credits(ctx) {
  const t = ctx.t || makeT(ctx.locale);
  const en = ctx.locale === 'en';
  // مطويّات أصلية بلا JavaScript: سطر واحد لكل صورة يُقرأ كصف على كل المقاسات
  // (اسم يميناً، رخصة شارةً، مصدر)، والتفاصيل عند الفتح. قالب واحد لا نسختان.
  // بعض عناوين ملفات ويكيميديا تصل مشفّرة بالنسبة المئوية (%D8%B3...)، فيرى
  // الزائر رموزاً لا اسماً. الفكّ عند العرض، وإن فشل يبقى النص كما هو.
  const safeDecode = (raw) => {
    try { return decodeURIComponent(String(raw || '')); } catch { return String(raw || ''); }
  };
  const titleOf = (raw) => {
    const text = String(raw || '');
    try { return decodeURIComponent(text); } catch { return text; }
  };
  // الصفحة كانت تُرجع كل الصفوف بلا سقف (١٥١ صفاً والعدد ينمو مع كل صورة).
  // صارت صفحة واحدة من ٥٠ صفاً: الرقم `id="credit-N"` يبقى على الصف الكامل
  // لأن N هو ترتيبه في الملف كله لا في الصفحة، فلا تنكسر إحالات الإسناد.
  const PER_PAGE = 50;
  const total = DEMO_CREDITS.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const pageNo = Math.min(pages, Math.max(1, Number(ctx.url?.searchParams?.get('page') || 1) || 1));
  const from = (pageNo - 1) * PER_PAGE;
  const slice = DEMO_CREDITS.slice(from, from + PER_PAGE);
  const pager = pages > 1 ? h`<nav class="pager" aria-label="${en ? 'Pages' : 'الصفحات'}">
      ${pageNo > 1 ? h`<a class="btn btn-ghost btn-sm" href="/credits?page=${pageNo - 1}">${en ? 'Previous' : 'السابق'}</a>` : ''}
      <span class="muted small">${en ? `Page ${pageNo} of ${pages} · ${total} rows` : `صفحة ${pageNo} من ${pages} · ${total} صفاً`}</span>
      ${pageNo < pages ? h`<a class="btn btn-ghost btn-sm" href="/credits?page=${pageNo + 1}">${en ? 'Next' : 'التالي'}</a>` : ''}
    </nav>` : '';
  const rows = slice.map((c, i) => h`<details class="credit" id="credit-${from + i + 1}"${i === 0 ? ' open' : ''}>
    <summary>
      <span class="credit-name">${en ? c.itemEn : c.itemAr}</span>
      <span class="credit-badge">${c.license}</span>
      ${c.required === false ? h`<span class="credit-badge credit-badge-free">${en ? 'no attribution required' : 'لا يشترط ذكراً'}</span>` : ''}
      <span class="credit-file" dir="ltr">${c.file}</span>
      <span class="credit-src" dir="ltr">${safeDecode((c.source || '').replace(/^https?:\/\//, '').replace('/wiki/File:', ' · '))}</span>
    </summary>
    <dl class="credit-body">
      <div><dt>${en ? 'Photographer' : 'المصوّر'}</dt><dd dir="ltr">${c.by}</dd></div>
      <div><dt>${en ? 'Licence' : 'الرخصة'}</dt><dd><a href="${c.licenseUrl}" rel="license nofollow noopener" target="_blank">${c.license}</a></dd></div>
      <div><dt>${en ? 'Original title' : 'العنوان الأصلي'}</dt><dd dir="ltr">${titleOf(c.title)}</dd></div>
      <div><dt>${en ? 'File on this site' : 'الملف على هذا الموقع'}</dt><dd dir="ltr">${c.file}</dd></div>
      <div><dt>${en ? 'Source' : 'المصدر'}</dt><dd><a href="${c.source}" rel="noopener nofollow" target="_blank">${en ? 'Wikimedia Commons' : 'ويكيميديا كومنز'} — ${titleOf(c.title).replace(/_/g, ' ').replace(/^File:/, '')}</a></dd></div>
    </dl>
  </details>`);
  const body = h`
<section class="section section-tight">
  <div class="container">
    <h1 class="page-title">${en ? 'Image credits' : 'مصادر الصور'}</h1>
    <p class="muted">${en
      ? 'Photos on the demo pages come from Wikimedia Commons under the licences below. They were cropped to a 4:3 ratio and resized to 480x360, then shown in cards with a further crop (square thumbnails, 16:9 featured card). That modification is published under the same licence as the original.'
      : 'صور صفحات العرض من ويكيميديا كومنز تحت الرخص أدناه. قُصّت إلى نسبة 4:3 وصُغّرت إلى 480×360، ثم تُعرض في البطاقات بقصّ إضافي (المصغّرات مربّعة والبطاقة المميزة 16:9). وهذا التعديل يُنشر بالرخصة نفسها التي جاء بها الأصل.'}</p>
    <div class="credits-list mt-16">${rows}</div>
    ${pager}
    <p class="muted small mt-16">${en
      ? 'Photos released under CC0 need no attribution and are not listed here.'
      : 'الصور المرفوعة بـCC0 لا تشترط ذكراً ولا تُدرج في هذا الجدول.'}</p>
  </div>
</section>`;
  return page(ctx, {
    title: en ? 'Image credits' : 'مصادر الصور',
    description: en ? 'Sources and licences of the photos used on the demo pages.' : 'مصادر الصور ورخصها في صفحات العرض.',
    body,
    noindex: true,
    canonicalPath: '/credits',
  });
}
