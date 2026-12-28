import { ASSET_VERSION } from '../lib/build.js';
// صفحات الحساب: لوحة التحكم، إنشاء الرموز وتحريرها، صفحة الرمز، الحساب، والخطة.

import { h, raw, page, csrfInput, planBadge, arNum, arDate, arDateTime, deviceLabel, esc } from '../lib/html.js';
import { PLANS, plan, planLimit, priceLabel, formatPrice, SESSION_DAYS } from '../lib/config.js';
import { currentOrder } from '../lib/plans.js';
import { PAYMENTS_ENABLED } from '../lib/payments.js';
import { makeT, planText, countText } from '../lib/i18n.js';
import { PASSWORD_MIN_LENGTH } from '../lib/auth.js';
import {
  TYPES, TYPE_ORDER, getType, parseContent, summary, initials, CURRENCIES, MEDIA_PREFIX, payload as typePayload,
} from '../lib/types.js';
import { qrSvg } from '../lib/qr.js';
import { COUNTRIES, DEFAULT_ISO, countryOf, nationalDigits, intlDigits, formatIntl, isValidNumber } from '../lib/phone.js';
import { designFor, DEFAULT_DESIGN_SIZE } from '../lib/design.js';
import { graceLabel, daysUntilPurge, purgeAtIso } from '../lib/policy.js';

// الرمز داخل الصفحة كـ SVG مضمّن: لا طلب صورة لكل مشاهدة، ولا تنقيط على العامل
// قد يقع في 1102. نفس التصميم المحفوظ ونفس نص الإطار، فاللوحة لا تعد بشيء آخر.
function inlineQr(ctx, code, px, label) {
  const design = designFor(code);
  const value = typePayload(code.type, { shortUrl: shortUrl(ctx, code), data: parseContent(code.content) });
  let svg = qrSvg(value, { modulePx: 10, border: design ? design.quietZone : 4, design });
  svg = svg.replace(/^<\?xml[^>]*\?>\s*/, '');
  const box = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const ratio = box ? Number(box[2]) / Number(box[1]) : 1;
  const height = Math.round(px * ratio);
  svg = svg.replace(/<svg ([^>]*?)width="[^"]*" height="[^"]*"/, `<svg $1class="qr-svg" width="${px}" height="${height}" role="img" aria-label="${esc(label)}"`);
  return raw(svg);
}

// حجم التنزيل: المقاس المحفوظ في التصميم، والزائر يغيّره من المقابض الثلاثة.
// زر PNG: يحمل التصميم في سماته، فيرسمه المتصفح بالمقاس المختار بلا سؤال آخر.
function pngButton(code, t) {
  const d = designFor(code);
  const fg = d ? d.foreground : '#111827';
  const bg = d ? d.background : '#ffffff';
  const saved = d ? d.exportSize : DEFAULT_DESIGN_SIZE;
  return raw(`<a class="btn btn-primary btn-sm" data-qr-png data-qr-id="${code.id}" data-qr-slug="${code.slug}" data-qr-size="${saved}" data-qr-fg="${fg}" data-qr-bg="${bg}" data-qr-frame-ar="${esc(d ? d.frameTextAr : '')}" data-qr-frame-en="${esc(d ? d.frameTextEn : '')}" href="/app/codes/${code.id}/qr.png?download=1" download="qr-${code.slug}.png">${t('code.downloadPng')}</a>`);
}

function sizePicker(ctx, code, design) {
  const saved = design ? design.exportSize : DEFAULT_DESIGN_SIZE;
  return `<select class="input input-sm" id="qr-size" name="qr-size" aria-label="PNG size">
      ${DESIGN_SIZES.map((size) => `<option value="${size}"${size === saved ? ' selected' : ''}>${size} px</option>`).join('')}
    </select>`;
}

// حقلا رقم التواصل: قائمة دولة قابلة للبحث + خانة وطنية، والناتج الدولي معروض
// تحت الحقلين كما سيُستخدم في رابط واتساب. لا يُطلب من التاجر كتابة الصيغة
// الدولية بيده، ولا تحقق شبكي من الرقم.
function phoneFields(t, fields, data) {
  const iso = countryOf(String(fields?.phone_country ?? data.phoneCountry ?? DEFAULT_ISO)).iso;
  const national = String(fields?.phone_national ?? data.phoneNational ?? nationalDigits(data.phone ?? ''));
  const valid = national ? isValidNumber(iso, national) : false;
  const intl = valid ? intlDigits(iso, national) : '';
  const invalid = Boolean(national) && !valid;
  const options = COUNTRIES.map((c) => {
    const label = `${c.en} · ${c.ar} (+${c.dial})`;
    const search = `${c.en} ${c.ar} ${c.dial} +${c.dial} ${c.iso}`;
    return `<option value="${c.iso}" data-dial="${c.dial}" data-search="${esc(search)}"${c.iso === iso ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
  return `<div class="form-grid phone-grid">
  <label class="field"><span class="field-label">${t('ed.orderPhone')}</span>
    <input class="input input-sm" type="search" data-phone-search placeholder="${t('ed.phoneSearchPh')}" autocomplete="off" aria-label="${t('ed.phoneSearchPh')}">
    <select class="input" name="phone_country" data-phone-country aria-label="${t('ed.phoneCountry')}">${options}</select>
    <input class="input" name="phone_national" data-phone-national value="${esc(national)}" placeholder="${t('ed.orderPhonePh')}" inputmode="tel" autocomplete="tel-national" maxlength="20" dir="ltr">
    <span class="field-hint" data-phone-preview dir="ltr">${intl ? esc(formatIntl(intl)) : ''}</span>
    <span class="field-hint" data-phone-note data-empty="${esc(t('ed.orderPhoneMissing'))}" data-ok="${esc(t('ed.orderPhoneHint'))}" data-bad="${esc(t('ed.phoneInvalid'))}">${invalid ? t('ed.phoneInvalid') : (intl ? t('ed.orderPhoneHint') : t('ed.orderPhoneMissing'))}</span>
  </label>
</div>`;
}

// /r/ هو مسار المسح لكل الأنواع: عدّ المسحة وحد المعدل ثم الاستجابة مباشرة.
// لا تقلب هذا إلى /p/ لأي نوع: /p/ لا يعدّ المسحات ولا يطبّق حد المعدل، فتصبح
// رموز الصفحات غير محسوبة بلا أي خطأ ظاهر. /r/ يخدم الصفحة بـ200 بلا تحويل،
// فالمسار المطبوع والمُحسم واحد.
export function shortUrl(ctx, code) {
  return `${ctx.base}/r/${code.slug}`;
}

// ---------------------------------------------------------------- حقول النماذج

function field({ label, name, value = '', type = 'text', placeholder = '', hint = '', required = false,
  dir = null, autocomplete = null, inputmode = null, maxlength = null, readonly = false, extra = '', sync = null }) {
  const attrs = [`class="input"`, `name="${name}"`, `type="${type}"`];
  if (sync) attrs.push(`data-sync="${sync}"`);
  if (value !== '' && value !== null && value !== undefined) attrs.push(`value="${esc(value)}"`);
  if (placeholder) attrs.push(`placeholder="${esc(placeholder)}"`);
  if (required) attrs.push('required');
  if (readonly) attrs.push('readonly');
  if (dir) attrs.push(`dir="${dir}"`);
  if (autocomplete) attrs.push(`autocomplete="${autocomplete}"`);
  if (inputmode) attrs.push(`inputmode="${inputmode}"`);
  if (maxlength) attrs.push(`maxlength="${maxlength}"`);
  return `<label class="field">
  <span class="field-label">${label}${required ? ' <span class="req">*</span>' : ''}</span>
  <input ${attrs.join(' ')} ${extra}>
  ${hint ? `<span class="hint">${hint}</span>` : ''}
</label>`;
}

function textareaField({ label, name, value = '', rows = 3, placeholder = '', hint = '' }) {
  return `<label class="field">
  <span class="field-label">${label}</span>
  <textarea class="input textarea" name="${name}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>
  ${hint ? `<span class="hint">${hint}</span>` : ''}
</label>`;
}

function selectField({ label, name, options, value, hint = '' }) {
  const optionsHtml = options
    .map(([key, text]) => `<option value="${key}"${String(value) === String(key) ? ' selected' : ''}>${text}</option>`)
    .join('');
  return `<label class="field">
  <span class="field-label">${label}</span>
  <select class="input select" name="${name}">${optionsHtml}</select>
  ${hint ? `<span class="hint">${hint}</span>` : ''}
</label>`;
}

// ---------------------------------------------------------------- لوحة التحكم

export function dashboard(ctx, { codes, used, limit, totalScans, pendingRequest, notices = [] }) {
  const t = ctx.t || makeT(ctx.locale);
  const cards = codes.map((code) => {
    const kind = getType(code.type) || getType('link');
    const content = parseContent(code.content);
    const line = code.type === 'link' ? code.destination : summary(code.type, content, ctx.locale);
    return h`<article class="code-card">
  <div class="code-thumb${code.is_active ? '' : ' code-thumb-off'}">
    <img src="/app/codes/${code.id}/qr.svg" width="68" height="68" alt="${t('dash.qrAlt', { name: code.name })}" loading="lazy">
  </div>
  <div class="code-main">
    <a class="code-title" href="/app/codes/${code.id}">${code.name}</a>
    <div class="code-foot">
      <span class="type-chip">${t(`type.${code.type}.name`)}</span>
      ${code.is_active
        ? h`<span class="badge badge-ok">${t('dash.published')}</span>`
        : (code.paused_reason === 'enforced'
          ? h`<span class="badge badge-warn">${t('dash.enforced')}</span>`
          : (code.paused_reason === 'plan_limit'
            ? h`<span class="badge badge-warn">${t('dash.pausedByPlan')}</span>`
            : h`<span class="badge badge-warn">${t('dash.paused')}</span>`))}
      ${kind.counts ? h`<span class="code-scans">${countText(code.scans_total, 'scans', ctx.locale)}</span>` : h`<span>${t('dash.noCounter')}</span>`}
    </div>
    <div class="code-line" dir="${ctx.locale === 'en' ? 'ltr' : 'rtl'}">${line || '—'}</div>
    <div class="code-actions">
      <a class="btn btn-outline btn-sm" href="/app/codes/${code.id}">${t('dash.open')}</a>
      <a class="btn btn-ghost btn-sm" href="/app/codes/${code.id}/edit">${t('dash.edit')}</a>
      <span class="muted small u-mis-auto">${arDate(code.created_at, ctx.locale)}</span>
    </div>
  </div>
</article>`;
  });

  const list = cards.length
    ? h`<div class="code-grid">${cards}</div>`
    : h`<div class="card empty-state">
  <div class="empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 20h1"/></svg></div>
  <h2>${t('dash.empty.title')}</h2>
  <p class="muted">${t('dash.empty.text')}</p>
  <a class="btn btn-primary" href="/app/new">${t('dash.empty.cta')}</a>
</div>`;

  const atLimit = used >= limit;
  const limitBanner = atLimit ? h`
<div class="alert alert-warn">
  <div>
    <strong>${t('dash.limit.title', { used: arNum(used), limit: arNum(limit) })}</strong>
    <p class="small">${t('dash.limit.text')}</p>
  </div>
  ${ctx.user.plan === 'free'
    ? h`<a class="btn btn-primary btn-sm" href="/billing/upgrade">${t('dash.limit.cta')}</a>`
    : h`<a class="btn btn-ghost btn-sm" href="/billing">${t('dash.limit.details')}</a>`}
</div>` : '';

  const pendingBanner = pendingRequest ? h`
<div class="alert alert-info">${t('dash.pending', { plan: plan(pendingRequest.plan).name })}</div>` : '';

  // إشعارات المشترك: العنوان والنص بلغة الواجهة، والملاحظة الداخلية لا تدخل
  // هذا القالب أصلاً (لا تُختار في الاستعلام)، فلا يمكن أن تظهر هنا.
  const noticeBlock = notices.length
    ? h`<section class="notice-bar" aria-live="polite">
    ${notices.map((n) => h`<article class="notice-item">
      <div class="notice-text">
        <strong>${ctx.locale === 'en' ? n.title_en : n.title_ar}</strong>
        <p>${ctx.locale === 'en' ? n.body_en : n.body_ar}</p>
      </div>
      <div class="notice-actions">
        ${n.action_href ? h`<a class="btn btn-primary btn-sm" href="${n.action_href}">${ctx.locale === 'en' ? 'Appeal' : 'تظلّم'}</a>` : ''}
        <form method="post" action="/app/notices/${n.id}/read" class="inline-form">${csrfInput(ctx)}
          <button class="btn btn-ghost btn-sm" type="submit">${ctx.locale === 'en' ? 'Dismiss' : 'إخفاء'}</button>
        </form>
      </div>
    </article>`)}
  </section>`
    : '';

  const body = h`
<section class="section section-tight">
  <div class="container">
    <div class="app-head">
      <div>
        <h1 class="page-title">${t('dash.title')}</h1>
        <p class="muted">${t('dash.greeting', { name: ctx.user.display_name || ctx.user.email })}</p>
      </div>
      <div class="head-actions">
        <a class="btn btn-primary" href="/app/new">${t('dash.newCode')}</a>
        <a class="btn btn-outline btn-sm" href="/app/codes/export.csv">${t('imp.export')}</a>
        <a class="btn btn-ghost btn-sm" href="/app/codes/import">${t('imp.import')}</a>
      </div>
    </div>

    ${noticeBlock}

    <div class="stat-grid">
      <div class="card stat">
        <div class="stat-label">${t('dash.codes')}</div>
        <div class="stat-value">${arNum(used)} <span class="stat-of">/ ${arNum(limit)}</span></div>
        <progress class="meter" value="${used}" max="${limit}" aria-label="${t('dash.codesUsed')}"></progress>
      </div>
      <div class="card stat">
        <div class="stat-label">${t('dash.totalScans')}</div>
        <div class="stat-value">${arNum(totalScans)}</div>
        <p class="muted small">${t('dash.allCodes')}</p>
      </div>
      <div class="card stat">
        <div class="stat-label">${t('dash.plan')}</div>
        <div class="stat-value stat-value-sm">${planText(t, ctx.user.plan).name}</div>
        <p class="mt-8"><a class="btn btn-ghost btn-sm" href="/billing">${t('dash.managePlan')}</a></p>
      </div>
    </div>

    ${limitBanner}
    ${pendingBanner}
    ${list}
  </div>
</section>`;

  return page(ctx, { title: t('dash.title'), description: t('dash.title'), body, active: 'dashboard', noindex: true });
}

// ---------------------------------------------------------------- اختيار النوع

export function newTypeChooser(ctx, { used, limit }) {
  const t = ctx.t || makeT(ctx.locale);
  const cards = TYPE_ORDER.map((key) => h`
<a class="type-card" href="/app/new/${key}">
  <span class="type-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${raw(TYPES[key].icon)}</svg></span>
  <h2>${t(`type.${key}.name`)}</h2>
  <p class="muted small">${t(`type.${key}.blurb`)}</p>
  <span class="type-note">${TYPES[key].counts ? t('ed.counts') : t('ed.noCounts')}</span>
</a>`);

  const body = h`
<section class="section section-tight">
  <div class="container">
    <a class="back-link" href="/app">→ ${t('code.back')}</a>
    ${(Number(limit) >= 0 && Number(used) >= Number(limit)) ? h`<div class="alert alert-warn">${t('ed.limitReached', { used: arNum(used), limit: arNum(limit) })}</div>` : ''}
    <div class="app-head">
      <div>
        <h1 class="page-title">${t('ed.newCode')} <span class="badge badge-free">${t('ed.usedOfLimit', { used: arNum(used), limit: arNum(limit) })}</span></h1>
        <p class="muted">${t('ed.chooseLead')}</p>
      </div>
    </div>
    <div class="type-grid">${cards}</div>
    <p class="muted small mt-24">${t('ed.typeOnce')}</p>
  </div>
</section>`;

  return page(ctx, { title: t('ed.newCode'), description: t('ed.chooseType'), body, active: 'dashboard', noindex: true });
}

// ---------------------------------------------------------------- نماذج الأنواع

function menuFromFields(fields, t = makeT('ar')) {
  const sections = [];
  const byId = new Map();
  const sectionPattern = /^section\[([\w-]+)\]\[name\]$/;
  const itemPattern = /^item\[([\w-]+)\]\[([\w-]+)\]\[(\w+)\]$/;
  for (const [key, value] of Object.entries(fields)) {
    const match = sectionPattern.exec(key);
    if (!match) continue;
    const entry = { name: value, items: [] };
    byId.set(match[1], entry);
    sections.push(entry);
  }
  for (const [key, value] of Object.entries(fields)) {
    const match = itemPattern.exec(key);
    if (!match) continue;
    const [, sectionId, , itemField] = match;
    const section = byId.get(sectionId);
    if (!section) continue;
    const itemId = key.split('][')[1];
    let item = section.items.find((candidate) => candidate.__id === itemId);
    if (!item) { item = { __id: itemId }; section.items.push(item); }
    item[itemField] = value;
  }
  for (const section of sections) for (const item of section.items) delete item.__id;
  return sections;
}

function menuFields(data, fields, uploadsEnabled = false, t = makeT('ar')) {
  let sections = data.sections || [];
  if (fields) {
    const rebuilt = menuFromFields(fields);
    if (rebuilt.length) sections = rebuilt;
  }
  if (!sections.length) sections = [{ name: '', items: [{ name: '', desc: '', price: '', image: '' }] }];

  const blocks = sections.map((section, sIndex) => {
    const sid = `s${sIndex}`;
    const items = section.items && section.items.length ? section.items : [{ name: '', desc: '', price: '', image: '' }];
    return h`
<div class="repeat-block" data-section>
  <div class="repeat-head">
    <label class="field field-inline">
      <span class="field-label">${t('ed.sectionName')}</span>
      <input class="input" name="section[${sid}][name]" value="${section.name || ''}" placeholder="${t('ed.sectionPh')}" maxlength="60">
    </label>
    <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.removeSection')}</button>
  </div>
  <div class="repeat-rows" data-items>
    ${items.map((item, iIndex) => itemRow(sid, `i${sIndex}_${iIndex}`, item, uploadsEnabled, t))}
  </div>
  <button class="btn btn-outline btn-sm" type="button" data-add-item>${t('ed.addItem')}</button>
</div>`;
  });

  return h`
<div class="form-grid">
  ${raw(field({ label: t('ed.menuTitle'), name: 'title', value: fields?.title ?? data.title ?? '', placeholder: t('ed.menuTitlePh'), required: true, maxlength: 80, sync: 'title' }))}
  ${raw(field({ label: t('ed.subtitle'), name: 'subtitle', value: fields?.subtitle ?? data.subtitle ?? '', placeholder: t('ed.subtitlePh'), maxlength: 120, sync: 'subtitle' }))}
  ${raw(selectField({ label: t('ed.currency'), name: 'currency', options: CURRENCIES.map(([code]) => [code, t(`cur.${code}`)]), value: fields?.currency ?? data.currency ?? 'SAR' }))}
  ${raw(phoneFields(t, fields, data))}
</div>
<div class="form-grid">
  <label class="field field-check">
    <input type="checkbox" name="cart" value="on" ${(fields ? fields.cart === 'on' : data.cart !== false) ? 'checked' : ''}>
    <input type="hidden" name="cart" value="off">
    <span class="field-label">${t('ed.cartOn')}</span>
    <span class="hint">${t('ed.cartOnHint')}</span>
  </label>
  <label class="field field-check">
    <input type="checkbox" name="askCustomer" value="on" ${(fields ? fields.askCustomer === 'on' : data.askCustomer !== false) ? 'checked' : ''}>
    <input type="hidden" name="askCustomer" value="off">
    <span class="field-label">${t('ed.askCustomer')}</span>
    <span class="hint">${t('ed.askCustomerHint')}</span>
  </label>
</div>
<div class="repeat">
  <div class="repeat-title">${t('ed.sections')}</div>
  ${blocks}
  <button class="btn btn-outline btn-sm" type="button" data-add-section>${t('ed.addSection')}</button>
</div>
<template id="tpl-section">
  <div class="repeat-block" data-section>
    <div class="repeat-head">
      <label class="field field-inline">
        <span class="field-label">${t('ed.sectionName')}</span>
        <input class="input" name="section[__SEC__][name]" placeholder="${t('ed.sectionPh2')}" maxlength="60">
      </label>
      <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.removeSection')}</button>
    </div>
    <div class="repeat-rows" data-items></div>
    <button class="btn btn-outline btn-sm" type="button" data-add-item>${t('ed.addItem')}</button>
  </div>
</template>
<template id="tpl-item">
  <div class="repeat-row repeat-row-item">
    <label class="field"><span class="field-label">${t('ed.itemName')}</span>
      <input class="input" name="item[__SEC__][__ID__][name]" placeholder="${t('ed.itemNamePh')}" maxlength="80"></label>
    <label class="field"><span class="field-label">${t('ed.itemDesc')}</span>
      <input class="input" name="item[__SEC__][__ID__][desc]" placeholder="${t('ed.itemDescPh')}" maxlength="200"></label>
    <label class="field"><span class="field-label">${t('ed.itemPrice')}</span>
      <input class="input input-price" name="item[__SEC__][__ID__][price]" placeholder="0" inputmode="decimal" maxlength="10"></label>
    <label class="field${uploadsEnabled ? '' : ' field-disabled'}"><span class="field-label">${t('ed.itemImage')}</span>
      <input class="input" name="item[__SEC__][__ID__][image]" placeholder="${uploadsEnabled ? 'https://' : ''}" dir="ltr"${uploadsEnabled ? '' : ' readonly aria-disabled="true"'}></label>
    ${uploadsEnabled ? raw(`<label class="file-btn"><input type="file" name="item[__SEC__][__ID__][photo]" accept="image/png,image/jpeg,image/webp" hidden><span class="file-btn-text">${t('ed.upload')}</span></label>`) : raw(`<span class="field-hint muted small">${t('ed.photosPaid')} — <a href="/pricing">${t('ed.upgrade')}</a></span>`)}
    <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.remove')}</button>
  </div>
</template>`;
}

function itemRow(sid, iid, item, uploadsEnabled = false, t = makeT('ar')) {
  return h`
<div class="repeat-row repeat-row-item">
  <label class="field"><span class="field-label">${t('ed.itemName')}</span>
    <input class="input" name="item[${sid}][${iid}][name]" value="${item.name || ''}" placeholder="${t('ed.itemNamePh')}" maxlength="80"></label>
  <label class="field"><span class="field-label">${t('ed.itemDesc')}</span>
    <input class="input" name="item[${sid}][${iid}][desc]" value="${item.desc || ''}" placeholder="${t('ed.itemDescPh')}" maxlength="200"></label>
  <label class="field"><span class="field-label">${t('ed.itemPrice')}</span>
    <input class="input input-price" name="item[${sid}][${iid}][price]" value="${item.price || ''}" placeholder="0" inputmode="decimal" maxlength="10"></label>
  <div class="field item-photo">
    <span class="field-label">${t('ed.itemImage')}</span>
    <div class="item-photo-line">
      ${item.image ? h`<img class="item-thumb" src="${item.image}" alt="" width="56" height="56" loading="lazy">` : h`<span class="item-thumb item-thumb-empty" aria-hidden="true"></span>`}
      <input type="hidden" name="item[${sid}][${iid}][image]" value="${item.image || ''}">
      ${uploadsEnabled ? raw(`<label class="file-btn"><input type="file" name="item[${sid}][${iid}][photo]" accept="image/*" hidden><span class="file-btn-text">${t('ed.upload')}</span></label>`) : raw(`<span class="field-hint muted small">${t('ed.photosPaid')} — <a href="/pricing">${t('ed.upgrade')}</a></span>`)}
    </div>
  </div>
  <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.remove')}</button>
</div>`;
}

// التوقيع يطابق ما تستدعيه FIELD_BUILDERS: (data, fields, uploadsEnabled, t).
// حين كان ثلاثياً وصل uploadsEnabled إلى موضع t وسقطت الصفحة بـ t is not a function.
function cardFields(data, fields, uploadsEnabled = false, t = makeT('ar')) {
  const socials = data.socials && data.socials.length ? data.socials : [];
  const rows = socials.map((item, index) => socialRow(`c${index}`, item, t));
  const value = (key) => (fields?.[key] !== undefined ? fields[key] : (data[key] || ''));
  return h`
<div class="form-grid">
  ${raw(field({ label: t('ed.fullName'), name: 'full_name', value: value('full_name'), required: true, maxlength: 80, sync: 'title' }))}
  ${raw(field({ label: t('ed.jobTitle'), name: 'title', value: value('title'), placeholder: t('ed.jobTitlePh'), maxlength: 80, sync: 'subtitle' }))}
  ${raw(field({ label: t('ed.company'), name: 'company', value: value('company'), maxlength: 80 }))}
</div>
<div class="field item-photo">
  <span class="field-label">${t('ed.cardPhoto')}</span>
  <div class="item-photo-line">
    ${value('photo') ? h`<img class="item-thumb" src="${value('photo')}" alt="" width="56" height="56" loading="lazy">` : h`<span class="item-thumb item-thumb-empty" aria-hidden="true"></span>`}
    <input type="hidden" name="photo" value="${value('photo')}">
    ${uploadsEnabled ? raw(`<label class="file-btn"><input type="file" name="photo" accept="image/*" hidden><span class="file-btn-text">${t('ed.upload')}</span></label>`) : raw(`<span class="field-hint muted small">${t('ed.photosPaid')} — <a href="/pricing">${t('ed.upgrade')}</a></span>`)}
  </div>
</div>
<div class="form-grid">
  ${raw(field({ label: t('ed.phone'), name: 'phone', value: value('phone'), type: 'tel', dir: 'ltr', placeholder: '+967...', maxlength: 25 }))}
  ${raw(field({ label: t('ed.email'), name: 'email', value: value('email'), type: 'email', dir: 'ltr', maxlength: 200 }))}
  ${raw(field({ label: t('ed.website'), name: 'website', value: value('website'), dir: 'ltr', placeholder: 'https://', maxlength: 2000 }))}
</div>
<div class="repeat">
  <div class="repeat-title">${t('ed.social')} <span class="muted small">(${t('auth.optional')})</span></div>
  ${rows}
  <button class="btn btn-outline btn-sm" type="button" data-add-social>${t('ed.addLink')}</button>
</div>
<template id="tpl-social">
  <div class="repeat-row repeat-row-2">
    <input class="input" name="social[__ID__][label]" placeholder="${t('ed.socialPh')}" maxlength="30">
    <input class="input" name="social[__ID__][url]" placeholder="https://" dir="ltr">
    <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.remove')}</button>
  </div>
</template>`;
}

function socialRow(iid, item, t = makeT('ar')) {
  return h`
<div class="repeat-row repeat-row-2">
  <input class="input" name="social[${iid}][label]" value="${item.label || ''}" placeholder="${t('ed.socialPh')}" maxlength="30">
  <input class="input" name="social[${iid}][url]" value="${item.url || ''}" placeholder="https://" dir="ltr">
  <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.remove')}</button>
</div>`;
}

function linksFields(data, fields, uploadsEnabled = false, t = makeT('ar')) {
  const links = data.links && data.links.length ? data.links : [];
  const rows = links.map((item, index) => linkRow(`l${index}`, item, t));
  const value = (key) => (fields?.[key] !== undefined ? fields[key] : (data[key] || ''));
  return h`
<div class="form-grid">
  ${raw(field({ label: t('ed.pageTitle'), name: 'title', value: value('title'), required: true, maxlength: 60, sync: 'title' }))}
  ${raw(field({ label: t('ed.subtitle'), name: 'subtitle', value: value('subtitle'), maxlength: 120, sync: 'subtitle' }))}
</div>
<div class="repeat">
  <div class="repeat-title">${t('ed.links')}</div>
  ${rows}
  <button class="btn btn-outline btn-sm" type="button" data-add-link>${t('ed.addLink')}</button>
</div>
<template id="tpl-link">
  <div class="repeat-row repeat-row-2">
    <input class="input" name="link[__ID__][title]" placeholder="${t('ed.linkTitlePh')}" maxlength="60">
    <input class="input" name="link[__ID__][url]" placeholder="https://" dir="ltr">
    <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.remove')}</button>
  </div>
</template>`;
}

function linkRow(iid, item, t = makeT('ar')) {
  return h`
<div class="repeat-row repeat-row-2">
  <input class="input" name="link[${iid}][title]" value="${item.title || ''}" placeholder="${t('ed.linkTitlePh')}" maxlength="60">
  <input class="input" name="link[${iid}][url]" value="${item.url || ''}" placeholder="https://" dir="ltr">
  <button class="btn btn-ghost btn-sm" type="button" data-remove-row>${t('ed.remove')}</button>
</div>`;
}

function wifiFields(data, fields, uploadsEnabled = false, t = makeT('ar')) {
  const value = (key) => (fields?.[key] !== undefined ? fields[key] : (data[key] || ''));
  return h`
<div class="form-grid">
  ${raw(field({ label: t('ed.ssid'), name: 'ssid', value: value('ssid'), required: true, maxlength: 64, sync: 'title' }))}
  ${raw(field({ label: t('ed.password'), name: 'password', value: value('password'), maxlength: 64, hint: t('ed.passwordHint') }))}
</div>
<div class="form-grid">
  ${raw(selectField({ label: t('ed.encryption'), name: 'encryption', options: [['WPA', 'WPA / WPA2'], ['WEP', 'WEP'], ['nopass', t('ed.encNone')]], value: value('encryption') || 'WPA' }))}
  <label class="field field-check">
    <input type="checkbox" name="hidden" value="1"${data.hidden || fields?.hidden ? ' checked' : ''}>
    <span>${t('ed.hiddenNetwork')}</span>
  </label>
</div>
<p class="hint">${t('ed.wifiNote')}</p>`;
}

function vcardFields(data, fields, uploadsEnabled = false, t = makeT('ar')) {
  const value = (key) => (fields?.[key] !== undefined ? fields[key] : (data[key] || ''));
  return h`
<div class="form-grid">
  ${raw(field({ label: t('ed.fullName'), name: 'full_name', value: value('full_name'), required: true, maxlength: 80, sync: 'title' }))}
  ${raw(field({ label: t('ed.company'), name: 'org', value: value('org'), maxlength: 80 }))}
</div>
<div class="form-grid">
  ${raw(field({ label: t('ed.jobTitle'), name: 'title', value: value('title'), maxlength: 80 }))}
  ${raw(field({ label: t('ed.phone'), name: 'phone', value: value('phone'), type: 'tel', dir: 'ltr', maxlength: 25 }))}
</div>
<div class="form-grid">
  ${raw(field({ label: t('ed.emailShort'), name: 'email', value: value('email'), type: 'email', dir: 'ltr', maxlength: 200 }))}
  ${raw(field({ label: t('ed.website'), name: 'website', value: value('website'), dir: 'ltr', maxlength: 2000 }))}
</div>
${raw(field({ label: t('ed.address'), name: 'address', value: value('address'), maxlength: 160 }))}
${raw(textareaField({ label: t('ed.note'), name: 'note', value: value('note'), rows: 2, placeholder: t('ed.notePh') }))}
<p class="hint">${t('ed.vcardNote')}</p>`;
}

const FIELD_BUILDERS = {
  link: (data, fields, uploadsEnabled, t = makeT('ar')) => h`${raw(field({
    label: t('ed.destination'), name: 'destination', value: fields?.destination ?? data.destination ?? '',
    placeholder: 'https://example.com', dir: 'ltr', required: true, inputmode: 'url', sync: 'destination',
    hint: t('ed.destinationHint'),
  }))}`,
  menu: menuFields,
  card: cardFields,
  links: linksFields,
  wifi: wifiFields,
  vcard: vcardFields,
};

function previewPanel(ctx, kind, data, code) {
  const t = ctx.t || makeT(ctx.locale);
  const info = getType(kind);
  const hosted = info && info.hosted;
  const title = kind === 'menu' || kind === 'links' ? (data.title || '')
    : (data.full_name || data.ssid || '');
  const subtitle = kind === 'menu' || kind === 'links' ? (data.subtitle || '')
    : (kind === 'card' ? [data.title, data.company].filter(Boolean).join(' · ') : '');
  const avatarText = initials(kind === 'wifi' ? (data.ssid || t('ed.wifiShort')) : (title || info?.name || t('ed.codeShort')));

  let body;
  if (code && hosted) {
    body = h`<div class="preview-frame">
      <iframe class="preview-iframe" src="/p/${code.slug}?preview=1" title="${t('ed.previewTitle')}" loading="lazy"></iframe>
      <p class="preview-empty u-border-solid">${t('ed.publishedNow')}</p>
    </div>`;
  } else if (kind === 'link') {
    body = h`<div class="preview-frame">
      ${code ? h`<img class="qr-svg" src="/app/codes/${code.id}/qr.svg" width="180" alt="${esc(t('ed.qrAlt'))}" loading="lazy">` : h`<div class="preview-empty">${t('ed.qrAfter')}</div>`}
      <p class="preview-title u-fs-82 u-break-all" data-sync-out="destination" dir="ltr">${data.destination || 'https://'}</p>
      <p class="preview-sub">${code ? h`/r/${code.slug}` : t('ed.shortAuto')}</p>
    </div>`;
  } else {
    const rows = [];
    if (kind === 'menu') {
      const sections = data.sections || [];
      const items = sections.flatMap((section) => section.items || []).slice(0, 3);
      for (const item of items) rows.push(h`<div class="preview-row preview-row-item">
        ${item.image ? h`<img class="item-thumb item-thumb-sm" src="${item.image}" alt="" width="56" height="56" loading="lazy">` : h`<span class="item-thumb item-thumb-sm item-thumb-empty" aria-hidden="true"></span>`}
        <span class="preview-row-name">${item.name || t('ed.itemFallback')}</span>
        <b>${item.price ? formatPrice(item.price) : '—'}</b></div>`);
      if (!rows.length) rows.push(h`<div class="preview-empty">${t('ed.emptyMenu')}</div>`);
    } else if (kind === 'links') {
      const links = (data.links || []).slice(0, 3);
      for (const link of links) rows.push(h`<div class="preview-row"><span>${link.title || t('ed.linkFallback')}</span><b>↗</b></div>`);
      if (!rows.length) rows.push(h`<div class="preview-empty">${t('ed.emptyLinks')}</div>`);
    } else if (kind === 'card' || kind === 'vcard') {
      if (data.phone) rows.push(h`<div class="preview-row"><span>${t('ed.phone')}</span><b dir="ltr">${data.phone}</b></div>`);
      if (data.email) rows.push(h`<div class="preview-row"><span>${t('ed.emailShort')}</span><b dir="ltr">${data.email}</b></div>`);
      if (!rows.length) rows.push(h`<div class="preview-empty">${t('ed.emptyContact')}</div>`);
    } else if (kind === 'wifi') {
      rows.push(h`<div class="preview-row"><span>${t('ed.network')}</span><b dir="ltr">${data.ssid || '—'}</b></div>`);
      rows.push(h`<div class="preview-row"><span>${t('ed.encLabel')}</span><b>${data.encryption || 'WPA'}</b></div>`);
    }
    body = h`<div class="preview-frame">
      ${kind === 'card' && data.photo
        ? h`<img class="preview-avatar preview-avatar-photo" src="${data.photo}" alt="" width="72" height="72" loading="lazy">`
        : h`<div class="preview-avatar" aria-hidden="true">${avatarText}</div>`}
      <p class="preview-title" data-sync-out="title">${title || info?.name || ''}</p>
      <p class="preview-sub" data-sync-out="subtitle">${subtitle || t('ed.previewAfter')}</p>
      <div class="preview-list">${rows}</div>
    </div>`;
  }

  return h`<div class="card preview-card">
  <div class="preview-head"><span>${t('ed.preview')}</span><span>${code ? (hosted ? t('ed.publishedPage') : t('ed.codeShort')) : t('ed.beforeCreate')}</span></div>
  <div class="preview-body">${body}</div>
</div>`;
}

export function codeForm(ctx, { kind, data = {}, code = null, errors = [], fields = null, uploadsEnabled = false, photoReason = '', atLimit = false, limit = 0, used = 0 }) {
  const t = ctx.t || makeT(ctx.locale);
  const info = getType(kind);
  const action = code ? `/app/codes/${code.id}/edit` : `/app/new/${kind}`;
  const nameValue = fields?.name ?? (code ? code.name : '');
  const errorBlock = errors.length
    ? h`<div class="alert alert-err" role="alert"${photoReason ? raw(` data-reason="${esc(photoReason)}"`) : ''}><ul class="alert-list">${errors.map((message) => h`<li>${message}</li>`)}</ul></div>`
    : '';

  const previewData = code ? { ...parseContent(code.content), ...data } : data;

  const body = h`
${raw('<script src="/assets/phone-field.js?v=1" defer></script>')}
${uploadsEnabled ? raw('<script src="/assets/photo-upload.js?v=8" defer></script>') : raw('')}
<section class="section section-tight">
  <div class="container">
    <a class="back-link" href="${code ? `/app/codes/${code.id}` : '/app/new'}">→ ${code ? t('ed.codeShort') : t('ed.backTypes')}</a>
    <div class="app-head">
      <div>
        <h1 class="page-title">${code ? `${t('ed.editNamed', { name: code.name })}` : `${t('ed.newOfType', { type: t(`type.${kind}.name`) })}`}</h1>
        <p class="muted">${t(`type.${kind}.blurb`)}</p>
      </div>
      <div class="head-actions">
        ${code ? h`<a class="btn btn-outline" href="/app/codes/${code.id}">${t('ed.openCode')}</a>` : raw('')}
      </div>
    </div>
    ${errorBlock}
    ${atLimit && !code ? h`<div class="alert alert-warn" role="status">
      <p>${t('ed.limitReached', { used: String(used), limit: String(limit) })}</p>
      <p><a class="link-text" href="/billing">${t('ed.limitUpgrade')}</a></p>
    </div>` : ''}
    <div class="editor-grid">
      <form method="post" action="${action}" class="card form-card" id="codeForm" data-kind="${kind}" enctype="multipart/form-data">
        ${csrfInput(ctx)}
        <div class="form-section-title">${t('ed.basics')}</div>
        ${raw(field({ label: t('ed.codeName'), name: 'name', value: nameValue, placeholder: t('ed.codeNamePh'), required: true, maxlength: 60, hint: t('ed.codeNameHint') }))}
        ${FIELD_BUILDERS[kind](data, fields, uploadsEnabled, t)}
        <div class="form-actions">
          <button class="btn btn-primary" type="submit"${atLimit && !code ? raw(' disabled aria-disabled="true"') : raw('')}>${code ? t('ed.save') : t('ed.create')}</button>
          <a class="btn btn-ghost" href="${code ? `/app/codes/${code.id}` : '/app/new'}">${t('ed.cancel')}</a>
        </div>
      </form>
      <aside class="editor-aside" id="previewSheet">
        <button class="sheet-handle" type="button" data-sheet-toggle aria-expanded="false" aria-controls="previewSheet">
          <span class="sheet-grip" aria-hidden="true"></span>
          <span class="sheet-label">${t('ed.preview')}</span>
          <svg class="sheet-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>
        </button>
        ${previewPanel(ctx, kind, previewData, code)}
        <div class="card tips-card">
          <div class="form-section-title u-mb-6">${t('ed.tips')}</div>
          <ul class="tips">
            <li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9 17.5 20 6.5"/></svg><span>${t('ed.tip1')}</span></li>
            <li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9 17.5 20 6.5"/></svg><span>${t('ed.tip2')}</span></li>
            <li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9 17.5 20 6.5"/></svg><span>${t('ed.tip3')}</span></li>
          </ul>
        </div>
      </aside>
    </div>
    <script src="/assets/editor-preview.js?v=${ASSET_VERSION}" defer></script>
    <div class="save-bar">
      <a class="btn btn-ghost" href="${code ? `/app/codes/${code.id}` : '/app/new'}">${t('ed.cancel')}</a>
      <button class="btn btn-primary" type="submit" form="codeForm">${code ? t('ed.save') : t('ed.create')}</button>
    </div>
  </div>
</section>`;

  return page(ctx, {
    title: code ? t('ed.editNamed', { name: code.name }) : t('ed.newOfType', { type: t(`type.${kind}.name`) }),
    description: t('ed.metaDesc'),
    body,
    active: 'dashboard',
    noindex: true,
  });
}

// ---------------------------------------------------------------- التصميم

// التصميم يُحفظ في عمود codes.design كـ JSON. اللوحة تُعرض من المخزون، وتعمل
// بالكامل من المتصفح: الخادم لا يرسم شيئاً. الحفظ ينتظر مسار POST من طبقة البناء،
// فلا يُرسل نموذج إلى عنوان غير موجود.
const DESIGN_LIVE = true;
const DESIGN_SIZES = [1024, 2048, 4096];
const PRINT_DPI = 300;

function designDefaults(ctx) {
  const user = ctx.user || {};
  return {
    fg: '#0f766e',
    bg: '#ffffff',
    dot: 'square',
    corner: 'square',
    logo: '',
    logoSize: 0.18,
    quiet: 4,
    size: 2048,
    frameAr: user.frame_text_ar || '',
    frameEn: user.frame_text_en || '',
  };
}

function parseDesign(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    // المخزون بمفاتيح طويلة (foreground/quietZone) واللوحة بمفاتيح قصيرة
    // (fg/quiet). بلا هذا التحويل كانت اللوحة تعرض الافتراضيات بعد كل حفظ.
    return {
      fg: parsed.foreground || undefined,
      bg: parsed.background || undefined,
      dot: parsed.dotShape || undefined,
      corner: parsed.cornerShape || undefined,
      logo: parsed.logoKey || '',
      logoSize: typeof parsed.logoSize === 'number' ? parsed.logoSize : undefined,
      quiet: typeof parsed.quietZone === 'number' ? parsed.quietZone : undefined,
      size: typeof parsed.exportSize === 'number' ? parsed.exportSize : undefined,
      frameAr: parsed.frameTextAr || parsed.frameText || '',
      frameEn: parsed.frameTextEn || parsed.frameText || '',
    };
  } catch {
    return null;
  }
}

// نسبة التباين بين لونين كما في WCAG، لأن الرمز الذي لا يُقرأ أسوأ من رمز قبيح.
function contrastRatio(fg, bg) {
  const lum = (hex) => {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return null;
    const parts = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16) / 255);
    const lin = parts.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };
  const a = lum(fg);
  const b = lum(bg);
  if (a === null || b === null) return null;
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return (light + 0.05) / (dark + 0.05);
}

// مسافة القراءة المريحة = عشرة أضعاف الضلع المطبوع، بالمتر لا بالسنتمتر.
function readingDistance(px, dpi = PRINT_DPI) {
  return ((px / dpi) * 2.54 * 10 / 100).toFixed(1);
}

function cmFor(px, dpi = PRINT_DPI) {
  return Math.round((px / dpi) * 2.54 * 10) / 10;
}

function designPanel(ctx, { code, design, defaults }) {
  const t = ctx.t || makeT(ctx.locale);
  const d = { ...defaults, ...(design || {}) };
  const ratio = contrastRatio(d.fg, d.bg);
  const ratioText = ratio ? String(Math.round(ratio * 10) / 10) : '—';
  const lowContrast = ratio !== null && ratio < 4;
  const frameDefault = ctx.locale === 'en'
    ? (d.frameEn || d.frameAr || t('design.frameNone'))
    : (d.frameAr || d.frameEn || t('design.frameNone'));
  const hasFrameDefault = Boolean(d.frameAr || d.frameEn);
  const dis = DESIGN_LIVE ? '' : ' disabled';
  const options = (values, current, label) => values
    .map((value) => `<option value="${value}"${value === current ? ' selected' : ''}>${label(value)}</option>`)
    .join('');
  const sizeOptions = DESIGN_SIZES
    .map((px) => `<option value="${px}"${px === Number(d.size) ? ' selected' : ''}>${t('design.sizeOption', { px, cm: cmFor(px) })}</option>`)
    .join('');

  return h`
<section class="card" id="design" data-design-live="${DESIGN_LIVE ? '1' : '0'}" data-ratio-min="4.5" data-fallback-note="${esc(t('design.pngNoText'))}">
  <script src="/assets/qr-encode.js?v=${ASSET_VERSION}" defer></script>
  <script src="/assets/qr-studio.js?v=${ASSET_VERSION}" defer></script>
  <script src="/assets/qr-download.js?v=${ASSET_VERSION}" defer></script>
  <div class="form-section-title">${t('design.title')}</div>
  <p class="muted small">${t('design.lead')}</p>
  <form method="post" action="/app/codes/${code.id}/design" class="form" id="designForm">
    ${csrfInput(ctx)}
    <div class="form-grid">
      <div>
        <p class="field-label">${t('design.frame')}</p>
        <label class="field"><span class="field-label">${t('design.frameAr')}</span>
          <input class="input" name="frame_ar" value="${d.frameAr || ''}" maxlength="40" placeholder="${esc(t('design.framePlaceholder'))}"${dis}></label>
        <label class="field"><span class="field-label">${t('design.frameEn')}</span>
          <input class="input" name="frame_en" value="${d.frameEn || ''}" maxlength="40" dir="ltr" placeholder="${esc(t('design.framePlaceholderEn'))}"${dis}></label>
        <p class="hint">${hasFrameDefault ? t('design.frameHintDefault', { text: frameDefault }) : t('design.frameHint')}</p>
      </div>

      <div>
        <p class="field-label">${t('design.colors')}</p>
        <div class="form-grid">
          <label class="field"><span class="field-label">${t('design.fg')}</span>
            <input class="input" type="color" name="fg" value="${d.fg}" aria-label="${t('design.fg')}"${dis}></label>
          <label class="field"><span class="field-label">${t('design.bg')}</span>
            <input class="input" type="color" name="bg" value="${d.bg}" aria-label="${t('design.bg')}"${dis}></label>
        </div>
        <p class="hint" data-design-contrast data-ratio-ok="${esc(t('design.contrastOk', { ratio: '{ratio}' }))}" data-ratio-low="${esc(t('design.contrastLow', { ratio: '{ratio}' }))}" data-ratio-min="4.5">${lowContrast ? t('design.contrastLow', { ratio: ratioText }) : t('design.contrastOk', { ratio: ratioText })}</p>
        <div class="design-swatch" data-design-swatch aria-hidden="true">
          <span class="design-swatch-mark"></span><span data-design-frame>${esc(frameDefault)}</span>
        </div>
      </div>

      <div>
        <p class="field-label">${t('design.shapes')}</p>
        <label class="field"><span class="field-label">${t('design.dot')}</span>
          <select class="input" name="dot"${dis}>${raw(options(['square', 'rounded', 'dots'], d.dot, (v) => t(`design.dot.${v}`)))}</select></label>
        <label class="field"><span class="field-label">${t('design.quiet')}</span>
          <input class="input" type="number" name="quiet" min="1" max="12" step="1" value="${d.quiet}" inputmode="numeric"${dis}></label>
        <p class="hint">${t('design.quietHint')}</p>
      </div>

    </div>

    <div class="mt-24">
      <div class="form-section-title">${t('design.export')}</div>
      <label class="field field-inline"><span class="field-label">${t('design.size')}</span>
        <select class="input" name="size"${dis}>${raw(sizeOptions)}</select>
      </label>
      <p class="hint" data-design-distance data-template="${esc(t('design.scanDistance', { m: '{m}' }))}">${t('design.scanDistance', { m: readingDistance(Number(d.size)) })}</p>
      <p class="hint" data-design-cm data-template="${esc(t('design.sizeOption', { px: '{px}', cm: '{cm}' }))}">${t('design.sizeOption', { px: Number(d.size), cm: cmFor(Number(d.size)) })}</p>
      <p class="hint">${t('design.svg')}</p>
      <p class="hint">${t('design.pngNoText')}</p>
    </div>

    ${DESIGN_LIVE
      ? h`<div class="form-actions"><button class="btn btn-primary" type="submit">${t('design.save')}</button></div>`
      : h`<p class="hint">${t('design.pending')}</p>`}
  </form>
</section>`;
}

// ---------------------------------------------------------------- صفحة الرمز

// أسماء الأجهزة تأتي من html.js بالعربية الافتراضية، فنترجم ما يظهر منها في
// الصفحات الإنجليزية بدل ترك كلمة عربية داخل جدول إنجليزي.
function deviceText(ua, locale) {
  const label = deviceLabel(ua || '');
  if (locale !== 'en') return label;
  return label.replace('غير معروف', 'Unknown').replace('جهاز آخر', 'Other device');
}

export function codeDetail(ctx, { code, stats, detailed, payloadText }) {
  const t = ctx.t || makeT(ctx.locale);
  const kind = getType(code.type) || getType('link');
  const content = parseContent(code.content);
  const url = shortUrl(ctx, code);
  const counts = kind.counts;
  const dir = ctx.locale === 'en' ? 'ltr' : 'rtl';

  // إحصاء مجمّع: إجمالي، اليوم، آخر ٧ و٣٠ يوماً، وأعلى الأجهزة والمصادر.
  // التفصيل للمدفوعة؛ المجانية ترى الإجمالي وحده.
  const dayList = (rows) => rows.length
    ? h`<ul class="scan-tally">${rows.map((row) => h`<li><span>${row.key}</span><span class="num">${arNum(row.count)}</span></li>`)}</ul>`
    : h`<p class="muted small">${t('code.noScans')}</p>`;

  const scanBlock = counts
    ? h`
  <div class="stat-grid stat-grid-2">
    <div class="card stat"><div class="stat-label">${t('code.totalScans')}</div><div class="stat-value">${arNum(code.scans_total)}</div></div>
    <div class="card stat"><div class="stat-label">${t('code.todayScans')}</div><div class="stat-value">${arNum(stats ? stats.today : 0)}</div></div>
    <div class="card stat"><div class="stat-label">${t('code.last7')}</div><div class="stat-value">${arNum(stats ? stats.week : 0)}</div></div>
    <div class="card stat"><div class="stat-label">${t('code.last30')}</div><div class="stat-value">${arNum(stats ? stats.month : 0)}</div></div>
  </div>
  ${detailed && stats ? h`
  <div class="detail-grid mt-16">
    <div class="card"><h2 class="sub-title">${t('code.byDevice')}</h2>${dayList(stats.devices)}</div>
    <div class="card"><h2 class="sub-title">${t('code.bySource')}</h2>${dayList(stats.sources)}</div>
  </div>
  <p class="muted small mt-8">${t('code.aggregateNote')}</p>`
    : h`<p class="muted small mt-8">${t('code.aggregateFree')}</p>`}`
    : h`
  <div class="alert alert-info">
    ${t('code.noCounts')}
  </div>`;

  const payloadBlock = counts ? '' : h`
  <h2 class="sub-title">${t('code.payload')}</h2>
  <pre class="code-block" dir="ltr">${payloadText}</pre>
  <button class="btn btn-outline btn-sm" type="button" data-copy="${payloadText}">${t('code.copyPayload')}</button>`;

  const body = h`
<section class="section section-tight">
  <div class="container">
    <a class="back-link" href="/app">→ ${t('code.back')}</a>
    <div class="app-head">
      <div>
        <h1 class="page-title">${code.name}</h1>
        <p class="muted u-row-wrap">
          <span class="type-chip">${t(`type.${code.type}.name`)}</span>
          ${code.is_active
            ? h`<span class="badge badge-ok">${t('code.published')}</span>`
            : (code.paused_reason === 'enforced'
              ? h`<span class="badge badge-warn">${t('code.enforced')}</span>`
              : (code.paused_reason === 'plan_limit'
                ? h`<span class="badge badge-warn">${t('code.pausedByPlan')}</span>`
                : h`<span class="badge badge-warn">${t('code.paused')}</span>`))}
          <span class="small">${t('code.createdAt', { date: arDate(code.created_at, ctx.locale) })}</span>
        </p>
      </div>
      <div class="head-actions">
        <a class="btn btn-primary" href="/app/codes/${code.id}/edit">${t('code.editContent')}</a>
        ${code.enforce_action_id
          ? raw(`<span class="badge badge-warn">${t('code.enforced')}</span>`)
          : h`<form class="inline-form" method="post" action="/app/codes/${code.id}/toggle">
          ${csrfInput(ctx)}<button class="btn btn-outline" type="submit">${code.is_active ? t('code.pause') : t('code.publish')}</button>
        </form>`}
        <form class="inline-form" method="post" action="/app/codes/${code.id}/delete" data-confirm="${t('code.deleteConfirm')}">
          ${csrfInput(ctx)}<button class="btn btn-danger-ghost" type="submit">${t('code.delete')}</button>
        </form>
      </div>
    </div>

    ${code.enforce_action_id ? h`<div class="alert alert-warn" role="status">
      <div>
        <strong>${t('code.enforcedTitle')}</strong>
        <p class="small">${t('code.enforcedBody', { why: (ctx.locale === 'en' ? (code.enforce_reason_en || '') : (code.enforce_reason_ar || '')) ? `${ctx.locale === 'en' ? 'Reason' : 'السبب'}: ${ctx.locale === 'en' ? (code.enforce_reason_en || '') : (code.enforce_reason_ar || '')}. ` : '' })}</p>
      </div>
    </div>` : ''}

    ${(!code.is_active && code.paused_reason === 'plan_limit') ? h`<div class="alert alert-warn" role="status">
      <div>
        <strong>${t('code.pausedByPlan')}</strong>
        <p class="small">${t('code.pausedByPlanWhy')}</p>
        ${ctx.user.grace_ends_at && Date.parse(ctx.user.grace_ends_at) > Date.now() ? h`<p class="small">${t('code.pausedGraceLine', {
          date: arDate(ctx.user.grace_ends_at, ctx.locale),
          days: arDayPlural(t, Math.max(1, Math.ceil((Date.parse(ctx.user.grace_ends_at) - Date.now()) / 86400000))),
        })}</p>` : ''}
      </div>
    </div>` : ''}

    <div class="detail-grid">
      <div class="card qr-panel">
        <div class="qr-live" data-qr-live data-preview-url="/app/codes/${code.id}/preview.svg"
             data-qr-value="${esc(typePayload(code.type, { shortUrl: shortUrl(ctx, code), data: parseContent(code.content) }))}">
          ${inlineQr(ctx, code, 260, t('dash.qrAlt', { name: code.name }))}
        </div>
        <p class="qr-hint">${t('code.scanHint')}</p>
        ${raw(sizePicker(ctx, code, designFor(code)))}
        <script src="/assets/qr-download.js?v=${ASSET_VERSION}" defer></script>
        <div class="qr-downloads">
          ${pngButton(code, t)}
          <a class="btn btn-outline btn-sm" href="/app/codes/${code.id}/qr.svg?download=1" download>${t('code.downloadSvg')}</a>
        </div>
        <form method="post" action="/app/codes/${code.id}/indexing" class="form indexing-form">
          ${csrfInput(ctx)}
          <label class="check-row">
            <input type="checkbox" name="indexed" value="1"${code.indexed === 0 ? '' : ' checked'}>
            <span>${t('code.indexLabel')}</span>
          </label>
          <p class="muted small">${code.indexed === 0 ? t('code.indexOff') : t('code.indexNote')}</p>
          <button class="btn btn-outline btn-sm" type="submit">${t('code.indexSave')}</button>
        </form>
        <div class="short-link">
          <span class="field-label">${t('code.shortLink')}</span>
          <div class="copy-row">
            <code class="short-url" dir="ltr">${url}</code>
            <button class="btn btn-outline btn-sm" type="button" data-copy="${url}">${t('code.copy')}</button>
          </div>
        </div>
        <p class="qr-hint u-m0"><a href="${url}" target="_blank" rel="noopener">${t('code.openPage')}</a></p>
      </div>

      <div class="detail-main">
        <div class="card">
          <h2 class="sub-title">${t('code.content')}</h2>
          <dl class="pub-details">
            <div class="pub-row"><dt>${t('code.summary')}</dt><dd dir="${dir}">${code.type === 'link' ? code.destination : summary(code.type, content, ctx.locale)}</dd></div>
            <div class="pub-row"><dt>${t('code.created')}</dt><dd>${arDateTime(code.created_at, ctx.locale)}</dd></div>
            <div class="pub-row"><dt>${t('code.updated')}</dt><dd>${arDateTime(code.updated_at, ctx.locale)}</dd></div>
          </dl>
        </div>
        ${payloadBlock}
        ${scanBlock}
      </div>
    </div>
    ${designPanel(ctx, { code, design: parseDesign(code.design), defaults: designDefaults(ctx) })}
  </div>
</section>`;

  return page(ctx, {
    title: code.name,
    description: t('code.metaDesc'),
    body,
    active: 'dashboard',
    noindex: true,
    canonicalPath: `/app/codes/${code.id}`,
  });
}

// ---------------------------------------------------------------- الحساب

// مهلة السماح بلغة يفهمها صاحبها: تاريخ الانتهاء، وكم بقي منها، وبماذا تنتهي.
// كان الحساب المتجاوز لا يعرف لا السبب ولا الموعد، وهي أسوأ حالة في المنتج.
function arDayPlural(t, days) {
  if (days === 1) return t('acct.dayOne');
  if (days === 2) return t('acct.dayTwo');
  if (days >= 3 && days <= 10) return t('acct.dayFew', { n: String(days) });
  return t('acct.dayMany', { n: String(days) });
}

function graceNotice(ctx, t) {
  const end = String(ctx.user.grace_ends_at || '');
  if (!end) return '';
  const ms = Date.parse(end) - Date.now();
  const date = arDate(end, ctx.locale);
  if (!(ms > 0)) return h`<p class="muted small mt-8">${t('acct.graceEnded', { date })}</p>`;
  const days = Math.max(1, Math.ceil(ms / 86400000));
  return h`<div class="alert alert-warn mt-16">
    <p class="u-mb-3"><strong>${t('acct.graceTitle')}</strong></p>
    <p class="u-m0">${t('acct.graceBody', { date, days: arDayPlural(t, days) })}</p>
  </div>`;
}

export function account(ctx, { used, paused = 0 }) {

  const t = ctx.t || makeT(ctx.locale);
  const limit = planLimit(ctx.user.plan);
  const planLink = `<a href="/billing">${t('acct.planLink')}</a>`;
  const body = h`
<section class="section section-tight">
  <div class="container narrow-md">
    <h1 class="page-title">${t('acct.title')}</h1>
    <div class="card form-card">
      <h2 class="sub-title">${t('acct.details')}</h2>
      <form method="post" action="/account" class="form">
        ${csrfInput(ctx)}
        ${raw(field({ label: t('acct.name'), name: 'name', value: ctx.user.display_name, maxlength: 60 }))}
        <label class="field">
          <span class="field-label">${t('auth.email')}</span>
          <input class="input" type="email" value="${ctx.user.email}" readonly dir="ltr">
          <span class="hint">${t('acct.emailLocked')}</span>
        </label>
        <div class="form-actions"><button class="btn btn-primary" type="submit">${t('acct.save')}</button></div>
      </form>
    </div>

    <div class="card form-card mt-24">
      <h2 class="sub-title">${t('acct.password')}</h2>
      <form method="post" action="/account/password" class="form">
        ${csrfInput(ctx)}
        <label class="field">
          <span class="field-label">${t('acct.currentPassword')}</span>
          <input class="input" type="password" name="current" autocomplete="current-password" required>
        </label>
        <label class="field">
          <span class="field-label">${t('acct.newPassword')}</span>
          <input class="input" type="password" name="password" autocomplete="new-password" required minlength="${PASSWORD_MIN_LENGTH}">
        </label>
        <label class="field">
          <span class="field-label">${t('auth.confirmPassword')}</span>
          <input class="input" type="password" name="password2" autocomplete="new-password" required minlength="${PASSWORD_MIN_LENGTH}">
        </label>
        <div class="form-actions"><button class="btn btn-primary" type="submit">${t('acct.changePassword')}</button></div>
      </form>
      <p class="hint">${t('acct.passwordNote')}</p>
    </div>

    <div class="card form-card mt-24">
      <h2 class="sub-title">${t('acct.plan')}</h2>
      <p>${planBadge(ctx.user.plan, planText(t, ctx.user.plan).name)} · ${t('acct.usedOf', { used: arNum(used), limit: arNum(limit) })}</p>
      <p class="muted small">${raw(t('acct.managePlan', { link: planLink }))}</p>
      ${Number(paused) > 0 ? h`<div class="alert alert-warn mt-16">
        <p class="u-mb-3"><strong>${t('acct.pausedTitle')}</strong></p>
        <p class="u-m0">${t('acct.pausedBody', { n: arNum(paused) })}</p>
      </div>` : ''}
      ${graceNotice(ctx, t)}
    </div>
  </div>
</section>`;

  return page(ctx, {
    title: t('acct.title'),
    description: t('acct.metaDesc'),
    body,
    active: 'account',
    noindex: true,
    canonicalPath: '/account',
  });
}

// ---------------------------------------------------------------- الخطة

export function billing(ctx, { used, pendingRequest, rejectedRequest = null, waUrl = '', period = 'annual', chosenPlan = '' }) {
  const t = ctx.t || makeT(ctx.locale);
  const current = planText(t, ctx.user.plan);
  const limit = plan(ctx.user.plan).codeLimit;
  // الوعد بزر يعني زراً: نموذج الطلب على الصفحة نفسها، لا رابط إلى صفحة أخرى
  // تقول الشيء ذاته. لا حقول بطاقة ولا دفع داخل الموقع.
  let upgrade = '';
  if (ctx.user.plan === 'free') {
    upgrade = pendingRequest
      ? h`<div class="alert alert-info">
    <p class="u-mb-3">${t('bill.pending')}</p>
    ${pendingRequest.id ? h`<p class="small u-m0">${t('bill.pendingRef', { ref: `PR-${pendingRequest.id}`, date: arDate(pendingRequest.created_at, ctx.locale) })}</p>` : ''}
    <form method="post" action="/billing/request/cancel" class="mt-16">${csrfInput(ctx)}
      <button class="btn btn-ghost btn-sm" type="submit">${t('bill.cancelRequest')}</button>
    </form>
    ${waUrl ? h`<a class="btn btn-primary btn-block mt-16" href="${waUrl}" target="_blank" rel="noopener">${t('bill.waButton')}</a>
    <p class="small muted u-mt-5">${t('bill.waHint')}</p>` : ''}
  </div>`
      : h`<div class="upgrade-form">
    <h3 class="sub-title">${t('bill.requestFormTitle')}</h3>
    <p class="muted small">${t('bill.requestFormLead', { price: priceLabel('pro', ctx.locale) })}</p>
    <form method="post" action="/billing/request" class="form">
      ${csrfInput(ctx)}
      <label class="field">
        <span class="field-label">${t('bill.note')} <span class="muted small">(${t('auth.optional')})</span></span>
        <textarea class="input textarea" name="note" rows="3" maxlength="300" placeholder="${t('bill.notePh')}"></textarea>
      </label>
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">${t('bill.send')}</button>
        <a class="btn btn-ghost" href="/billing/upgrade">${t('bill.upgradeLink')}</a>
      </div>
      ${ctx.contact ? h`<p class="mt-8"><a class="link-text" href="${ctx.contact.url}" target="_blank" rel="noopener">${ctx.contact.label}</a></p>` : ''}
    </form>
  </div>`;
  }

  // لا اشتراك بلا مخرج: صاحب الخطة الاحترافية يرى هنا كيف ينتقل إلى المجانية.
  // الدفع بالبطاقة غير مُفعّل، فالخروج طلب يصل المشغّل ويُنفَّذ يدوياً، ويُقال ذلك.
  if (ctx.user.plan === 'pro') {
    upgrade = pendingRequest
      ? h`<div class="alert alert-info">
    <p class="u-mb-3">${t('bill.cancelPending')}</p>
    ${pendingRequest.id ? h`<p class="small u-m0">${t('bill.pendingRef', { ref: `PR-${pendingRequest.id}`, date: arDate(pendingRequest.created_at, ctx.locale) })}</p>` : ''}
    <form method="post" action="/billing/request/cancel" class="mt-16">${csrfInput(ctx)}
      <button class="btn btn-ghost btn-sm" type="submit">${t('bill.cancelRequest')}</button>
    </form>
    ${waUrl ? h`<a class="btn btn-primary btn-block mt-16" href="${waUrl}" target="_blank" rel="noopener">${t('bill.waButton')}</a>
    <p class="small muted u-mt-5">${t('bill.waHint')}</p>` : ''}
  </div>`
      : h`<div class="upgrade-form">
    <h3 class="sub-title">${t('bill.cancelTitle')}</h3>
    <p class="muted small">${t('bill.cancelLead')}</p>
    <form method="post" action="/billing/downgrade" class="form">
      ${csrfInput(ctx)}
      <label class="field">
        <span class="field-label">${t('bill.note')} <span class="muted small">(${t('auth.optional')})</span></span>
        <textarea class="input textarea" name="note" rows="3" maxlength="300" placeholder="${t('bill.cancelNotePh')}"></textarea>
      </label>
      <div class="form-actions">
        <button class="btn btn-outline" type="submit">${t('bill.cancelSend')}</button>
      </div>
    </form>
  </div>`;
  }

  // نص السياسة من الثوابت المركزية، لا مكتوباً بيد: تغيير الرقم يغيّر النص.
  const policyLine = h`<p class="muted small mt-16">${t('bill.policy', { grace: graceLabel(ctx.locale) })}</p>`;
  // كل الخطط ببطاقاتها، لا الخطة الأعلى وحدها: الاختيار يقع هنا كما يقع في
  // صفحة الأسعار، وبنفس الأسعار والمزايا، مع شارة على الخطة الحالية.
  const planCards = currentOrder().map((key) => {
    const info = planText(t, key);
    const record = plan(key);
    const price = period === 'annual' ? record.priceAnnual : record.priceUsd;
    const isCurrent = key === ctx.user.plan;
    // الخطة التي جاء بها الزائر من صفحة الأسعار تُعلَّم، فلا يبحث عنها بين البطاقات.
    const isChosen = !isCurrent && chosenPlan === key;
    const isFree = key === 'free';
    const priceText = Number(price) > 0
      ? (ctx.locale === 'en' ? `$${price}` : `${price}$`)
      : (ctx.locale === 'en' ? 'Free' : 'مجاناً');
    const cta = isCurrent
      ? h`<span class="badge badge-ok">${t('bill.currentBadge')}</span>`
      : (isFree
        ? h`<a class="btn btn-outline btn-block" href="/billing?period=${period}#downgrade">${t('bill.chooseFree')}</a>`
        : (pendingRequest
          // الطلب المعلّق يُعلَن على بطاقة الخطة المطلوبة نفسها، لا على كل البطاقات،
          // ولا يُعاد النموذج لأن الخادم يرفض الطلب الثاني وهو معلّق.
          ? (String(pendingRequest.plan) === key
            ? h`<span class="badge badge-warn">${t('bill.pendingBadge')}</span>`
            : h`<span class="muted small">${t('bill.pendingShort')}</span>`)
          : h`<form method="post" action="/billing/request" class="form">${csrfInput(ctx)}
              <input type="hidden" name="plan" value="${esc(key)}">
              <button class="btn btn-primary btn-block" type="submit">${t('bill.askPlan')}</button>
            </form>`));
    return h`<article class="card plan${isCurrent ? ' plan-featured' : ''}${isChosen ? ' plan-chosen' : ''}">
      <h3>${info.name}${isChosen ? h` <span class="badge badge-ok">${t('bill.chosen')}</span>` : ''}</h3>
      <p class="price"><span class="price-num">${priceText}</span><span class="price-period"> / ${Number(price) > 0 ? (period === 'annual' ? t('pr.perYear') : t('pr.perMonth')) : t('pr.always')}</span></p>
      <ul class="plan-features">${info.features.slice(0, 5).map((item) => h`<li>${item}</li>`)}</ul>
      ${(record.termsAr || record.termsEn) ? h`<p class="plan-terms muted small">${ctx.locale === 'en' ? (record.termsEn || record.termsAr) : (record.termsAr || record.termsEn)}</p>` : ''}
      ${cta}
    </article>`;
  });
  // تحذير المسح: يظهر حين تكون الصور مخفية والموعد على الأبواب. الأرقام من POLICY.
  const purgeDays = ctx.user.grace_ends_at ? daysUntilPurge(ctx.user.grace_ends_at, new Date().toISOString()) : null;
  const photoWarning = (purgeDays !== null && purgeDays <= 30 && Number(plan(ctx.user.plan).photoLimit ?? 0) === 0)
    ? h`<div class="alert alert-warn mt-16">${t('bill.photoPurgeWarn', {
        date: purgeAtIso(ctx.user.grace_ends_at).slice(0, 10),
        days: String(Math.max(0, purgeDays)),
      })}</div>`
    : '';

  const body = h`
<section class="section section-tight">
  <div class="container narrow-md">
    <h1 class="page-title">${t('bill.title')}</h1>
    ${(() => {
      // بطاقة «طلبك»: بعد أي إجراء على الخطة يعرف الزائر ما طلبه وبكم وبأي مدة،
      // وما الخطوة التالية. الدفع مطفأ، فالخطوة الحقيقية هي واتساب — وكانت
      // غائبة، فيعود المستخدم يبحث عن الخطط ليكمل طلباً لم يجد له طريقاً.
      if (!pendingRequest) {
        return h`<div class="card request-card">
      <h2 class="sub-title">${t('bill.reqTitle')}</h2>
      <p class="muted u-m0">${t('bill.reqNone')}</p>
      <p class="mt-16 u-m0"><a class="btn btn-primary btn-sm" href="/pricing">${t('bill.reqChoose')}</a></p>
    </div>`;
      }
      const key = String(pendingRequest.plan || 'pro');
      const rec = plan(key);
      const isDowngrade = key === 'free';
      const per = period === 'monthly' ? t('pr.perMonth') : t('pr.perYear');
      const amount = isDowngrade
        ? (ctx.locale === 'en' ? 'Free' : 'مجاناً')
        : (period === 'monthly'
          ? priceLabel(key, ctx.locale)
          : (Number(rec.priceAnnual || 0) ? `${Number(rec.priceAnnual)}$` : `${Number(rec.priceUsd || 0) * 9}$`));
      const name = isDowngrade ? planText(t, 'free').name : planText(t, key).name;
      return h`<div class="card request-card">
      <h2 class="sub-title">${t('bill.reqTitle')}</h2>
      <p class="req-line"><strong>${t('bill.reqLine', { plan: name, period: per, price: amount })}</strong></p>
      <p class="muted small u-m0">${t('bill.reqPending')}</p>
      ${waUrl
        ? h`<p class="mt-16 u-m0"><a class="btn btn-primary btn-block" href="${waUrl}" target="_blank" rel="noopener">${t('bill.reqContinue')}</a></p>`
        : h`<p class="small muted mt-16 u-m0">${t('bill.reqNoContact')}</p>`}
    </div>`;
    })()}
    <div class="card">
      <div class="plan-row">
        <div>
          <h2 class="sub-title">${raw(t('bill.current', { plan: planBadge(ctx.user.plan, current.name) }))}</h2>
          <p class="muted">${t('bill.used', { used: arNum(used), limit: countText(limit, 'codes', ctx.locale) })}</p>
        </div>
        <div class="price"><span class="price-num">${priceLabel(ctx.user.plan, ctx.locale)}</span><span class="price-period"> / ${current.period}</span></div>
      </div>
      <progress class="meter" value="${used}" max="${limit}" aria-label="${t('bill.meter')}"></progress>
      <ul class="plan-features">${current.features.map((item) => h`<li>${item}</li>`)}</ul>
      ${(() => { const rec = plan(ctx.user.plan); const text = ctx.locale === 'en' ? (rec.termsEn || rec.termsAr) : (rec.termsAr || rec.termsEn); return text ? h`<p class="plan-terms muted small">${text}</p>` : ''; })()}
      ${ctx.user.trial_ends_at && Date.parse(ctx.user.trial_ends_at) > Date.now() ? h`<p class="muted small mt-8">${t('bill.trialLine', {
        date: arDate(ctx.user.trial_ends_at, ctx.locale),
        days: String(Math.max(0, Math.ceil((Date.parse(ctx.user.trial_ends_at) - Date.now()) / 86400000))),
      })}</p>` : ''}
      <div class="billing-toggle" role="group" aria-label="${t('pr.billingLabel')}">
        <a class="toggle-opt${period === 'annual' ? ' is-on' : ''}" href="/billing?period=annual" aria-current="${period === 'annual' ? 'true' : 'false'}">${t('pr.perYear')} · ${t('pr.annualBadge')}</a>
        <a class="toggle-opt${period === 'monthly' ? ' is-on' : ''}" href="/billing?period=monthly" aria-current="${period === 'monthly' ? 'true' : 'false'}">${t('pr.perMonth')}</a>
      </div>
      ${rejectedRequest ? h`<div class="alert alert-warn mt-16">
        <p class="u-mb-3">${t('bill.rejectedNotice', { ref: `PR-${rejectedRequest.id}`, date: arDate(rejectedRequest.resolved_at || rejectedRequest.created_at, ctx.locale) })}</p>
        <p class="small u-m0">${t('bill.rejectedAgain')}</p>
      </div>` : ''}
      <div class="pricing-grid mt-16">${planCards}</div>
      ${photoWarning}
      ${upgrade}
      ${policyLine}
    </div>
    ${ctx.user.plan === 'free' ? h`<div class="note mt-24">
      <h2 class="note-title">${t('bill.howPay')}</h2>
      <p class="muted">${t('bill.howPayBody')}</p>
    </div>` : ''}
  </div>
</section>`;

  return page(ctx, {
    title: t('bill.title'),
    description: t('bill.metaDesc'),
    body,
    active: 'billing',
    noindex: true,
    canonicalPath: '/billing',
  });
}

export function billingUpgrade(ctx) {
  const t = ctx.t || makeT(ctx.locale);
  const pro = plan('pro');
  const proText = planText(t, 'pro');
  const body = h`
<section class="section section-tight">
  <div class="container narrow-md">
    <a class="back-link" href="/billing">→ ${t('bill.title')}</a>
    <h1 class="page-title">${t('bill.upgradeTitle', { plan: proText.name })}</h1>
    <div class="card">
      <h2 class="sub-title">${t('bill.summary')}</h2>
      <dl class="pub-details">
        <div class="pub-row"><dt>${t('bill.planRow')}</dt><dd>${proText.name}</dd></div>
        <div class="pub-row"><dt>${t('bill.priceRow')}</dt><dd>${priceLabel('pro', ctx.locale)} / ${proText.period}</dd></div>
        <div class="pub-row"><dt>${t('bill.limitRow')}</dt><dd>${countText(pro.codeLimit, 'codes', ctx.locale)}</dd></div>
        <div class="pub-row"><dt>${t('bill.methodRow')}</dt><dd>${t('bill.notConnected')}</dd></div>
      </dl>
      ${PAYMENTS_ENABLED ? '' : h`<div class="alert alert-warn mt-24">
        ${t('bill.notLive')}
      </div>`}
      <form method="post" action="/billing/request" class="form mt-16">
        ${csrfInput(ctx)}
        <label class="field">
          <span class="field-label">${t('bill.note')} <span class="muted small">(${t('auth.optional')})</span></span>
          <textarea class="input textarea" name="note" rows="3" maxlength="300" placeholder="${t('bill.notePh')}"></textarea>
        </label>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">${t('bill.send')}</button>
          <a class="btn btn-ghost" href="/billing">${t('bill.cancel')}</a>
        </div>
      </form>
    </div>
  </div>
</section>`;

  return page(ctx, {
    title: t('bill.upgradeTitle', { plan: proText.name }),
    description: t('bill.metaDesc'),
    body,
    active: 'billing',
    noindex: true,
    canonicalPath: '/billing/upgrade',
  });
}

export function codesImport(ctx, { used, limit, result = null }) {
  const t = ctx.t || makeT(ctx.locale);
  const reasons = {
    unsupported_type: t('imp.reason.unsupported'),
    bad_destination: t('imp.reason.badDestination'),
    plan_limit: t('imp.reason.planLimit'),
    too_many: t('imp.reason.tooMany'),
  };
  const grouped = {};
  for (const row of (result && result.skipped) || []) {
    grouped[row.reason] = (grouped[row.reason] || 0) + 1;
  }
  const resultBlock = !result ? '' : h`
    ${result.empty ? h`<div class="alert alert-err mt-16">${t('imp.empty')}</div>` : ''}
    ${!result.empty ? h`<div class="alert ${result.created.length ? 'alert-ok' : 'alert-warn'} mt-16">
      <p class="u-mb-3">${t('imp.done', { created: arNum(result.created.length), skipped: arNum(result.skipped.length) })}</p>
      ${result.created.length ? h`<ul class="small u-list">${result.created.slice(0, 20).map((row) => h`<li>${row.name} — <span dir="ltr">/r/${row.slug}</span></li>`)}</ul>` : ''}
      ${Object.keys(grouped).length ? h`<ul class="small u-list-tight">${Object.entries(grouped).map(([reason, count]) => h`<li>${t('imp.reasonLine', { count: arNum(count), reason: reasons[reason] || reason })}</li>`)}</ul>` : ''}
      ${result.created.length ? h`<p class="small mt-8"><a class="link-text" href="/app">${t('imp.backToCodes')}</a></p>` : ''}
    </div>` : ''}`;

  const body = h`
<section class="section section-tight">
  <div class="container narrow-md">
    <a class="back-link" href="/app">→ ${t('dash.title')}</a>
    <h1 class="page-title">${t('imp.title')}</h1>
    <p class="muted">${t('imp.lead', { used: arNum(used), limit: arNum(limit) })}</p>
    <div class="card mt-16">
      <h2 class="sub-title">${t('imp.howTitle')}</h2>
      <p class="muted small">${t('imp.how')}</p>
      <pre class="csv-sample" dir="ltr">name,destination
متجر التمور,https://example.com/dates
قائمة المطعم,https://example.com/menu</pre>
      <p class="muted small">${t('imp.linkOnly')}</p>
      <form method="post" action="/app/codes/import" class="form mt-16" enctype="multipart/form-data">
        ${csrfInput(ctx)}
        <label class="field">
          <span class="field-label">${t('imp.paste')}</span>
          <textarea class="input textarea" name="csv" rows="6" dir="ltr" placeholder="name,destination"></textarea>
        </label>
        <label class="field">
          <span class="field-label">${t('imp.file')}</span>
          <input class="input" type="file" name="csv" accept=".csv,text/csv">
        </label>
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">${t('imp.submit')}</button>
          <a class="btn btn-ghost" href="/app/codes/export.csv">${t('imp.export')}</a>
        </div>
      </form>
      ${resultBlock}
    </div>
  </div>
</section>`;

  return page(ctx, {
    title: t('imp.title'),
    description: t('imp.title'),
    body,
    active: 'app',
    noindex: true,
    canonicalPath: '/app/codes/import',
  });
}

export function appealPage(ctx, { slug = '', appeals = [], sent = false, error = '' }) {
  const t = ctx.t || makeT(ctx.locale);
  const en = ctx.locale === 'en';
  const rows = appeals.map((a) => h`<tr>
    <td dir="ltr">${a.ref}</td>
    <td dir="ltr">${a.slug || '—'}</td>
    <td>${a.status === 'open' ? (en ? 'Open' : 'قيد المراجعة') : (en ? 'Decided' : 'مبتوت')}</td>
    <td>${a.decision || '—'}</td>
    <td class="muted small">${arDateTime(a.created_at, ctx.locale)}</td>
  </tr>`);
  const body = h`
<section class="section section-tight">
  <div class="container narrow">
    <a class="back-link" href="/app">→ ${t('code.back')}</a>
    <h1 class="page-title">${en ? 'Appeal a moderation decision' : 'تظلّم على قرار إيقاف'}</h1>
    <p class="muted">${en
      ? 'Tell us what we should look at. A person reviews every appeal; the decision is recorded.'
      : 'قل لنا ما يجب أن ننظر إليه. يراجع التظلّم إنسان، والقرار يُسجَّل.'}</p>
    ${sent ? h`<p class="badge badge-ok">${en ? 'Appeal sent' : 'أُرسل التظلّم'}</p>` : ''}
    ${error === 'appeal_short' ? h`<p class="form-error">${en ? 'Write at least 10 characters.' : 'اكتب عشرة أحرف على الأقل.'}</p>` : ''}
    <form method="post" action="/appeal" class="card form-card">
      ${csrfInput(ctx)}
      <label class="field">
        <span class="field-label">${en ? 'Code slug' : 'معرّف الرمز'}</span>
        <input class="input" type="text" name="code" value="${slug}" dir="ltr" maxlength="60">
      </label>
      <label class="field">
        <span class="field-label">${en ? 'Your appeal' : 'نص التظلّم'}</span>
        <textarea class="input" name="message" rows="5" maxlength="2000" required></textarea>
      </label>
      <button class="btn btn-primary" type="submit">${en ? 'Send appeal' : 'أرسل التظلّم'}</button>
    </form>
    ${appeals.length ? h`<h2 class="section-title">${en ? 'Your appeals' : 'تظلّماتك'}</h2>
    <table class="table table-compact"><thead><tr>
      <th>${en ? 'Ref' : 'المرجع'}</th><th>${en ? 'Code' : 'الرمز'}</th><th>${en ? 'Status' : 'الحالة'}</th><th>${en ? 'Decision' : 'القرار'}</th><th>${en ? 'Sent' : 'أُرسل'}</th>
    </tr></thead><tbody>${rows}</tbody></table>` : ''}
  </div>
</section>`;
  return page(ctx, { title: en ? 'Appeal' : 'تظلّم', description: '', body, active: 'dashboard', noindex: true });
}

export function supportPage(ctx, { tickets = [], sent = false, error = '', subject = '', message = '' }) {
  const t = ctx.t || makeT(ctx.locale);
  const en = ctx.locale === 'en';
  const rows = tickets.map((x) => h`<article class="report-card">
    <header class="rc-head">
      <span class="rc-ref" dir="ltr">${x.ref}</span>
      <span class="muted small">${arDateTime(x.created_at, ctx.locale)}</span>
      <span class="rc-status">${x.status === 'open' ? (en ? 'Open' : 'قيد المراجعة') : (en ? 'Answered' : 'مُجاب')}</span>
    </header>
    <p class="rc-appeal-msg" dir="auto"><strong>${x.subject}</strong></p>
    ${x.reply ? h`<p class="rc-appeal-msg" dir="auto">${x.reply}</p>` : ''}
  </article>`);
  const body = h`
<section class="section section-tight">
  <div class="container narrow">
    <a class="back-link" href="/app">→ ${t('code.back')}</a>
    <h1 class="page-title">${en ? 'Support' : 'الدعم'}</h1>
    <p class="muted">${en
      ? 'Write to us about a code, a payment, or a moderation decision. We answer by email and here.'
      : 'اكتب لنا عن رمز أو دفعة أو قرار إدارة. نرد بالبريد وهنا في الصفحة.'}</p>
    ${sent ? h`<p class="badge badge-ok">${en ? 'Ticket sent' : 'أُرسلت التذكرة'}</p>` : ''}
    ${error ? h`<p class="form-error">${en ? 'Write at least 10 characters.' : 'اكتب عشرة أحرف على الأقل.'}</p>` : ''}
    <form method="post" action="/support" class="card form-card">
      ${csrfInput(ctx)}
      <label class="field">
        <span class="field-label">${en ? 'Subject' : 'الموضوع'}</span>
        <input class="input" type="text" name="subject" value="${subject}" maxlength="160" required>
      </label>
      <label class="field">
        <span class="field-label">${en ? 'Message' : 'الرسالة'}</span>
        <textarea class="input" name="message" rows="5" maxlength="4000" required>${message}</textarea>
      </label>
      <button class="btn btn-primary" type="submit">${en ? 'Send' : 'أرسل'}</button>
    </form>
    ${tickets.length ? h`<h2 class="sub-title">${en ? 'Your tickets' : 'تذاكرك'} (${arNum(tickets.length)})</h2>
    <div class="report-list">${rows}</div>` : ''}
  </div>
</section>`;
  return page(ctx, { title: en ? 'Support' : 'الدعم', description: '', body, active: 'dashboard', noindex: true });
}
