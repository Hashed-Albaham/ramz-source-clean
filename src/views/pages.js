import { ASSET_VERSION } from '../lib/build.js';
// الصفحات المستضافة التي تُفتح لمن يمسح الرمز.
// صفحة واحدة لكل نوع، بتصميم واحد: بطاقة في الوسط تعمل على الهاتف أولاً،
// وتُقرأ كاملة بلا JavaScript.

import { h, raw, esc, RAMZ_MARK } from '../lib/html.js';

// العنوان الذي يُعرض ويُشارك: القانوني دائماً، لا مضيف المعاينة.
const PUBLIC_HOST = 'ramz.page';
import { currencySymbol, initials, payload as typePayload } from '../lib/types.js';
import { qrSvg } from '../lib/qr.js';
import { designFor } from '../lib/design.js';
import { makeT, countText } from '../lib/i18n.js';
import { hostedTranslator } from '../lib/content-map.js';
import { formatPrice } from '../lib/config.js';

// noindex الافتراضي يتبع الرمز نفسه: صاحب الرمز يقرر الفهرسة، والطلب يحمله في ctx.
function shell(ctx, { title, description, body, noindex = ctx.noindex === true, slug = '', extraHead = '', styles = [], demo = false }) {
  const canonical = slug ? `${ctx.base}/p/${slug}` : ctx.base;
  const t = hostedTranslator(ctx);
  const lang = ctx.locale === 'en' ? 'en' : 'ar';
  return `<!doctype html>
<html lang="${lang}" dir="${lang === 'en' ? 'ltr' : 'rtl'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow'}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="profile">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:site_name" content="${esc(ctx.locale === 'en' ? 'Ramz' : ctx.site.name)}">
<meta property="og:image" content="${esc(ctx.base)}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0f766e">
<link rel="icon" href="/assets/favicon.png?v=${ASSET_VERSION}" type="image/png">
<link rel="stylesheet" href="/assets/site.css?v=${ASSET_VERSION}">
${['/assets/public.css', ...styles.filter((href) => href !== '/assets/public.css')].map((href) => `<link rel="stylesheet" href="${href}?v=${ASSET_VERSION}">`).join('\n')}
${extraHead}
</head>
<body class="public-body">
<main class="public-main">
<div class="public-shell">
${demo && !String(body).includes('class="demo-note"') ? h`<p class="demo-note">${ctx.locale === 'en'
    ? 'Demo page — the data and orders are for display only.'
    : 'صفحة تجريبية — البيانات والطلبات للعرض فقط.'}</p>` : ''}
${body}
</div>
</main>
<footer class="public-footer">
  <a href="${lang === 'en' ? '/en/' : '/'}">${esc(t('hosted.footer.label'))}</a>
  ${slug ? raw(`<span class="sep">·</span> <a href="/abuse?slug=${esc(slug)}">${esc(t('hosted.footer.report'))}</a>`) : ''}
  ${/^demo/i.test(String(slug || '')) ? raw(`<span class="sep">·</span> <a href="${lang === 'en' ? '/en/credits' : '/credits'}">${esc(lang === 'en' ? 'Image credits' : 'مصادر الصور')}</a>`) : ''}
</footer>
<script src="/assets/app.js?v=${ASSET_VERSION}" defer></script>
</body>
</html>`;
}

function money(value, currency) {
  if (value === '' || value === null || value === undefined) return '';
  return h`${formatPrice(value)} ${currencySymbol(currency)}`;
}

function head({ avatar = '', avatarHtml = null, title, subtitle = '', tone = '' }) {
  return h`
  <div class="pub-cover" aria-hidden="true"></div>
  <div class="pub-head">
    ${avatarHtml || (avatar ? h`<div class="pub-avatar ${tone}" aria-hidden="true">${avatar}</div>` : raw('<div class="u-h-14"></div>'))}
    <h1 class="pub-title">${title}</h1>
    ${subtitle ? h`<p class="pub-sub">${subtitle}</p>` : ''}
  </div>`;
}

// أرقام الواجهة: هندية داخل الجُمل العربية، لاتينية في الإنجليزية.
function arNum(value, locale) {
  const text = String(value);
  return locale === 'en' ? text : text.replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);
}

function cleanPrice(value) {
  const text = String(formatPrice(value));
  return text.replace(/\.00$/, '');
}

function pricePill(price, currency, locale) {
  if (!price) return '';
  return h`<span class="price"><span class="num">${cleanPrice(price)}</span><span class="cur">${currency}</span></span>`;
}

// الغلاف: تدرّج الهوية + نقش النجمة الثمانية، وزرّا اللغة والمشاركة الزجاجيان.
function cover(ctx, { langHref, langLabel, langHreflang, share = false, mark = '', inner = '', demo = false, locale = 'ar' }) {
  const note = demo ? h`<p class="demo-note">${locale === 'en'
    ? 'Demo page — the data and orders are for display only.'
    : 'صفحة تجريبية — البيانات والطلبات للعرض فقط.'}</p>` : '';
  return h`
<div class="cover">
  ${mark ? h`<div class="cover-mark" aria-hidden="true">${mark}</div>` : ''}
  <div class="cover-actions">
    <a class="glass" href="${langHref}" hreflang="${langHreflang}" lang="${langHreflang}" rel="alternate"
       aria-label="${langLabel === 'EN' ? 'English' : 'العربية'}">${langLabel}</a>
    ${share ? raw('<button class="glass" type="button" data-share aria-label="share"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5V4"/><path d="m8 8 4-4 4 4"/><path d="M5 13.5v4A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-4"/></svg></button>') : ''}
  </div>
  <div class="wrap cover-inner">${inner}</div>
</div>${note}`;
}

// سلة الطلبات: كل شيء في الصفحة. البيانات تُمرَّر مرة واحدة كـJSON، والحالة
// في sessionStorage داخل متصفح الزبون، فلا طلب شبكة ولا صف في القاعدة.
function cartBlock(ctx, code, data, sections, locale, currency, t) {
  const en = locale === 'en';
  const items = [];
  sections.forEach((section, index) => {
    (section.items || []).forEach((item, i) => {
      items.push({ id: `s${index}i${i}`, name: item.name, price: item.price || '' });
    });
  });
  if (!items.length) return '';
  const payload = {
    slug: code.slug,
    // صفحة تجريبية: السلة والمعاينة تعملان ليجرب الزائر، والإرسال النهائي ممنوع
    // كي لا يصل طلب وهمي إلى رقم واتساب حقيقي.
    demo: data.demo === true,
    merchant: data.title || code.name || '',
    title: data.title || '',
    currency: en ? (data.currency || 'SAR') : currency,
    whatsapp: data.phone ? String(data.phone).replace(/[^0-9]/g, '') : '',
    url: `${ctx.base}/p/${code.slug}`,
    locale,
    items,
    labels: {
      total: en ? 'Total' : 'الإجمالي',
      name: en ? 'Name' : 'الاسم',
      phone: en ? 'Phone' : 'الرقم',
      item: en ? 'Item' : 'الصنف',
      sum: en ? 'Amount' : 'المبلغ',
      qty: en ? 'Qty' : 'الكمية',
      thanks: en ? 'Thank you for your order' : 'شكراً لطلبك',
      emptyTitle: en ? 'Your order is empty' : 'سلتك فارغة',
      emptyText: en ? 'Add items from the menu to start your order.' : 'أضف أصنافاً من القائمة لتبدأ طلبك.',
      browse: en ? 'Browse the items' : 'تصفّح الأصناف',
      clear: en ? 'Empty the order' : 'إفراغ السلة',
      contact: en ? 'Contact' : 'للتواصل',
    },
  };
  return h`
  <div id="cart-root" class="cart" data-cart>
    <div class="cart-scrim" data-cart-scrim hidden></div>
    <div class="cart-panel" data-cart-panel hidden role="dialog" aria-modal="true" aria-labelledby="cart-title">
      <div class="cart-head">
        <h2 id="cart-title">${en ? 'Your order' : 'سلتك'}</h2>
        <button class="cart-x" type="button" data-cart-close aria-label="${en ? 'Close' : 'إغلاق'}">×</button>
      </div>
      <div class="cart-lines" data-cart-lines></div>
      <div class="cart-empty" data-cart-empty>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h2l2.2 10.2a2 2 0 0 0 2 1.6h6.6a2 2 0 0 0 2-1.6L20 8H7"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>
        <strong>${en ? 'Your order is empty' : 'سلتك فارغة'}</strong>
        <span>${en ? 'Add items from the menu to start your order.' : 'أضف أصنافاً من القائمة لتبدأ طلبك.'}</span>
        <button class="btn btn-ghost" type="button" data-cart-browse>${en ? 'Browse the items' : 'تصفّح الأصناف'}</button>
      </div>
      <div class="cart-total"><span>${en ? 'Total' : 'الإجمالي'}</span><b data-cart-total></b></div>
      ${data.askCustomer === false ? '' : h`
      <div class="cart-cust">
        <label class="field"><span class="field-label">${en ? 'Your name (optional)' : 'اسمك (اختياري)'}</span><input class="input" data-cart-name maxlength="60" autocomplete="name"></label>
        <label class="field"><span class="field-label">${en ? 'Your number (optional)' : 'رقمك (اختياري)'}</span><input class="input" data-cart-phone maxlength="25" inputmode="tel" dir="ltr" autocomplete="tel"></label>
      </div>`}
      <p class="cart-priv">${en ? 'These two fields never reach our server: they appear only in the image and the PDF you send.' : 'هذان الحقلان لا يصلان إلى خادمنا: يظهران في الصورة وملف PDF فقط.'}</p>
      <div class="cart-actions">
        <button class="btn btn-dark" type="button" data-cart-send>${en ? 'Send the order on WhatsApp' : 'أرسل الطلب عبر واتساب'}</button>
        <button class="btn btn-ghost" type="button" data-cart-share>${en ? 'Share' : 'مشاركة'}</button>
        <button class="btn btn-ghost" type="button" data-cart-image>${en ? 'Download image' : 'تنزيل صورة'}</button>
        <button class="btn btn-ghost" type="button" data-cart-pdf>${en ? 'Download PDF' : 'تنزيل PDF'}</button>
        <button class="btn btn-ghost" type="button" data-cart-print>${en ? 'Print' : 'طباعة'}</button>
        <button class="btn btn-ghost" type="button" data-cart-clear>${en ? 'Empty the order' : 'إفراغ السلة'}</button>
      </div>
      <canvas data-cart-canvas hidden></canvas>
      <div class="cart-printable" data-cart-printable></div>
    </div>
    <script type="application/json" id="cart-data">${raw(JSON.stringify(payload).replace(/</g, '\\u003c'))}</script>
  </div>
  <script src="/assets/cart-core.js?v=${ASSET_VERSION}" defer></script>
  <script src="/assets/cart.js?v=${ASSET_VERSION}" defer></script>`;
}

// نص من محرّر الإدارة إن كتبه المشغّل، وإلا الافتراضي. كل مفتاح في
// content-keys.js له موضع واحد هنا، فلا يبقى مفتاح محرَّر بلا أثر.
const text = (ctx, key, fallback) => ((ctx.texts && ctx.texts[key]) || fallback);

export function renderMenu(ctx, code, data) {
  const t = hostedTranslator(ctx);
  const locale = ctx.locale === 'en' ? 'en' : 'ar';
  const currency = currencySymbol(data.currency);
  const sections = (data.sections || []).filter((section) => (section.items || []).length);
  const totalItems = sections.reduce((sum, section) => sum + section.items.length, 0);
  const lang = locale;
  const langHref = `${lang === 'en' ? '/p/' : '/en/p/'}${code.slug}?lang=${lang === 'en' ? 'ar' : 'en'}`;
  const title = data.title || code.name || text(ctx, 'hosted.menu.title', t('pub.menu'));

  const firstSection = sections[0];
  const featured = firstSection ? (firstSection.items.find((item) => item.image) || null) : null;

  // نسخة 320px تُولَّد من نفس الأصل وتُخدَم للبطاقة الصغيرة: الهاتف كان ينزّل
  // 480 لكل مصغّرة. وwidth/height يمنعان قفزة التخطيط حين تصل الصورة.
  // المصغّرات تُولَّد offline، ولا مولّد لها في العامل (تصغير الصور خدمة مدفوعة).
  // فـ`srcset` لا يُعلَن إلا لصورة نعرف أن مصغّرتها موجودة: صور العرض وحدها.
  // إعلانه لكل `/media/*.webp` جعل كل صفحة مستخدم فيها صورة تشير إلى 404 —
  // والمتصفح لا يرجع إلى `src` حين يفشل مرشّح، فيرى الزائر صورة مكسورة.
  const hasThumb = (url) => /^\/media\/menu\/demo-/.test(url || '');
  // مرشّح 360 للهاتف: البطاقة 45vw على 390px تساوي 175px، وعلى شاشة 2x تحتاج
  // 350px. بلا 360 كان الهاتف ينزل 480 (٢٢ ك.ب) بدل 360 (١٢ ك.ب) — ضعف الوزن.
  const srcsetOf = (url) => (/^\/media\/.*\.webp$/.test(url || '') && hasThumb(url)
    ? `${url.replace(/\.webp$/, '-320.webp')} 320w, ${url.replace(/\.webp$/, '-360.webp')} 360w, ${url} 480w`
    : '');
  // raw() ضروري: داخل h`` يُهرَّب النص، فتصل السمة إلى المتصفح `data-credit=&quot;135&quot;`
  // أي قيمة حرفية فيها علامات تنصيص — والمدقق لا يجد `data-credit="135"`.
  const creditAttr = (item) => (item && item.credit ? raw(` data-credit="${item.credit}"`) : '');
  const imgAttrs = (url, sizes, large = false, box = [480, 480], credit = 0) => {
    // المميزة تُعرض 480px على الكمبيوتر، فشاشة 2x تحتاج 960. النسخة تُنزَّل من
    // أصل ويكيميديا لا بالتكبير: 480 مكبَّرة تعيد الضبابية التي أزلناها.
    const large960 = large && /^\/media\/.*\.webp$/.test(url || '') && hasThumb(url) ? `, ${url.replace(/\.webp$/, '-960.webp')} 960w` : '';
    const set = srcsetOf(url) ? `${srcsetOf(url)}${large960}` : '';
    // width/height يطابقان النسبة المعروضة فعلاً: البطاقة 1:1، الصف 1:1، المميزة 16:9.
    // 480×360 على مربّع يحجز مساحة أطول بـ33% فيقفز التخطيط 90px لكل صورة.
    // data-credit داخل raw() نفسه: خارجه يُهرَّب النص وتصل السمة &quot;135&quot;
    // أي قيمة حرفية بعلامات تنصيص، فلا يجدها مدقق.
    return raw(`width="${box[0]}" height="${box[1]}"${set ? ` srcset="${set}" sizes="${sizes}"` : ''}${credit ? ` data-credit="${credit}"` : ''}`);
  };
  const cart = data.cart !== false;
  const thumbs = (items) => h`
    <div class="grid">
      ${items.map((item) => h`
        <div class="item">
          <div class="thumb${item.image ? '' : ' no-img'}">
            ${item.image
              ? h`<img src="${item.image}" alt="${item.name}" ${imgAttrs(item.image, '(max-width: 520px) 45vw, 210px', false, [480, 480], item.credit)} loading="lazy" decoding="async">`
              : h`<span class="thumb-letter" aria-hidden="true">${String(item.name || '?').trim().slice(0, 1)}</span>`}
            ${pricePill(item.price, currency, locale)}
          </div>
          <h3>${item.name}</h3>
          ${item.desc ? h`<p class="desc">${item.desc}</p>` : ''}
          ${cart ? h`<button class="add" type="button" data-cart-add="${item.id}" aria-label="${locale === 'en' ? 'Add to order' : 'أضف إلى الطلب'}"><span aria-hidden="true">+</span></button>` : ''}
        </div>`)}
    </div>`;

  // فوق ١٥ صنفاً في القسم يتحوّل القسم تلقائياً إلى صف القائمة: أرخص على الشبكة
  // وأسرع في القراءة، والقرار آلي لا إعداد يدوي.
  const rows = (items) => h`
    <div class="rows">
      ${items.map((item) => h`
        <div class="row">
          <span class="thumb${item.image ? '' : ' no-img'}">
            ${item.image
              ? h`<img src="${item.image}" alt="${item.name}" ${imgAttrs(item.image, '56px', false, [56, 56], item.credit)} loading="lazy" decoding="async">`
              : h`<span class="thumb-letter" aria-hidden="true">${String(item.name || '?').trim().slice(0, 1)}</span>`}
          </span>
          <span class="txt">
            <span class="name">${item.name}</span>
            ${item.desc ? h`<span class="desc">${item.desc}</span>` : ''}
          </span>
          <span class="end">
            ${item.price ? h`<span class="price"><span class="num">${cleanPrice(item.price)}</span><span class="cur">${currency}</span></span>` : ''}
            ${cart ? h`<button class="add add-row" type="button" data-cart-add="${item.id}" aria-label="${locale === 'en' ? 'Add to order' : 'أضف إلى الطلب'}"><span aria-hidden="true">+</span></button>` : ''}
          </span>
        </div>`)}
    </div>`;

  // سطر الصفحة التجريبية: تحت الغلاف وفوق القائمة، جزء من الصفحة لا شريط عائم
  // يأكل مساحة الهاتف ويغطي الغلاف.
  // طلب مغلق: الزائر كان يرى القائمة ولا يفهم لماذا لا يستطيع الطلب. سطر واحد
  // يقول السبب ويقول البديل.
  const cartOffNote = cart ? '' : h`<p class="cart-off-note">${locale === 'en'
    ? 'Ordering is off on this page. Call the restaurant to order.'
    : 'الطلب غير مفعّل على هذه الصفحة. اتصل بالمطعم للطلب.'}</p>`;
  const blocks = sections.map((section, index) => {
    const items = section.items;
    const isFirst = index === 0;
    const withIds = items.map((item, i) => ({ ...item, id: `s${index}i${i}` }));
    const feature = isFirst ? (withIds.find((item) => item.image) || null) : null;
    const rest = feature ? withIds.filter((item) => item !== feature) : withIds;
    return h`
    <section class="sect" id="s${index + 1}">
      <div class="sect-head">
        <h2>${section.name}</h2>
        <span class="idx num">${arNum(String(index + 1).padStart(2, '0'), locale)}</span>
        <span class="count num">${countText(items.length, 'items', locale)}</span>
      </div>
      ${feature ? h`
      <div class="feat">
        <span class="media">
          <img src="${feature.image}" alt="${feature.name}" ${imgAttrs(feature.image, '(max-width: 760px) 92vw, 480px', true, [480, 270], feature.credit)} fetchpriority="high" decoding="async">
          <span class="badge">${locale === 'en' ? 'Featured' : 'مميز'}</span>
          ${feature.price ? pricePill(feature.price, currency, locale) : ''}
          ${cart ? h`<button class="add" type="button" data-cart-add="${feature.id}" aria-label="${locale === 'en' ? 'Add to order' : 'أضف إلى الطلب'}"><span aria-hidden="true">+</span></button>` : ''}
        </span>
        <div class="ftxt">
          <h3>${feature.name}</h3>
          ${feature.desc ? h`<p class="sub">${feature.desc}</p>` : ''}
        </div>
      </div>` : ''}
      ${rest.length ? (rest.length > 15 ? rows(rest) : thumbs(rest)) : ''}
    </section>`;
  });

  const chips = sections.length > 1 ? h`
    <nav class="chips" aria-label="${t('pub.sections')}" data-chips>
      <a class="chip" href="#top" aria-selected="true" data-chip>${locale === 'en' ? 'All' : 'الكل'}</a>
      ${sections.map((section, index) => h`<a class="chip" href="#s${index + 1}" data-chip>${section.name}</a>`)}
    </nav>` : '';

  const body = h`
${cover(ctx, {
    langHref, langLabel: lang === 'en' ? 'ع' : 'EN', langHreflang: lang === 'en' ? 'ar' : 'en', share: true,
    demo: data.demo === true, locale,
    inner: h`<div class="brand-lock">
      <div class="logo" aria-hidden="true">${raw(RAMZ_MARK)}</div>
      <div class="bl">
        <p class="eyebrow"><span class="rule"></span>${locale === 'en' ? 'Catalogue' : 'الكتالوج'} · ${countText(totalItems, 'items', locale)}</p>
        <h1>${title}</h1>
        ${data.subtitle ? h`<p class="tagline">${data.subtitle}</p>` : ''}
      </div>
    </div>`,
  })}
<div class="wrap shell">
  <aside class="side">
    ${data.phone ? h`<div class="cta-bar">${cart
      ? h`<button class="btn btn-dark order-cta" type="button" data-cart-open hidden>${locale === 'en' ? 'Order on WhatsApp' : 'اطلب عبر واتساب'}<span class="order-count" data-cart-count hidden></span></button>`
      : h`<a class="btn btn-dark" href="https://wa.me/${String(data.phone).replace(/[^0-9]/g, '')}" rel="noopener nofollow" target="_blank">${locale === 'en' ? 'Order on WhatsApp' : 'اطلب عبر واتساب'}</a>`}</div>` : ''}
    <div class="side-qr">
      <span class="qr-img">${raw(qrSvg(`${ctx.base}/p/${code.slug}`, { modulePx: 3, frame: false }).replace(/^<\?xml[^>]*\?>\s*/, ''))}</span>
      <div class="t"><b>${locale === 'en' ? 'Scan the code' : 'امسح الرمز'}</b>${locale === 'en' ? 'Open this catalogue on a phone, or share it at the table.' : 'افتح الكتالوج على جوالك أو شاركه على الطاولة.'}</div>
    </div>
  </aside>
  <div class="main">
    ${blocks.length ? h`<p class="first-hint" data-first-hint>${locale === 'en' ? 'Add items from the menu to start your order' : 'أضف أصنافاً من القائمة لتبدأ طلبك'}</p>` : ''}
    ${blocks.length ? chips : ''}
    ${cartOffNote}
    ${blocks.length ? blocks : h`<div class="menu-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>
      <h2>${locale === 'en' ? 'The menu is being prepared' : 'القائمة قيد التجهيز'}</h2>
      <p>${locale === 'en' ? 'The owner has not added items yet. Check back soon, or get in touch directly.' : 'لم يضف صاحب المطعم أصنافاً بعد. عد قريباً أو تواصل معه مباشرة.'}</p>
      ${data.phone ? h`<a class="btn btn-teal" href="https://wa.me/${String(data.phone).replace(/[^0-9]/g, '')}" rel="noopener nofollow" target="_blank">${locale === 'en' ? 'Contact on WhatsApp' : 'تواصل على واتساب'}</a>` : ''}
      <span class="menu-empty-foot">${locale === 'en' ? 'Page last updated: today' : 'آخر تحديث للصفحة: اليوم'}</span>
    </div>`}
  </div>
</div>

${cart ? cartBlock(ctx, code, data, sections, locale, currency, t) : ''}
${sections.length > 1 ? raw(`<script src="/assets/chips.js?v=${ASSET_VERSION}" defer></script>`) : ''}`;

  return shell(ctx, {
    title,
    description: data.subtitle || (data.title ? t('pub.menuTitle', { name: data.title }) : text(ctx, 'hosted.menu.title', t('pub.menu'))),
    body,
    slug: code.slug,
    styles: ['/assets/public.css'],
    demo: data && data.demo === true,
  });
}


// صفحة القائمة بتصميم وكيل التصميم (proto: index/styles/app/data). البنية
// والأنماط منقولة كما قيست هناك، والبيانات تُمرَّر كـJSON إلى نفس app.js،
// والسلة تبقى سلة المنصة عبر menu-bridge.js.
export function renderMenuV2(ctx, code, data) {
  const t = hostedTranslator(ctx);
  const locale = ctx.locale === 'en' ? 'en' : 'ar';
  const en = locale === 'en';
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const currency = currencySymbol(data.currency || 'SAR');
  const cart = data.cart !== false;
  const title = data.title || code.name || (en ? 'Menu' : 'القائمة');
  const langHref = `${en ? '/p/' : '/en/p/'}${code.slug}?lang=${en ? 'ar' : 'en'}`;

  const items = [];
  const menuSections = sections.map((section, si) => {
    const list = (section.items || []).map((item, ii) => {
      const id = `s${si}i${ii}`;
      items.push({ id, name: item.name, price: item.price || '' });
      return {
        id,
        n: item.name || '',
        d: item.desc || '',
        p: item.price || '',
        i: item.image || '',
        f: si === 0 && ii === 0,
        cr: item.credit || 0,
      };
    });
    return { id: `s${si + 1}`, name: section.name || '', items: list };
  });

  const firstImage = (menuSections[0] && menuSections[0].items.find((it) => it.i)) || null;
  const cover = data.photo || (firstImage ? firstImage.i : '');
  const payloadData = {
    name: title,
    slug: code.slug,
    cover: cover || null,
    items: menuSections,
  };
  const json = JSON.stringify(payloadData).replace(/</g, '\\u003c');

  const countAll = items.length;
  const secWord = en
    ? (menuSections.length === 1 ? '1 section' : `${menuSections.length} sections`)
    : (menuSections.length === 1 ? 'قسم واحد' : menuSections.length === 2 ? 'قسمان'
      : menuSections.length >= 3 && menuSections.length <= 10 ? `${menuSections.length} أقسام` : `${menuSections.length} قسماً`);
  const itemWord = en
    ? (countAll === 1 ? '1 item' : `${countAll} items`)
    : (countAll === 1 ? 'صنف واحد' : countAll === 2 ? 'صنفان'
      : countAll >= 3 && countAll <= 10 ? `${countAll} أصناف` : `${countAll} صنفاً`);

  const body = raw(`
<header class="topbar">
  <div class="in">
    <div class="brand">
      <span class="mark" aria-hidden="true">${RAMZ_MARK}</span>
      <span><span class="nm">${esc(title)}</span><span class="mt"></span></span>
    </div>
    <label class="sbox">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input type="search" id="q" placeholder="${en ? 'Search the menu…' : 'ابحث في القائمة…'}" autocomplete="off" aria-label="${en ? 'Search' : 'بحث'}">
    </label>
    <button class="ibtn msearch" id="msearch" aria-label="${en ? 'Search' : 'بحث'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button>
    <a class="ibtn lang" id="lang" href="${esc(langHref)}" hreflang="${en ? 'ar' : 'en'}" aria-label="${en ? 'العربية' : 'English'}">${en ? 'ع' : 'EN'}</a>
    <button class="ibtn" id="share" aria-label="${en ? 'Share' : 'مشاركة'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15.5V4"/><path d="m8 8 4-4 4 4"/><path d="M5 13.5v4A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-4"/></svg></button>
  </div>
</header>

<main>
  <section class="hero wrap">
    <div class="ph">
      ${cover ? `<img id="heroimg" alt="${esc(title)}" src="${esc(cover)}" fetchpriority="high">` : '<img id="heroimg" alt="">'}
      <div class="ov">
        <div>
          <h1 id="h1">${esc(title)}</h1>
          <p class="sub" id="herosub">${esc(`${itemWord} · ${secWord}`)}</p>
        </div>
        <p class="demo-note"${data.demo === true ? '' : ' hidden'}>${en ? 'Demo page — data and orders are for display only.' : 'صفحة تجريبية — البيانات والطلبات للعرض فقط.'}</p>
      </div>
    </div>
  </section>

  <nav class="tabs" aria-label="${en ? 'Menu sections' : 'أقسام القائمة'}"><div class="wrap2">
  <button class="arw l" id="tabL" aria-label="${en ? 'Previous' : 'السابق'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg></button>
  <div class="in" id="tabs"></div>
  <button class="arw r" id="tabR" aria-label="${en ? 'Next' : 'التالي'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10 6 6 6-6 6"/></svg></button>
  <span class="fade s"></span><span class="fade e"></span>
</div></nav>

  <section class="secs" id="secs"></section>
  <section class="res" id="res" aria-live="polite"></section>
</main>

<footer class="foot"><div class="in">
  <a href="${ctx.base}">${esc((ctx.texts && ctx.texts['hosted.footer.note']) || (en ? 'Built on Ramz' : 'صُنع على رمز'))}</a><span class="sep">·</span>
  <a href="${ctx.base}/abuse?slug=${esc(code.slug)}">${esc((ctx.texts && ctx.texts['hosted.footer.report']) || (en ? 'Report this page' : 'أبلغ عن هذه الصفحة'))}</a><span class="sep">·</span>
  <a href="${ctx.base}/credits">${en ? 'Image sources' : 'مصادر الصور'}</a>
</div></footer>

${cart ? `<div class="cartbar" id="cartbar"><div class="in">
  <span class="n" id="cn">0</span>
  <span class="tt"><span>${en ? 'Your order' : 'طلبك'}</span><span class="sm" id="ct"></span></span>
  <button class="go" id="cgo">${en ? 'View order' : 'عرض الطلب'}</button>
</div></div>` : ''}

<div class="sheet" id="sheet" role="dialog" aria-modal="true">
  <div class="scrim" data-close></div>
  <div class="panel">
    <div class="hd">
      <button class="ibtn" data-close aria-label="${en ? 'Back' : 'رجوع'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg></button>
      <div class="tt"><h2 id="st"></h2><div class="mt" id="sm"></div></div>
    </div>
    <div class="bd" id="sb"></div>
  </div>
</div>

<div class="pv" id="pv" role="dialog" aria-modal="true">
  <div class="scrim" data-close></div>
  <div class="panel">
    <div class="ph">
      <img id="pimg" alt="">
      <span class="cntr" id="pcntr"></span>
      <button class="x" data-close aria-label="${en ? 'Close' : 'إغلاق'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <button class="nav prev" id="pprev" aria-label="${en ? 'Previous' : 'السابق'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg></button>
      <button class="nav next" id="pnext" aria-label="${en ? 'Next' : 'التالي'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10 6 6 6-6 6"/></svg></button>
    </div>
    <div class="body">
      <h3 id="pname"></h3>
      <div class="meta" id="pmeta"></div>
      <p class="desc" id="pdesc"></p>
    </div>
    <div class="foot">
      <div class="qty">
        <button id="qminus" aria-label="${en ? 'Less' : 'أقل'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg></button>
        <span class="v" id="qval">1</span>
        <button id="qplus" aria-label="${en ? 'More' : 'أكثر'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
      </div>
      <button class="cta" id="padd"><span>${en ? 'Add to order' : 'أضف إلى الطلب'}</span><span class="p" id="paddp"></span></button>
    </div>
  </div>
</div>

<script type="application/json" id="menu-data">${json}</script>
<script src="/assets/menu-boot.js?v=${ASSET_VERSION}"></script>
${cart ? items.map((item) => `<button type="button" data-cart-add="${esc(item.id)}" hidden></button>`).join('') : ''}
${cart ? '<button type="button" data-cart-open hidden></button>' : ''}
${cart ? cartBlock(ctx, code, data, sections, locale, currency, t) : ''}
<script src="/assets/menu.js?v=${ASSET_VERSION}" defer></script>
<script src="/assets/menu-bridge.js?v=${ASSET_VERSION}" defer></script>`);

  return shell(ctx, {
    title,
    description: data.subtitle || (data.title ? t('pub.menuTitle', { name: data.title }) : text(ctx, 'hosted.menu.title', t('pub.menu'))),
    body,
    slug: code.slug,
    styles: ['/assets/public.css', '/assets/menu.css'],
    demo: data && data.demo === true,
  });
}

export function renderCard(ctx, code, data) {
  const t = hostedTranslator(ctx);
  const locale = ctx.locale === 'en' ? 'en' : 'ar';
  const lang = locale;
  const langHref = `${lang === 'en' ? '/p/' : '/en/p/'}${code.slug}?lang=${lang === 'en' ? 'ar' : 'en'}`;
  const role = [data.title, data.company].filter(Boolean).join(' · ');
  const pageUrl = `${ctx.base}/p/${code.slug}`;

  const quick = [];
  if (data.phone) quick.push(h`<a class="wa" href="https://wa.me/${data.phone.replace(/[^0-9]/g, '')}" rel="noopener nofollow" target="_blank" aria-label="WhatsApp"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.8a7.8 7.8 0 0 1-11.3 7L4.2 20l1.2-4.4A7.8 7.8 0 1 1 20 11.8Z"/></svg></a>`);
  if (data.phone) quick.push(h`<a href="tel:${data.phone.replace(/\s/g, '')}" aria-label="${text(ctx, 'hosted.card.call', t('pub.call'))}"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.5h2.6l1.5 3.9-1.9 1.4a12.4 12.4 0 0 0 6 6l1.4-1.9 3.9 1.5v2.6A2.5 2.5 0 0 1 17.8 20 16.3 16.3 0 0 1 4 6.2 2.5 2.5 0 0 1 6.5 3.5Z"/></svg></a>`);
  if (data.email) quick.push(h`<a href="mailto:${data.email}" aria-label="${text(ctx, 'hosted.card.email', t('pub.email'))}"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="m4.8 7.6 7.2 5.3 7.2-5.3"/></svg></a>`);
  if (data.website) quick.push(h`<a href="${data.website}" rel="noopener nofollow" target="_blank" aria-label="${text(ctx, 'hosted.card.website', t('pub.website'))}"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.6 2.7 2.6 14.3 0 17 2.6-2.7 2.6-14.3 0-17Z"/></svg></a>`);

  const infoRow = (icon, label, value, ltr, href = '', external = false) => h`
    <div class="row">
      <span class="ic">${raw(icon)}</span>
      ${href
        ? h`<a class="txt" href="${href}"${external ? raw(' target="_blank" rel="noopener noreferrer"') : ''}><span class="lbl">${label}</span><span class="val${ltr ? '' : ' ar'}"${ltr ? raw(' dir="ltr"') : ''}>${ltr ? String(value).replace(/^https?:\/\//, '') : value}</span></a>`
        : h`<span class="txt"><span class="lbl">${label}</span><span class="val${ltr ? '' : ' ar'}"${ltr ? raw(' dir="ltr"') : ''}>${ltr ? String(value).replace(/^https?:\/\//, '') : value}</span></span>`}
      <button class="end" type="button" data-copy="${value}" aria-label="${locale === 'en' ? 'Copy' : 'نسخ'}"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.6"/><path d="M15 6.6A2.6 2.6 0 0 0 12.4 4H6.6A2.6 2.6 0 0 0 4 6.6v5.8A2.6 2.6 0 0 0 6.6 15"/></svg></button>
    </div>`;

  const phoneIcon = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.5h2.6l1.5 3.9-1.9 1.4a12.4 12.4 0 0 0 6 6l1.4-1.9 3.9 1.5v2.6A2.5 2.5 0 0 1 17.8 20 16.3 16.3 0 0 1 4 6.2 2.5 2.5 0 0 1 6.5 3.5Z"/></svg>';
  const mailIcon = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="m4.8 7.6 7.2 5.3 7.2-5.3"/></svg>';
  const globeIcon = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.6 2.7 2.6 14.3 0 17 2.6-2.7 2.6-14.3 0-17Z"/></svg>';

  const rows = [];
  if (data.phone) rows.push(infoRow(phoneIcon, text(ctx, 'hosted.card.phone', t('pub.phone')), data.phone, true, `tel:${String(data.phone).replace(/[^+\d]/g, '')}`));
  if (data.email) rows.push(infoRow(mailIcon, text(ctx, 'hosted.card.email', t('pub.email')), data.email, true, `mailto:${data.email}`));
  if (data.website) rows.push(infoRow(globeIcon, text(ctx, 'hosted.card.website', t('pub.website')), data.website, true, data.website, true));

  const body = h`
${cover(ctx, { langHref, langLabel: lang === 'en' ? 'ع' : 'EN', langHreflang: lang === 'en' ? 'ar' : 'en', share: true, demo: data.demo === true, locale })}
<div class="wrap vwrap">
  <div class="vcol vcol-side">
  <article class="vcard">
    <div class="vtop">
      <div class="avatar-wrap">
        <div class="avatar">
          ${data.photo
            ? h`<img src="${data.photo}" alt="${data.full_name}" width="124" height="124" loading="eager">`
            : h`<span class="initials">${initials(data.full_name || '')}</span>`}
        </div>
        ${data.verified
          ? h`<span class="verified" title="${locale === 'en' ? 'Verified' : 'موثّق'}" aria-label="${locale === 'en' ? 'Verified' : 'موثّق'}"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5.5 12.5 4.5 4.5L18.5 7"/></svg></span>`
          : ''}
      </div>
      <h1>${data.full_name}</h1>
      ${role ? h`<p class="role">${role}</p>` : ''}
      <a class="vbtn vbtn-dark" href="/v/${code.slug}.vcf">${text(ctx, 'hosted.vcard.save', t('pub.saveContact'))}</a>
      ${quick.length ? h`<div class="quick">${quick}</div>` : ''}
    </div>
  </article>

    <div class="qrblock">
      <span class="qr-img">${raw(qrSvg(pageUrl, { modulePx: 3, frame: false }).replace(/^<\?xml[^>]*\?>\s*/, ''))}</span>
      <div class="qtext">
        <h3>${locale === 'en' ? 'Scan the code' : 'امسح الرمز'}</h3>
        <p>${locale === 'en' ? 'Opens this card on a phone in front of you.' : 'يفتح البطاقة على جوال من أمامك.'}</p>
      </div>
    </div>
    <div class="linkblock">
      <span class="lbl">${locale === 'en' ? 'Card link' : 'رابط البطاقة'}</span>
      <div class="linkrow">
        <a class="val" dir="ltr" href="${pageUrl}" title="${pageUrl}">${PUBLIC_HOST}/p/${code.slug}</a>
        <button class="copybtn" type="button" data-copy="${pageUrl}" aria-label="${locale === 'en' ? 'Copy the link' : 'نسخ الرابط'}"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.6"/><path d="M15 6.6A2.6 2.6 0 0 0 12.4 4H6.6A2.6 2.6 0 0 0 4 6.6v5.8A2.6 2.6 0 0 0 6.6 15"/></svg></button>
      </div>
    </div>
  </div>

  <div class="vcol vcol-main">
    ${rows.length ? h`<div class="infocard"><div class="rows">${rows}</div></div>` : ''}
    ${(data.socials || []).length ? h`<div class="linkblock">
      <span class="lbl">${locale === 'en' ? 'Links' : 'روابط'}</span>
      <div class="rows">${(data.socials || []).map((item) => h`<a class="row" href="${item.url}" rel="noopener nofollow" target="_blank"><span class="txt"><span class="val">${item.label}</span></span><span class="end">↗</span></a>`)}</div>
    </div>` : ''}
  </div>
</div>
<div class="toast" role="status" data-toast>${locale === 'en' ? 'Copied' : 'نُسخ إلى الحافظة'}</div>
<script>
(function(){
  var toast = document.querySelector('[data-toast]');
  function flash(){ if(!toast) return; toast.classList.add('is-on'); setTimeout(function(){ toast.classList.remove('is-on'); }, 1600); }
  document.addEventListener('click', function(event){
    var copy = event.target.closest ? event.target.closest('[data-copy]') : null;
    if (copy) {
      var value = copy.getAttribute('data-copy') || '';
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(flash, flash);
      else flash();
      return;
    }
    var share = event.target.closest ? event.target.closest('[data-share]') : null;
    if (share && navigator.share) navigator.share({ url: location.href }).catch(function(){});
  });
})();
</script>
<script type="application/json" id="vcard-data">${raw(JSON.stringify({
  slug: code.slug,
  full_name: data.full_name || '',
  org: data.company || '',
  title: data.title || '',
  phone: data.phone || '',
  email: data.email || '',
  website: data.website || '',
  note: data.subtitle || '',
}).replace(/</g, '\\u003c'))}</script>
<script src="/assets/vcard-save.js?v=${ASSET_VERSION}" defer></script>`;

  return shell(ctx, {
    title: data.full_name || text(ctx, 'hosted.card.title', t('pub.card')),
    description: role || t('pub.cardDesc'),
    body,
    slug: code.slug,
    styles: ['/assets/public.css'],
    demo: data && data.demo === true,
  });
}

const ICON = {
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.4 3.8 5.5 3.8 9S14.5 18.6 12 21c-2.5-2.4-3.8-5.5-3.8-9S9.5 5.4 12 3Z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.8l5.9-.9Z"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 8.5a16 16 0 0 1 20 0"/><path d="M5 12a11 11 0 0 1 14 0"/><path d="M8.5 15.5a6 6 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 3h3l-6.6 7.6L21.7 21h-5.9l-4.6-6-5.3 6H2.9l7-8L2.3 3h6l4.2 5.6L17.5 3Zm-1 16h1.6L7.6 4.9H5.9L16.5 19Z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V7a2 2 0 0 1 2-2h2"/><path d="M10 21V9h6"/><path d="M10 13h5"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10.5 9.5 5 2.5-5 2.5Z" fill="currentColor" stroke="none"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4v9.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M15 4c.4 2.3 2 3.9 4.5 4.1"/></svg>',
  snapchat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4c2.3 0 3.8 1.6 3.8 4 0 1.2-.2 2.2-.2 2.9 0 .6.6.9 1.4.9.9 0 1.5.6 1.5 1.2 0 .9-1.2 1.2-2.2 1.5-.5.2-.7.5-.9 1-.3.9-1.3 1.4-2.4 1.4-.9 0-1.4-.3-2.5-.3s-1.6.3-2.5.3c-1.1 0-2.1-.5-2.4-1.4-.2-.5-.4-.8-.9-1-1-.3-2.2-.6-2.2-1.5 0-.6.6-1.2 1.5-1.2.8 0 1.4-.3 1.4-.9 0-.7-.2-1.7-.2-2.9 0-2.4 1.5-4 3.8-4Z"/></svg>',
};

function linkIcon(url, title) {
  const u = String(url || '').toLowerCase();
  const t = String(title || '');
  if (u.includes('wa.me') || u.includes('whatsapp')) return ICON.chat;
  if (u.includes('maps.google') || u.includes('goo.gl/maps') || u.includes('maps.app')) return ICON.pin;
  if (u.includes('google.com/search') || u.includes('g.page') || t.includes('تقييم') || /review/i.test(t)) return ICON.star;
  if (u.includes('.pdf')) return ICON.file;
  if (u.includes('instagram')) return ICON.instagram;
  if (u.includes('tiktok')) return ICON.tiktok;
  if (u.includes('x.com') || u.includes('twitter')) return ICON.x;
  if (u.includes('facebook') || u.includes('fb.me')) return ICON.facebook;
  if (u.includes('youtube') || u.includes('youtu.be')) return ICON.youtube;
  if (u.includes('snapchat')) return ICON.snapchat;
  return ICON.globe;
}

const SOCIAL_HOSTS = ['instagram', 'tiktok', 'x.com', 'twitter', 'facebook', 'fb.me', 'youtube', 'youtu.be', 'snapchat'];

export function renderLinks(ctx, code, data) {
  const t = hostedTranslator(ctx);
  const ar = ctx.locale !== 'en';
  const links = (data.links || []).filter((l) => l && l.url);
  const isWhats = (l) => /wa\.me|whatsapp/i.test(l.url);
  const socials = links.filter((l) => SOCIAL_HOSTS.some((host) => String(l.url).toLowerCase().includes(host)));
  const rest = links.filter((l) => !socials.includes(l));
  const whats = rest.find(isWhats);
  const menuLink = rest.find((l) => l !== whats && (/\/p\//.test(String(l.url)) || /^\//.test(String(l.url)) || /قائمة|menu/i.test(String(l.title || ''))));
  const secondary = rest.filter((l) => l !== whats && l !== menuLink);

  const socialRow = socials.length ? h`
      <ul class="social">${raw(socials.map((l) => `<li><a href="${esc(l.url)}" rel="noopener nofollow" target="_blank" aria-label="${esc(l.title || '')}">${linkIcon(l.url, l.title)}</a></li>`).join(''))}</ul>` : '';

  const primaryBtns = [
    menuLink ? h`<a class="pbtn pbtn-teal" href="${menuLink.url}"><span class="pic">${raw(ICON.menu)}</span><span class="ptxt"><b>${ar ? 'قائمة الطعام' : 'Menu'}</b><small>${ar ? 'الأصناف والأسعار' : 'Items and prices'}</small></span></a>` : '',
    whats ? h`<a class="pbtn pbtn-ink" href="${whats.url}" rel="noopener nofollow" target="_blank"><span class="pic">${raw(ICON.chat)}</span><span class="ptxt"><b>${ar ? 'اطلب على واتساب' : 'Order on WhatsApp'}</b><small>${ar ? 'الطلب يصل جاهزاً' : 'Your order arrives ready'}</small></span></a>` : '',
  ].filter(Boolean).join('');

  const secondaryList = secondary.length ? h`
      <p class="seclabel">${ar ? 'تواصل وموقع' : 'Contact and location'}</p>
      <ul class="slist">${raw(secondary.map((l) => `<li><a class="srow" href="${esc(l.url)}" rel="noopener nofollow" target="_blank"><span class="sic">${linkIcon(l.url, l.title)}</span><span class="sname">${esc(l.title || l.url)}</span><span class="sarrow" aria-hidden="true">↗</span></a></li>`).join(''))}</ul>` : '';

  const emptyBlock = h`
      <div class="emptycard">
        <span class="eic" aria-hidden="true">${raw(ICON.link)}</span>
        <h2>${ar ? 'لا روابط بعد' : 'No links yet'}</h2>
        <p>${ar ? 'لم يُضف صاحب الصفحة روابط. تواصل معه مباشرة.' : 'The page owner has not added links yet. Contact them directly.'}</p>
        ${whats ? h`<a class="ebtn" href="${whats.url}" rel="noopener nofollow" target="_blank">${ar ? 'تواصل على واتساب' : 'Contact on WhatsApp'}</a>` : ''}
      </div>`;

  const body = h`
<div class="pubpage">
  <div class="pubinner">
  <div class="pubpage-grid">
    <section class="idcard">
      <div class="pubhead">
        <span class="publogo">${esc(String(initials(data.title) || "").slice(0, 1))}</span>
        <p class="publabel">${ar ? 'روابط' : 'Links'}</p>
        <h1 class="pubh1">${data.title || text(ctx, 'hosted.links.title', t('pub.links'))}</h1>
        ${data.subtitle ? h`<p class="pubsub">${data.subtitle}</p>` : ''}
        ${raw(socialRow)}
      </div>
    </section>
    <section>
      ${primaryBtns ? h`<div class="primary">${raw(primaryBtns)}</div>` : ''}
      ${raw(links.length ? secondaryList : emptyBlock)}
    </section>
  </div>
  </div>
</div>`;

  return shell(ctx, {
    title: data.title || text(ctx, 'hosted.links.title', t('pub.links')),
    description: data.subtitle || t('pub.linksDesc'),
    body,
    styles: ['/assets/pages.css'],
    slug: code.slug,
    demo: data && data.demo === true,
  });
}

export function renderWifi(ctx, code, data) {
  const t = hostedTranslator(ctx);
  const ar = ctx.locale !== 'en';
  const encryptionLabel = { WPA: 'WPA / WPA2', WEP: 'WEP', nopass: text(ctx, 'hosted.wifi.open', t('pub.noPass')) }[data.encryption] || 'WPA';
  const design = designFor(code);
  const qrInline = qrSvg(typePayload('wifi', { shortUrl: '', data }), {
    modulePx: 6,
    border: design ? design.quietZone : 4,
    design,
    frame: false,
  }).replace(/^<\?xml[^>]*\?>\s*/, '');

  const copyLabel = text(ctx, 'hosted.wifi.copy', ar ? 'نسخ' : 'Copy');
  const copyBtn = (value) => h`<button class="copybtn" type="button" data-copy="${value}" aria-label="${copyLabel}">${raw(ICON.copy)}</button>`;

  const body = h`
<div class="pubpage">
  <div class="pubinner">
  <div class="pubhead">
    <span class="publogo">${raw(ICON.wifi)}</span>
    <p class="publabel">${ar ? 'شبكة واي فاي' : 'Wi-Fi network'}</p>
    <h1 class="pubh1">${data.ssid}</h1>
    <p class="pubsub">${data.subtitle || text(ctx, 'hosted.wifi.guest', t('pub.guestNetwork'))}</p>
  </div>
  <div class="wgrid">
    <section class="qrcard">
      <div class="qrimg" role="img" aria-label="${t('pub.wifiQrAlt')}">${raw(qrInline)}</div>
      <p>${ar ? 'وجّه كاميرا الهاتف إلى الرمز فيدخل جهازك الشبكة مباشرة، بلا كتابة.' : 'Point your phone camera at the code to join the network directly.'}</p>
    </section>
    <section>
      <div class="wpanel">
        ${data.password ? h`<div class="pwblock">
          <div class="pwtext"><span class="pwlabel">${t('pub.password')}</span><span class="pwval">${data.password}</span></div>
          ${copyBtn(data.password)}
        </div>` : h`<p class="wopen">${ar ? 'شبكة مفتوحة — لا تحتاج كلمة مرور.' : 'Open network, no password needed.'}</p>`}
        <div class="wnet">
          <div class="wrow">
            <div class="wtext"><dt>${text(ctx, 'hosted.wifi.ssid', t('pub.networkName'))}</dt><dd>${data.ssid}</dd></div>
            ${copyBtn(data.ssid)}
          </div>
          <div class="wrow">
            <div class="wtext"><dt>${text(ctx, 'hosted.wifi.encryption', t('pub.encryption'))}</dt><dd>${encryptionLabel}</dd></div>
          </div>
        </div>
      </div>
      <div class="steps">
        <ol>
          <li><span class="sn">1</span><span>${ar ? 'افتح الإعدادات ← واي فاي على جهازك.' : 'Open Settings, then Wi-Fi.'}</span></li>
          <li><span class="sn">2</span><span>${ar ? `اختر الشبكة ${data.ssid}.` : `Choose the network ${data.ssid}.`}</span></li>
          ${data.password ? h`<li><span class="sn">3</span><span>${ar ? 'الصق كلمة المرور من زر النسخ أعلاه.' : 'Paste the password using the copy button above.'}</span></li>` : ''}
        </ol>
      </div>
    </section>
  </div>
  </div>
</div>`;

  return shell(ctx, {
    title: t('pub.wifiTitle', { ssid: data.ssid }),
    description: t('pub.wifiDesc'),
    body,
    noindex: true,
    styles: ['/assets/pages.css'],
    slug: code.slug,
    demo: data && data.demo === true,
  });
}

export function renderVcard(ctx, code, data) {
  const t = hostedTranslator(ctx);
  const meta = [data.title, data.org].filter(Boolean).join(' · ');
  const rows = [];
  for (const [label, value, dir] of [
    [text(ctx, 'hosted.card.phone', t('pub.phone')), data.phone, 'ltr'],
    [text(ctx, 'hosted.card.email', t('pub.email')), data.email, 'ltr'],
    [text(ctx, 'hosted.card.website', t('pub.website')), data.website, 'ltr'],
    [text(ctx, 'hosted.vcard.address', t('pub.address')), data.address, 'rtl'],
    [text(ctx, 'hosted.vcard.note', t('pub.note')), data.note, 'rtl'],
  ]) {
    if (value) rows.push(h`<div class="pub-row"><dt>${label}</dt><dd dir="${dir}">${value}</dd></div>`);
  }

  const body = h`
<article class="public-card pub-vcard">
  ${head({ avatar: initials(data.full_name), title: data.full_name, subtitle: meta })}
  <div class="pub-body">
    <div class="pub-actions">
      <a class="btn btn-primary btn-block" href="/v/${code.slug}.vcf">${text(ctx, 'hosted.vcard.save', t('pub.saveContact'))}</a>
      ${data.phone ? h`<a class="pub-link" href="tel:${data.phone.replace(/\s/g, '')}">${text(ctx, 'hosted.card.call', t('pub.call'))}</a>` : ''}
    </div>
    ${rows.length ? h`<dl class="pub-details">${rows}</dl>` : ''}
    <p class="pub-note">${text(ctx, 'hosted.vcard.footnote', t('pub.offlineNote'))}</p>
  </div>
</article>
<script type="application/json" id="vcard-data">${raw(JSON.stringify({
    slug: code.slug,
    full_name: data.full_name || '',
    org: data.company || '',
    title: data.title || '',
    phone: data.phone || '',
    email: data.email || '',
    website: data.website || '',
    note: data.subtitle || '',
  }).replace(/</g, '\\u003c'))}</script>
<script src="/assets/vcard-save.js?v=${ASSET_VERSION}" defer></script>`;

  return shell(ctx, {
    title: data.full_name || t('pub.contact'),
    description: meta || t('pub.vcardDesc'),
    body,
    slug: code.slug,
    demo: data && data.demo === true,
  });
}

// صفحة الرمز المتوقف. الزائر وصل من ملصق مطبوع، فاسم النشاط هو أهم ما فيها:
// بلا اسم يبقى الشخص أمام شاشة لا يعرف صاحبها. يُمرَّر صف الرمز إن توفّر،
// وتُعرض الصفحة بلا اسم إن لم يُمرَّر.
export function renderUnavailable(ctx, slug, reason, code = null) {
  const t = hostedTranslator(ctx);
  const name = String((code && (code.name || '')) || '').trim();
  const known = ['disabled', 'suspended', 'missing', 'page_missing', 'rate_limited', 'plan_limit', 'enforced'];
  const key = known.includes(reason) ? reason : 'missing';
  // نصوص الحالة من محرّر الإدارة إن كتبها، وإلا الافتراضي: صفحة 404/410 يراها
  // الزائر، فلا يجوز أن تكون نصاً لا يستطيع المشغّل تغييره.
  const contentTitle = ctx.texts ? ctx.texts[`hosted.state.${key}.title`] : '';
  const contentBody = ctx.texts ? ctx.texts[`hosted.state.${key}.body`] : '';
  const fallbackTitle = contentTitle || t(`pub.unavail.${key}.title`);
  const detail = contentBody || t(`pub.unavail.${key}.body`);
  const title = name ? `${name} — ${fallbackTitle}` : fallbackTitle;
  const body = h`
<article class="public-card pub-unavailable">
  ${head({ avatar: name ? initials(name) : '؟', title, subtitle: detail, tone: 'pub-avatar-muted' })}
  <div class="pub-body">
    ${name ? h`<p class="pub-note">${name}</p>` : ''}
    <p class="pub-note">${ctx.locale === 'en' ? 'Ramz' : ctx.site.name}</p>
  </div>
</article>`;
  return shell(ctx, { title, description: name ? `${name}: ${detail}` : detail, body, noindex: true, slug });
}

export const RENDERERS = {
  menu: renderMenuV2,
  card: renderCard,
  links: renderLinks,
  wifi: renderWifi,
  vcard: renderVcard,
};
