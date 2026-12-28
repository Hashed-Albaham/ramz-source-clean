import { makeT } from '../lib/i18n.js';
// لوحة الإدارة: المستخدمون، الرموز، المسحات، طلبات الترقية، صندوق البريد، والسجل.

import { h, raw, page, csrfInput, planBadge, statusBadge, arNum, arDate, arDateTime, deviceLabel } from '../lib/html.js';
import { PLANS, PLAN_ORDER, plan } from '../lib/config.js';
import { currentOrder } from '../lib/plans.js';
import { planText } from '../lib/i18n.js';
import { mailConfigured } from '../lib/mail.js';
import { getType, parseContent, summary } from '../lib/types.js';

const TABS = [
  ['/admin', 'overview'],
  ['/admin/users', 'users'],
  ['/admin/codes', 'codes'],
  ['/admin/scans', 'scans'],
  ['/admin/requests', 'requests'],
  ['/admin/reports', 'reports'],
  ['/admin/blocklist', 'blocklist'],
  ['/admin/outbox', 'outbox'],
  ['/admin/audit', 'audit'],
  ['/admin/content', 'content'],
  ['/admin/plans', 'plans'],
  ['/admin/settings', 'settings'],
];

export function tabs(ctx, active) {
  const t = ctx.t || makeT(ctx.locale);
  return h`<nav class="tabs" aria-label="${t('adm.adminNav')}">${TABS.map(([href, key]) => h`
    <a class="tab${active === key ? ' is-active' : ''}" href="${href}">${t(`adm.${key}`)}</a>`)}</nav>
<div class="tabs-select">
  <label class="field">
    <span class="field-label">${t('adm.section')}</span>
    <select class="input select" data-nav-select aria-label="${t('adm.adminNav')}">
      ${TABS.map(([href, key]) => h`<option value="${href}"${active === key ? ' selected' : ''}>${t(`adm.${key}`)}</option>`)}
    </select>
  </label>
</div>`;
}

function shell(ctx, { title, body, active }) {
  const t = ctx.t || makeT(ctx.locale);
  const content = h`
<section class="section section-tight">
  <div class="container">
    <div class="app-head">
      <div>
        <h1 class="page-title">${t('adm.admin')}</h1>
        <p class="muted">${title}</p>
      </div>
      <a class="btn btn-ghost btn-sm" href="/app">→ ${t('adm.backDash')}</a>
    </div>
    ${tabs(ctx, active)}
    ${body}
  </div>
</section>`;
  return page(ctx, { title: t('adm.admin'), description: t('adm.metaDesc'), body: content, active: 'admin', noindex: true });
}

export function adminShell(ctx, options) {
  const t = ctx.t || makeT(ctx.locale);
  return shell(ctx, options);
}

export function overview(ctx, { stats, recentUsers, pending }) {
  const t = ctx.t || makeT(ctx.locale);
  const requestRows = pending.map((row) => h`<tr>
  <td data-label="${t('adm.user')}">${row.user_email}</td>
  <td data-label="${t('adm.plan')}">${planText(t, row.plan).name}</td>
  <td data-label="${t('adm.note')}" class="muted small">${(row.note || '—').slice(0, 60)}</td>
  <td data-label="${t('adm.date')}" class="muted small">${arDateTime(row.created_at, ctx.locale)}</td>
  <td data-label="${t('adm.action')}"><form method="post" action="/admin/requests/${row.id}/approve" class="inline-form">${csrfInput(ctx)}<button class="btn btn-primary btn-sm" type="submit">${t('adm.approve')}</button></form></td>
</tr>`);

  const body = h`
<div class="stat-grid stat-grid-4">
  <div class="card stat"><div class="stat-label">${t('adm.users')}</div><div class="stat-value">${arNum(stats.users)}</div></div>
  <div class="card stat"><div class="stat-label">${t('adm.codes')}</div><div class="stat-value">${arNum(stats.codes)}</div></div>
  <div class="card stat"><div class="stat-label">${t('adm.scansToday')}</div><div class="stat-value">${arNum(stats.scansToday)}</div></div>
  <div class="card stat"><div class="stat-label">${t('adm.scansTotal')}</div><div class="stat-value">${arNum(stats.scansTotal)}</div></div>
</div>

${stats.openReports
  ? h`<div class="alert alert-err">${t('adm.openReports', { n: arNum(stats.openReports) })} — <a href="/admin/reports">${t('adm.openQueue')}</a></div>`
  : ''}

<h2 class="sub-title">${t('adm.pendingRequests')}</h2>
${requestRows.length
  ? h`<div class="table-wrap"><table class="table table-compact">
      <thead><tr><th scope="col">${t('adm.user')}</th><th scope="col">${t('adm.plan')}</th><th scope="col">${t('adm.note')}</th><th scope="col">${t('adm.date')}</th><th scope="col">${t('adm.action')}</th></tr></thead>
      <tbody>${requestRows}</tbody></table></div>`
  : h`<p class="muted small">${t('adm.noPending')}</p>`}

<h2 class="sub-title">${t('adm.recentUsers')}</h2>
<div class="table-wrap"><table class="table table-compact">
  <thead><tr><th scope="col">${t('adm.email')}</th><th scope="col">${t('adm.plan')}</th><th scope="col">${t('adm.codes')}</th><th scope="col">${t('adm.status')}</th><th scope="col">${t('adm.joined')}</th></tr></thead>
  <tbody>${recentUsers.map((user) => h`<tr>
    <td data-label="${t('adm.email')}">${user.email}</td>
    <td data-label="${t('adm.plan')}">${planBadge(user.plan, planText(t, user.plan).name)}</td>
    <td data-label="${t('adm.codes')}" class="num">${arNum(user.code_count)}</td>
    <td data-label="${t('adm.status')}">${statusBadge(user.status)}</td>
    <td data-label="${t('adm.joined')}" class="muted small">${arDate(user.created_at, ctx.locale)}</td>
  </tr>`)}</tbody>
</table></div>`;

  return shell(ctx, { title: t('adm.overviewTitle'), body, active: 'overview' });
}

export function users(ctx, { rows, search, trialDays = 1 }) {
  const t = ctx.t || makeT(ctx.locale);
  const bodyRows = rows.map((user) => {
    const options = currentOrder({ activeOnly: false })
      .map((key) => `<option value="${key}"${user.plan === key ? ' selected' : ''}>${plan(key).name}</option>`)
      .join('');
    const nextAction = user.status === 'suspended' ? 'activate' : 'suspend';
    const actionLabel = nextAction === 'activate' ? t('adm.activate') : t('adm.suspend');
    return h`<tr>
  <td data-label="${t('adm.user')}"><div class="strong">${user.email}</div><div class="muted small">${user.display_name || '—'}</div></td>
  <td data-label="${t('adm.plan')}">${planBadge(user.plan, planText(t, user.plan).name)}${
    user.trial_ends_at ? raw(` <span class="badge badge-warn">${t('adm.trialUntil', { date: arDate(user.trial_ends_at, ctx.locale) })}</span>`) : ''
  }</td>
  <td data-label="${t('adm.codes')}" class="num">${arNum(user.code_count)}</td>
  <td data-label="${t('adm.status')}">${statusBadge(user.status)}${
    user.scan_flagged_at ? raw(` <span class="badge badge-warn">${t('adm.scanCapHit')}</span>`) : ''
  }</td>
  <td data-label="${t('adm.joined')}" class="muted small">${arDate(user.created_at, ctx.locale)}</td>
  <td data-label="${t('adm.actions')}" class="cell-actions">
    <form method="post" action="/admin/users/${user.id}/plan" class="inline-form">
      ${csrfInput(ctx)}
      <select class="input select select-sm" name="plan" aria-label="${t('adm.planFor', { email: user.email })}">${raw(options)}</select>
      <button class="btn btn-ghost btn-sm" type="submit">${t('adm.save')}</button>
    </form>
    ${nextAction === 'activate'
      ? h`<form method="post" action="/admin/users/${user.id}/status" class="inline-form">
      ${csrfInput(ctx)}<input type="hidden" name="action" value="activate">
      <button class="btn btn-ghost btn-sm" type="submit">${actionLabel}</button>
    </form>`
      : h`<a class="btn btn-ghost btn-sm" href="/admin/users/${user.id}">${t('adm.accountPage')}</a>`}
    <form method="post" action="/admin/users/${user.id}/reset" class="inline-form" data-confirm="إنشاء رابط إعادة تعيين كلمة المرور لهذا المستخدم؟">
      ${csrfInput(ctx)}<button class="btn btn-ghost btn-sm" type="submit">${t('adm.resetLink')}</button>
    </form>
    ${user.plan === 'free' && !user.trial_used_at ? h`<form method="post" action="/admin/users/${user.id}/trial" class="inline-form" data-confirm="${t('adm.trialConfirm', { days: String(trialDays) })}">
      ${csrfInput(ctx)}
      <label class="inline-label"><span class="muted small">${t('adm.trialDays')}</span>
      <input class="input input-sm trial-days" type="number" name="days" min="1" max="30" step="1" value="${trialDays}"></label>
      <button class="btn btn-ghost btn-sm" type="submit">${t('adm.trialStart')}</button>
    </form>` : (user.plan === 'free' && user.trial_used_at ? raw(`<span class="badge badge-free">${t('adm.trialUsed')}</span>`) : '')}
  </td>
</tr>`;
  });

  const body = h`
<form class="search-form" method="get" action="/admin/users">
  <input class="input" type="search" name="q" value="${search}" placeholder="${t('adm.searchPh')}" aria-label="${t('adm.searchPh')}">
  <button class="btn btn-outline" type="submit">${t('adm.search')}</button>
</form>
<div class="table-wrap">
  <table class="table">
    <thead><tr><th scope="col">${t('adm.user')}</th><th scope="col">${t('adm.plan')}</th><th scope="col" class="num">${t('adm.codes')}</th>
    <th scope="col">${t('adm.status')}</th><th scope="col">${t('adm.joined')}</th><th scope="col">${t('adm.actions')}</th></tr></thead>
    <tbody>${bodyRows.length ? bodyRows : raw(`<tr><td data-label="${t('adm.user')}" colspan="6" class="muted">${t('adm.noResults')}</td></tr>`)}</tbody>
  </table>
</div>`;

  return shell(ctx, { title: `المستخدمون (${arNum(rows.length)})`, body, active: 'users' });
}

export function codes(ctx, { rows }) {
  const t = ctx.t || makeT(ctx.locale);
  const bodyRows = rows.map((row) => h`<tr>
  <td data-label="${t('adm.name')}"><a class="strong-link" href="/app/codes/${row.id}">${row.name}</a></td>
  <td data-label="${t('adm.type')}">${(getType(row.type) || getType('link')).name}</td>
  <td data-label="${t('adm.owner')}" class="muted small">${row.owner_email}</td>
  <td data-label="${t('adm.content')}" class="muted small" dir="auto">${row.type === 'link' ? row.destination : summary(row.type, parseContent(row.content), ctx.locale)}</td>
  <td data-label="${t('adm.scans')}" class="num">${arNum(row.scans_total)}</td>
  <td data-label="${t('adm.status')}">${row.enforce_action_id
    ? raw(`<span class="badge badge-warn">${t('adm.locked')}</span>${row.enforce_ref ? ` <span class="muted small" dir="ltr">${row.enforce_ref}</span>` : ''}`)
    : (row.is_active ? raw(`<span class="badge badge-ok">${t('adm.live')}</span>`) : raw(`<span class="badge badge-warn">${t('adm.paused')}</span>`))}</td>
  <td data-label="${t('adm.created')}" class="muted small">${arDate(row.created_at, ctx.locale)}</td>
  <td data-label="${t('adm.actions')}" class="cell-actions">${row.enforce_action_id
    ? h`<form method="post" action="/admin/codes/${row.id}/unlock" class="inline-form" data-confirm="${t('adm.unlockConfirm')}">
        ${csrfInput(ctx)}
        <input class="input input-sm" type="text" name="reason" maxlength="300" required placeholder="${t('adm.unlockReason')}">
        <button class="btn btn-ghost btn-sm" type="submit">${t('adm.unlock')}</button>
      </form>`
    : raw('—')}</td>
</tr>`);

  const body = h`
<div class="table-wrap">
  <table class="table">
    <thead><tr><th scope="col">${t('adm.name')}</th><th scope="col">${t('adm.type')}</th><th scope="col">${t('adm.owner')}</th>
    <th scope="col">${t('adm.content')}</th><th scope="col" class="num">${t('adm.scans')}</th><th scope="col">${t('adm.status')}</th>
    <th scope="col">${t('adm.created')}</th><th scope="col">${t('adm.actions')}</th></tr></thead>
    <tbody>${bodyRows.length ? bodyRows : raw(`<tr><td data-label="${t('adm.name')}" colspan="8" class="muted">${t('adm.noCodes')}</td></tr>`)}</tbody>
  </table>
</div>`;

  return shell(ctx, { title: `كل الرموز (${arNum(rows.length)})`, body, active: 'codes' });
}

export function scans(ctx, { rows }) {
  const t = ctx.t || makeT(ctx.locale);
  // إحصاء مجمّع لكل رمز: الإجمالي، وآخر ٧ أيام. لا سطر لكل مسحة.
  const bodyRows = rows.map((row) => h`<tr>
  <td data-label="${t('adm.code')}"><a class="strong-link" href="/app/codes/${row.id}">${row.name}</a>
    <div class="muted small" dir="ltr">/r/${row.slug}</div></td>
  <td data-label="${t('adm.owner')}" class="muted small">${row.owner_email}</td>
  <td data-label="${t('adm.total')}" class="num">${arNum(row.total)}</td>
  <td data-label="${t('code.last7')}" class="num">${arNum(row.week)}</td>
</tr>`);

  const body = h`
<div class="table-wrap">
  <table class="table table-compact">
    <thead><tr><th scope="col">${t('adm.code')}</th><th scope="col">${t('adm.owner')}</th>
    <th scope="col" class="num">${t('adm.total')}</th><th scope="col" class="num">${t('code.last7')}</th></tr></thead>
    <tbody>${bodyRows.length ? bodyRows : raw(`<tr><td data-label="${t('adm.code')}" colspan="4" class="muted">${t('adm.noScans')}</td></tr>`)}</tbody>
  </table>
</div>`;

  return shell(ctx, { title: t('adm.scanTotals'), body, active: 'scans' });
}

export function requests(ctx, { rows }) {
  const t = ctx.t || makeT(ctx.locale);
  const bodyRows = rows.map((row) => h`<tr>
  <td data-label="${t('adm.user')}">${row.user_email}</td>
  <td data-label="${t('adm.plan')}">${planText(t, row.plan).name}</td>
  <td data-label="${t('adm.noteShort')}" class="muted small">${(row.note || '—').slice(0, 80)}</td>
  <td data-label="${t('adm.date')}" class="muted small">${arDateTime(row.created_at, ctx.locale)}</td>
  <td data-label="${t('adm.status')}">${row.status === 'pending'
    ? raw('<span class="badge badge-warn">قيد المراجعة</span>')
    : raw(`<span class="badge badge-ok">${t('adm.handled')}</span>`)}</td>
  <td data-label="${t('adm.action')}" class="cell-actions">${row.status === 'pending' ? h`
    <form method="post" action="/admin/requests/${row.id}/approve" class="inline-form">${csrfInput(ctx)}<button class="btn btn-primary btn-sm" type="submit">موافقة وتفعيل</button></form>
    <form method="post" action="/admin/requests/${row.id}/reject" class="inline-form">${csrfInput(ctx)}<button class="btn btn-ghost btn-sm" type="submit">رفض</button></form>` : ''}</td>
</tr>`);

  const body = h`
<div class="table-wrap">
  <table class="table">
    <thead><tr><th scope="col">${t('adm.user')}</th><th scope="col">${t('adm.plan')}</th><th scope="col">${t('adm.noteShort')}</th>
    <th scope="col">${t('adm.date')}</th><th scope="col">${t('adm.status')}</th><th scope="col">${t('adm.action')}</th></tr></thead>
    <tbody>${bodyRows.length ? bodyRows : raw(`<tr><td data-label="${t('adm.user')}" colspan="6" class="muted">${t('adm.noRequests')}</td></tr>`)}</tbody>
  </table>
</div>
<p class="muted small mt-16">${t('adm.approveNote')}</p>`;

  return shell(ctx, { title: t('adm.requests'), body, active: 'requests' });
}

export function outbox(ctx, { rows }) {
  const t = ctx.t || makeT(ctx.locale);
  const body = h`
<div class="alert alert-info">
  ${mailConfigured(ctx.env || {}) ? '' : t('adm.outboxNote')}
</div>
${rows.length ? rows.map((row) => h`
<details class="outbox-item">
  <summary><span class="strong">${row.to_email}</span> <span class="muted small">${row.subject}</span>
  <span class="muted small outbox-time">${arDateTime(row.created_at, ctx.locale)}</span></summary>
  <pre class="code-block">${row.body}</pre>
</details>`) : h`<p class="muted small">${t('adm.emptyOutbox')}</p>`}`;

  return shell(ctx, { title: t('adm.outbox'), body, active: 'outbox' });
}

export function auditLog(ctx, { rows, action = '' }) {
  const t = ctx.t || makeT(ctx.locale);
  const bodyRows = rows.map((row) => h`<tr>
  <td data-label="${t('adm.time')}" class="muted small">${arDateTime(row.created_at, ctx.locale)}</td>
  <td data-label="${t('adm.actor')}">${row.actor_email || '—'}</td>
  <td data-label="الإجراء">${row.action}</td>
  <td data-label="${t('adm.target')}" class="muted small">${row.target || '—'}</td>
  <td data-label="${t('adm.details')}" class="muted small">${row.detail || '—'}</td>
</tr>`);

  const L = (ar, en) => (ctx.locale === 'en' ? en : ar);
  const exportHref = `/admin/audit/export.csv${action ? `?action=${encodeURIComponent(action)}` : ''}`;
  const body = h`
<form method="get" action="/admin/audit" class="inline-form u-mb-12">
  <label class="field u-w-280">
    <span class="field-label">${L('الإجراء', 'Action')}</span>
    <input class="input" name="action" value="${action}" placeholder="${L('مثال: plan_saved', 'e.g. plan_saved')}" dir="ltr">
  </label>
  <button class="btn btn-primary btn-sm" type="submit">${L('صفِّ', 'Filter')}</button>
  <a class="btn btn-ghost btn-sm" href="${exportHref}">${L('تصدير CSV', 'Export CSV')}</a>
</form>
${action ? h`<p class="muted small">${L('مفلتر على', 'Filtered to')}: <span dir="ltr">${action}</span> — ${rows.length} ${L('سطراً', 'rows')}</p>` : ''}
<div class="table-wrap">
  <table class="table table-compact">
    <thead><tr><th scope="col">${t('adm.time')}</th><th scope="col">${t('adm.actor')}</th><th scope="col">الإجراء</th>
    <th scope="col">${t('adm.target')}</th><th scope="col">${t('adm.details')}</th></tr></thead>
    <tbody>${bodyRows.length ? bodyRows : raw(`<tr><td data-label="${t('adm.time')}" colspan="5" class="muted">${t('adm.noLogs')}</td></tr>`)}</tbody>
  </table>
</div>`;

  return shell(ctx, { title: t('adm.auditTitle'), body, active: 'audit' });
}

// ---------------------------------------------------------------- الإعدادات
//
// أول صفحة تُمكّن المشغّل من تغيير منتجه بلا كود. لذلك: كل حقل يُحفظ ويُقرأ
// بالقيمة نفسها، والحفظ الفارغ لا يمحو قيمة قائمة، والمسح فعل صريح بزرّه.
// وكل تغيير يكتب سطر تدقيق باسم المفتاح وقيمته القديمة والجديدة.

export function settings(ctx, { values, lastAudit, effective }) {
  const t = ctx.t || makeT(ctx.locale);
  const en = ctx.lang === 'en';
  const L = (ar, english) => (en ? english : ar);
  const on = (key) => (values[key] === '1' ? true : false);
  const field = (name, label, hint, value, type = 'text') => h`
    <label class="field">
      <span class="field-label">${label}</span>
      <input class="input" type="${type}" name="${name}" value="${value || ''}" dir="${type === 'url' ? 'ltr' : 'auto'}" />
      ${hint ? h`<span class="hint">${hint}</span>` : ''}
    </label>`;
  const toggle = (name, label, hint, checked) => h`
    <label class="field field-inline">
      <input type="checkbox" name="${name}" value="1"${checked ? ' checked' : ''} />
      <span class="field-label">${label}</span>
      ${hint ? h`<span class="hint">${hint}</span>` : ''}
    </label>`;
  const auditLine = (key) => {
    const row = lastAudit[key];
    if (!row) return h`<span class="hint">${L('لم يُغيَّر منذ إنشاء النسخة.', 'Never changed in this release.')}</span>`;
    return h`<span class="hint">${L('آخر تغيير:', 'Last change:')} ${arDateTime(row.created_at, ctx.locale)} — ${row.actor_email || row.actor || '-'} — ${row.action}</span>`;
  };
  const body = h`
<div class="alert alert-info">
  <strong>${L('حالة المنتج الآن:', 'What the product is doing now:')}</strong>
  ${effective.signupOpen ? L('التسجيل مفتوح', 'registration open') : L('التسجيل مغلق', 'registration closed')}
  · ${effective.googleOn
    ? L('دخول جوجل يعمل', 'Google sign-in on')
    : (effective.googleSwitchOn
      ? L('دخول جوجل مفتوح بلا معرّف عميل، فلا يظهر الزر', 'Google switch on, no client id, so no button shows')
      : L('دخول جوجل متوقف', 'Google sign-in off'))}
  · ${effective.paymentsOn ? L('الدفع مفتوح', 'payments on') : L('الدفع متوقف', 'payments off')}
  ${effective.contactUrl
    ? h` · ${L('مسار التواصل:', 'contact path:')} <a href="${effective.contactUrl}" rel="noopener">${effective.contactLabel}</a>`
    : h` · ${L('لا مسار تواصل: تُعرض صيغة التسجيل المغلق وحدها', 'no contact path: the plain closed-registration text is shown')}`}
</div>

<form method="post" action="/admin/settings" class="form card">
  ${csrfInput(ctx)}
  <h2 class="sub-title">${L('التسجيل والدخول', 'Registration and sign-in')}</h2>
  ${toggle('signup_open', L('التسجيل مفتوح', 'Registration open'), L('إغلاقه يمنع إنشاء حساب جديد، ولا يمسّ الحسابات القائمة.', 'Closing it blocks new accounts and touches no existing account.'), effective.signupOpen)}
  ${auditLine('signup_enabled')}
  ${toggle('google_signin', L('دخول جوجل', 'Google sign-in'), L('مفتاح يعمل فوق وجود معرّف العميل: إن كان متوقفاً فلا دخول بجوجل ولو وُجد المعرّف.', 'This switch sits above the client id: off means no Google sign-in even when the id exists.'), effective.googleOn)}
  ${auditLine('google_signin_enabled')}
  ${effective.googleConfigured ? '' : h`<p class="small muted">${L('لا يوجد معرّف عميل جوجل في هذه النسخة، فالمفتاح لا يُظهر الزر للعميل.', 'No Google client id exists in this build, so the switch cannot show the button to a customer.')}</p>`}

  <h2 class="sub-title">${L('الدفع', 'Payments')}</h2>
  ${toggle('payments', L('الدفع مفتوح', 'Payments on'), L('مطفأ: لا صفحة تعرض دفعاً بالبطاقة. الطريق هو رابط التواصل أدناه.', 'Off: no page offers card payment. The path is the contact link below.'), effective.paymentsOn)}
  ${auditLine('payments_enabled')}
  <p class="small muted">${L('بيانات المزوّد أدناه تُحفظ ولا يقرأها شيء بعد. أُضيفت لتُملأ عند وصل مزوّد، وليست مفتاحاً يعمل الآن.', 'The provider fields below are stored and nothing reads them yet. They exist to be filled in when a provider arrives; they are not a working switch.')}</p>
  ${field('pay_provider', L('اسم المزوّد', 'Provider name'), '', values.pay_provider)}
  ${field('pay_mode', L('الوضع (test أو live)', 'Mode (test or live)'), '', values.pay_mode)}
  ${field('pay_public_key', L('المعرّف العام', 'Public key id'), '', values.pay_public_key)}
  ${field('pay_checkout_url', L('رابط الدفع', 'Checkout URL'), '', values.pay_checkout_url, 'url')}

  <h2 class="sub-title">${L('مسار التواصل', 'Contact path')}</h2>
  ${field('contact_url', L('الرابط', 'URL'), L('واتساب أو بريد أو نموذج أو أي صفحة. اتركه كما هو ليبقى، أو امسحه بالزر أدناه.', 'WhatsApp, mail, a form or any page. Leave it as it is to keep it, or clear it with the button below.'), values.contact_url, 'url')}
  ${auditLine('contact_url')}
  ${field('contact_label_ar', L('التسمية بالعربية', 'Arabic label'), '', values.contact_label_ar)}
  ${field('contact_label_en', L('التسمية بالإنجليزية', 'English label'), '', values.contact_label_en)}

  <h2 class="sub-title">${L('صفحة التحذير', 'Warning page')}</h2>
  ${toggle('interstitial', L('صفحة تحذير قبل الوجهة', 'Warning page before the destination'), '', on('interstitial_enabled'))}
  <p class="hint">${L(
    'تُعرض بعد بلاغين معلّقين على الرمز نفسه، لا على كل رمز جديد. والرمز بلا بلاغات يتحوّل مباشرة إلى وجهته ولو كان المفتاح مفعّلاً.',
    'Shown after two pending reports on that same code, not for every new code. A code with no reports redirects straight to its destination even when this is on.',
  )}</p>
  ${auditLine('interstitial_enabled')}

  <div class="form-actions">
    <button class="btn btn-primary" type="submit">${L('حفظ الإعدادات', 'Save settings')}</button>
  </div>
</form>

<form method="post" action="/admin/settings" class="form card mt-24">
  ${csrfInput(ctx)}
  <input type="hidden" name="action" value="clear_contact" />
  <h2 class="sub-title">${L('مسح رابط التواصل', 'Clear the contact path')}</h2>
  <p class="small muted">${L('هذا الفعل وحده يمحو الرابط. بعده تعود الصفحات إلى نص التسجيل المغلق بلا رابط.', 'This is the only action that erases the link. After it, the pages fall back to the plain closed-registration text.')}</p>
  <div class="form-actions">
    <button class="btn btn-danger-ghost" type="submit">${L('امسح رابط التواصل', 'Clear the contact link')}</button>
  </div>
</form>`;
  return adminShell(ctx, { title: L('إعدادات المنتج', 'Product settings'), body, active: 'settings' });
}

export function maintenancePage(ctx, { last = null }) {
  const t = ctx.t || makeT(ctx.locale);
  const L = (ar, en) => (ctx.locale === 'en' ? en : ar);
  const body = h`
<h1 class="page-title">${L('الصيانة', 'Maintenance')}</h1>
<p class="muted">${L(
    'الصيانة تعمل تلقائياً مرة كل يوم. هذا الزر يشغّلها الآن بيدك ويُعيد ملخصاً بما حُذف وما رُحّل.',
    'Maintenance runs once a day on its own. This button runs it now and returns a summary of what was pruned and rolled up.',
  )}</p>
<div class="panel">
  <h2 class="sub-title">${L('آخر تشغيل', 'Last run')}</h2>
  ${last ? h`<p class="muted small">${arDateTime(last.created_at, ctx.locale)} — ${last.detail || ''}</p>`
    : h`<p class="muted small">${L('لا تشغيل مسجَّل بعد.', 'No run recorded yet.')}</p>`}
  <form method="post" action="/admin/maintenance/run">
    ${csrfInput(ctx)}
    <button class="btn btn-primary" type="submit">${L('شغّل الصيانة الآن', 'Run maintenance now')}</button>
  </form>
</div>`;
  return shell(ctx, { title: t('adm.maintenance') || L('الصيانة', 'Maintenance'), body, active: 'maintenance' });
}

export function adminUserAccount(ctx, { user, codes = [], typed = '' }) {
  const t = ctx.t || makeT(ctx.locale);
  const suspended = user.status === 'suspended';
  const body = h`
<section class="section section-tight">
  <div class="container narrow">
    <a class="back-link" href="/admin/users">→ ${t('adm.users')}</a>
    <h1 class="page-title">${user.email}</h1>
    <p class="muted">${user.display_name || '—'} · ${planText(t, user.plan).name} · ${statusBadge(user.status)}</p>
    <div class="card">
      <p class="muted small">${t('adm.codesCount', { n: arNum(codes.length) })}</p>
      <ul class="plain-list">
        ${codes.slice(0, 12).map((c) => h`<li><span dir="ltr">${c.slug}</span> — ${c.name} ${c.is_active ? h`<span class="badge badge-ok">${t('adm.active')}</span>` : h`<span class="badge badge-warn">${t('adm.paused')}</span>`}</li>`)}
      </ul>
    </div>
    <div class="card danger-zone">
      <h2 class="sub-title">${t('adm.suspendTitle')}</h2>
      <p class="muted small">${t('adm.suspendWhy')}</p>
      ${suspended
        ? h`<form method="post" action="/admin/users/${user.id}/status">
        ${csrfInput(ctx)}<input type="hidden" name="action" value="activate">
        <button class="btn btn-primary" type="submit">${t('adm.activate')}</button>
      </form>`
        : h`<form method="post" action="/admin/users/${user.id}/status">
        ${csrfInput(ctx)}
        <input type="hidden" name="action" value="suspend">
        <label class="field">
          <span class="field-label">${t('adm.suspendConfirm')}</span>
          <input class="input" type="text" name="confirm_email" dir="ltr" autocomplete="off" placeholder="${user.email}">
        </label>
        <button class="btn btn-danger" type="submit">${t('adm.suspend')}</button>
      </form>`}
    </div>
  </div>
</section>`;
  return shell(ctx, { title: user.email, body, active: 'users' });
}

export function adminQuote(ctx, { plans = [], config = null, saved = false, error = '' }) {
  const t = ctx.t || makeT(ctx.locale);
  const en = ctx.locale === 'en';
  // الأبعاد التي يبيعها المنتج فعلاً. كانت الصفحة تسعّر المساحة والمقاعد
  // والدومينات — مزايا لا وجود لها في الخطط ولا في الفاتورة، فسعر بلا منتج.
  const ITEM_LABELS = {
    codes: en ? 'Codes' : 'الرموز',
    items: en ? 'Items' : 'الأصناف',
    photos: en ? 'Photos' : 'الصور',
    scans: en ? 'Scans / month' : 'المسحات شهرياً',
    analyticsDays: en ? 'Analytics (days)' : 'مدة التحليلات (يوم)',
  };
  const paid = plans.filter((p) => p.key !== 'free');
  const rows = paid.map((plan) => h`<tr>
    <td class="strong col-plan">${plan.name_ar || plan.key}</td>
    ${Object.keys(ITEM_LABELS).map((key) => {
      const entry = (config && config[plan.key] && config[plan.key][key]) || {};
      return h`<td>
        <input class="input input-sm" type="number" step="any" name="limit_${plan.key}_${key}" value="${entry.limit ?? ''}" placeholder="—" aria-label="limit">
        <input class="input input-sm" type="number" step="any" name="rate_${plan.key}_${key}" value="${entry.rate ?? ''}" placeholder="—" aria-label="rate">
      </td>`;
    })}
  </tr>`);
  const body = h`
<section class="section section-tight">
  <div class="container">
    <h1 class="page-title">${en ? 'Pricing rates' : 'معدلات التسعير'}</h1>
    <p class="muted">${en
      ? 'Leave a field empty to keep the derived value. A limit of -1 means unlimited. Rates are in dollars per unit per month.'
      : 'اترك الحقل فارغاً ليُستخدم المشتق. الحد -1 يعني بلا حد. المعدل بالدولار للوحدة شهرياً.'}</p>
    ${saved ? h`<p class="badge badge-ok">${en ? 'Saved' : 'حُفظت'}</p>` : ''}
    ${error ? h`<p class="form-error">${en ? 'Numbers only; limits are integers or -1.' : 'أرقام فقط؛ الحدود أعداد صحيحة أو -1.'}</p>` : ''}
    <form method="post" action="/admin/quote" class="card">
      ${csrfInput(ctx)}
      <div class="table-wrap"><table class="table table-compact">
        <thead><tr><th class="col-plan">${en ? 'Plan' : 'الخطة'}</th>${Object.values(ITEM_LABELS).map((label) => h`<th>${label}</th>`)}</tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="muted small">${en ? 'Each cell: limit above, overage rate below.' : 'كل خلية: الحد أعلاه، ومعدل التجاوز أسفله.'}</p>
      <button class="btn btn-primary" type="submit">${en ? 'Save' : 'احفظ'}</button>
    </form>
  </div>
</section>`;
  return shell(ctx, { title: en ? 'Pricing rates' : 'معدلات التسعير', body, active: 'settings' });
}
