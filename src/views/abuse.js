// صفحات البلاغات: النموذج العام، إيصال البلاغ، صفحة التحذير قبل التحويل،
// صفحة الحجب، وطابور البلاغات وقائمة الحجب في الإدارة.

import { h, raw, page, csrfInput, arDate, arDateTime, arNum, esc } from '../lib/html.js';
import { LEGAL, SITE } from '../lib/config.js';
import { countText, makeT } from '../lib/i18n.js';
import { REPORT_CATEGORIES, categoryLabel, REPORT_STATUS, reportStatusLabel, BLOCK_KINDS, blockKindLabel, hostOf } from '../lib/abuse.js';

function alertBlock(message) {
  return message ? h`<div class="alert alert-err" role="alert">${message}</div>` : '';
}

// ---------------------------------------------------------------- النموذج العام

export function reportForm(ctx, { slug = '', values = {}, error = '', done = false } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  const categoryOptions = REPORT_CATEGORIES.map(([key]) => {
    const selected = (values.category || 'phishing') === key ? ' selected' : '';
    return raw(`<option value="${key}"${selected}>${t(`ab.cat.${key}`)}</option>`);
  });
  const aupLink = `<a href="/acceptable-use">${t('footer.aup')}</a>`;
  const abuseMail = `<a href="mailto:${esc(LEGAL.abuseEmail || 'abuse@ramz.page')}" dir="ltr">${esc(LEGAL.abuseEmail || 'abuse@ramz.page')}</a>`;

  const body = h`
<section class="section">
  <div class="container narrow">
    <h1 class="page-title">${t('ab.title')}</h1>
    <p class="muted">${t('ab.lead', { site: t('brand.name') })}</p>
    <p class="muted small">${raw(t('ab.operator', { email: abuseMail }))}</p>
    ${alertBlock(error)}

    <div class="card report-card">
      <form method="post" action="/abuse" class="form">
        ${csrfInput(ctx)}
        <label class="field">
          <span class="field-label">${t('ab.slugLabel')}</span>
          <input class="input" type="text" name="slug" value="${slug}" maxlength="200" required
                 placeholder="https://ramz.page/r/abc123" dir="ltr" autocomplete="off">
          <span class="hint">${t('ab.slugHint')}</span>
        </label>
        <label class="field">
          <span class="field-label">${t('ab.category')}</span>
          <select class="input select" name="category">${categoryOptions}</select>
        </label>
        <label class="field">
          <span class="field-label">${t('ab.details')} <span class="muted small">(${t('auth.optional')})</span></span>
          <textarea class="input textarea" name="description" rows="5" maxlength="1000"
                    placeholder="${t('ab.detailsPh')}">${values.description || ''}</textarea>
        </label>
        <label class="field">
          <span class="field-label">${t('ab.emailLabel')} <span class="muted small">(${t('auth.optional')})</span></span>
          <input class="input" type="email" name="email" value="${values.email || ''}" maxlength="200" autocomplete="email">
          <span class="hint">${t('ab.emailHint')}</span>
        </label>
        <button class="btn btn-primary btn-block" type="submit">${t('ab.submit')}</button>
      </form>
    </div>

    <h2 class="sub-title">${t('ab.after')}</h2>
    <ol class="plain-list">
      <li>${t('ab.after1')}</li>
      <li>${t('ab.after2')}</li>
      <li>${t('ab.after3')}</li>
      <li>${t('ab.after4')}</li>
    </ol>
    <p class="muted small">${t('ab.afterNote')}</p>

    <div class="note">
      <h2 class="note-title">${t('ab.ownerTitle')}</h2>
      <p class="muted">${raw(t('ab.ownerBody', { aup: aupLink }))}</p>
    </div>

    <div class="note">
      <h2 class="note-title">${t('ab.noReplyTitle')}</h2>
      <p class="muted small">${raw(t('ab.noReplyBody', { email: abuseMail }))}</p>
    </div>
  </div>
</section>`;

  return page(ctx, {
    title: t('ab.title'),
    description: t('ab.metaDesc', { site: t('brand.name') }),
    body,
    canonicalPath: '/abuse',
  });
}

export function reportReceipt(ctx, report) {
  const t = ctx.t || makeT(ctx.locale);
  const status = report.status === 'actioned' ? t('ab.st.actioned')
    : report.status === 'dismissed' ? t('ab.st.dismissed') : t('ab.reviewing');
  const body = h`
<section class="section">
  <div class="container narrow">
    <h1 class="page-title">${t('ab.receiptTitle')}</h1>
    <div class="card receipt-card">
      <p class="muted small">${t('ab.ref')}</p>
      <p class="receipt-ref" dir="ltr">${report.ref}</p>
      <dl class="pub-details">
        <div class="pub-row"><dt>${t('ab.date')}</dt><dd>${arDateTime(report.created_at, ctx.locale)}</dd></div>
        <div class="pub-row"><dt>${t('ab.type')}</dt><dd>${t(`ab.cat.${report.category}`)}</dd></div>
        <div class="pub-row"><dt>${t('ab.status')}</dt><dd>${status}</dd></div>
      </dl>
      <p class="muted">${t('ab.keep')}</p>
      <p class="mt-16"><a class="btn btn-outline" href="/abuse">${t('ab.another')}</a></p>
    </div>
  </div>
</section>`;
  return page(ctx, {
    title: t('ab.receiptTitle'),
    description: t('ab.receiptMetaDesc'),
    body,
    noindex: true,
    canonicalPath: `/abuse/ref/${report.ref}`,
  });
}

// ---------------------------------------------------------------- صفحة التحذير

export function interstitial(ctx, code) {
  const t = ctx.t || makeT(ctx.locale);
  const host = hostOf(code.destination) || code.destination;
  const shown = String(code.destination || '').slice(0, 300);
  const body = h`
<section class="section">
  <div class="container narrow">
    <div class="card warn-card">
      <p class="eyebrow">${t('ab.warnEyebrow')}</p>
      <h1 class="warn-title">${t('ab.warnTitle', { site: t('brand.name') })}</h1>
      <p class="muted">${t('ab.warnDest')}</p>
      <p class="warn-host" dir="ltr">${host}</p>
      <p class="warn-url" dir="ltr">${shown}</p>
      <div class="alert alert-info">
        ${t('ab.warnNote')}
      </div>
      <form method="post" action="/r/${code.slug}/continue" class="warn-actions">
        ${csrfInput(ctx)}
        <button class="btn btn-outline btn-lg btn-block" type="submit">${t('ab.warnContinue', { host })}</button>
      </form>
      <p class="mt-16"><a class="btn btn-outline btn-lg btn-block" href="/">${t('ab.cancel')}</a></p>
      <p class="center small muted mt-16"><a href="/abuse?slug=${code.slug}">${t('ab.reportLink')}</a></p>
    </div>
  </div>
</section>`;
  return page(ctx, {
    title: t('ab.warnMetaTitle'),
    description: t('ab.warnMetaDesc'),
    body,
    noindex: true,
    canonicalPath: `/r/${code.slug}`,
  });
}

export function blockedPage(ctx, slug) {
  const body = h`
<section class="section">
  <div class="container narrow center">
    <p class="error-code">410</p>
    <h1>هذا الرابط محجوب</h1>
    <p class="muted">أوقفنا هذا الرابط لأن وجهته مدرجة في قائمة الحجب، أو لأن الرمز أُوقف بعد بلاغ.</p>
    <p class="muted small">إن كنت صاحب الرمز ورأيت أن الحجب خطأ، أرسل استئنافاً من صفحة البلاغات واذكر المعرّف <span dir="ltr">${slug}</span>.</p>
    <p class="mt-24"><a class="btn btn-primary" href="/abuse?slug=${slug}">استئناف أو إبلاغ</a></p>
  </div>
</section>`;
  return page(ctx, { title: 'الرابط محجوب', description: 'الرابط محجوب.', body, noindex: true });
}

// ---------------------------------------------------------------- الإدارة: البلاغات

export function adminReports(ctx, { open, closed, appeals = [], tickets = [] }) {
  const t = ctx.t || makeT(ctx.locale);
  const L = (key) => t(`adm.r.${key}`);
  // بطاقة لكل بلاغ بدل صف في جدول بتسعة أعمدة: الجدول كان يفيض لأن عموداً
  // فيه استمارة قرار لا يستقيم على أي عرض. البطاقة بعرض الصفحة ولا تخرج عن الحافة.
  const short = (value) => {
    const raw = String(value || '—');
    return raw.length > 40 ? `${raw.slice(0, 40)}…` : raw;
  };
  const shortDest = (row) => short(hostOf(row.destination) || row.destination);
  const decideForm = (row) => h`<form method="post" action="/admin/reports/${row.id}/decide" class="report-decide">
      ${csrfInput(ctx)}
      ${row.code_id
        ? h`<select class="input input-sm" name="severity" aria-label="${L('severity')}">
        <option value="policy">${L('decPolicy')}</option>
        <option value="critical">${L('decCritical')}</option>
        <option value="commercial">${L('decCommercial')}</option>
        <option value="unfounded">${L('decUnfounded')}</option>
      </select>`
        : h`<input type="hidden" name="severity" value="unfounded">`}
      <input class="input input-sm" type="text" name="note" maxlength="200" placeholder="${L('decisionNote')}">
      <button class="btn btn-primary btn-sm" type="submit">${L('runDecision')}</button>
      <p class="decide-hint">${L('decideHint')}</p>
    </form>`;
  const openRows = open.map((row) => h`<article class="report-card">
  <header class="rc-head">
    <span class="rc-ref" dir="ltr">${row.ref}</span>
    <span class="muted small">${arDateTime(row.created_at, ctx.locale)}</span>
    <span class="rc-status">${reportStatusLabel(row.status, ctx.locale)}</span>
  </header>
  <dl class="rc-data">
    <div><dt>${L('reported')}</dt><dd>${row.code_id
      ? h`<a href="/p/${row.slug}" target="_blank" rel="noopener noreferrer" dir="ltr" title="${row.slug}">${short(row.slug)}</a>`
      : h`<span dir="ltr" title="${row.slug}">${short(row.slug)}</span>`}</dd></div>
    <div><dt>${L('owner')}</dt><dd dir="ltr">${row.owner_email || '—'}</dd></div>
    <div class="rc-dest"><dt>${L('destination')}</dt><dd dir="ltr" title="${row.destination || ''}">${shortDest(row)}</dd></div>
    <div><dt>${L('reporter')}</dt><dd dir="ltr">${row.reporter_email || '—'}</dd></div>
    <div><dt>${L('type')}</dt><dd>${categoryLabel(row.category, ctx.locale)}</dd></div>
  </dl>
  ${row.description
    ? h`<details class="rc-desc"><summary>${L('show')}</summary><p dir="auto">${row.description}</p></details>`
    : ''}
  <footer class="rc-foot">${decideForm(row)}</footer>
</article>`);
  const appealRows = appeals.map((a) => h`<article class="report-card appeal-card">
  <header class="rc-head">
    <span class="rc-ref" dir="ltr">${a.ref}</span>
    <span class="muted small">${arDateTime(a.created_at, ctx.locale)}</span>
    <span class="rc-status">${a.status === 'open' ? L('appealOpen') : (a.status === 'accepted' ? L('appealAccepted') : L('appealRejected'))}</span>
  </header>
  <dl class="rc-data">
    <div><dt>${L('reported')}</dt><dd dir="ltr">${a.slug || '—'}</dd></div>
    <div><dt>${L('owner')}</dt><dd dir="ltr">${a.user_email || '—'}</dd></div>
    <div><dt>${L('status')}</dt><dd>${a.code_active ? L('published') : L('paused')}</dd></div>
  </dl>
  <p class="rc-appeal-msg" dir="auto">${a.message || '—'}</p>
  ${a.decision ? h`<p class="muted small">${L('decision')}: ${a.decision}</p>` : ''}
  ${a.status === 'open'
    ? h`<footer class="rc-foot"><form method="post" action="/admin/appeals/${a.id}/decide" class="report-decide">
      ${csrfInput(ctx)}
      <input class="input input-sm" type="text" name="note" maxlength="300" placeholder="${L('decisionNote')}">
      <button class="btn btn-primary btn-sm" type="submit" name="action" value="accept">${L('appealAccept')}</button>
      <button class="btn btn-ghost btn-sm" type="submit" name="action" value="reject">${L('appealReject')}</button>
      <p class="decide-hint">${L('appealHint')}</p>
    </form></footer>`
    : ''}
</article>`);
  const closedRows = closed.map((row) => h`<tr>
  <td data-label="${L('ref')}" class="muted small nowrap" dir="ltr">${row.ref}</td>
  <td data-label="${L('time')}" class="muted small nowrap">${arDateTime(row.resolved_at || row.created_at, ctx.locale)}</td>
  <td data-label="${L('reported')}" class="muted small" dir="ltr">${row.slug}</td>
  <td data-label="${L('owner')}" class="muted small" dir="ltr">${row.owner_email || '—'}</td>
  <td data-label="${L('type')}">${categoryLabel(row.category, ctx.locale)}</td>
  <td data-label="${L('status')}">${reportStatusLabel(row.status, ctx.locale)}</td>
  <td data-label="${L('note')}" class="muted small" dir="auto">${row.resolution_note || '—'}</td>
</tr>`);

  const ticketRows = tickets.map((x) => h`<article class="report-card">
  <header class="rc-head">
    <span class="rc-ref" dir="ltr">${x.ref}</span>
    <span class="muted small">${arDateTime(x.created_at, ctx.locale)}</span>
    <span class="rc-status">${x.status === 'open' ? L('ticketOpen') : L('ticketAnswered')}</span>
  </header>
  <dl class="rc-data">
    <div><dt>${L('reporter')}</dt><dd dir="ltr">${x.user_email || x.email || '—'}</dd></div>
    <div><dt>${L('type')}</dt><dd>${x.subject}</dd></div>
  </dl>
  <p class="rc-appeal-msg" dir="auto">${x.message}</p>
  ${x.reply ? h`<p class="muted small">${L('ticketReply')}: ${x.reply}</p>` : ''}
  <footer class="rc-foot"><form method="post" action="/admin/tickets/${x.id}/reply" class="report-decide">
    ${csrfInput(ctx)}
    <input class="input input-sm" type="text" name="reply" maxlength="2000" placeholder="${L('ticketReplyPh')}">
    <button class="btn btn-primary btn-sm" type="submit">${L('ticketSend')}</button>
    <label class="decide-hint"><input type="checkbox" name="close" value="1"> ${L('ticketClose')}</label>
  </form></footer>
</article>`);
  const ticketSection = h`<h2 class="sub-title">${L('ticketsHeading')} (${arNum(tickets.length)})</h2>
  <div class="report-list">
    ${ticketRows.length ? ticketRows : h`<p class="muted">${L('noTickets')}</p>`}
  </div>`;
  const body = h`
<div class="alert alert-info">
  <strong>${L('noAutoTitle')}</strong> ${L('noAutoBody')}
</div>
<p class="muted small">
  <a href="/admin/reports/export.csv">${L('exportReports')}</a> ·
  <a href="/admin/audit/export.csv">${L('exportAudit')}</a>
  — ${L('exportWhy')}
</p>
<h2 class="sub-title">${L('openHeading')} (${arNum(open.length)})</h2>
<div class="table-wrap">
  <div class="report-list">
    ${openRows.length ? openRows : h`<p class="muted">${L('noOpen')}</p>`}
  </div>
</div>

  <h2 class="sub-title">${L('appealsHeading')} (${arNum(appeals.length)})</h2>
  <div class="report-list">
    ${appealRows.length ? appealRows : h`<p class="muted">${L('noAppeals')}</p>`}
  </div>

  ${ticketSection}


<h2 class="sub-title">${L('closedHeading')} (${arNum(closed.length)})</h2>
<div class="table-wrap">
  <table class="table table-compact">
    <thead><tr><th scope="col">${L('ref')}</th><th scope="col">${L('time')}</th><th scope="col">${L('reported')}</th>
    <th scope="col">${L('owner')}</th><th scope="col">${L('type')}</th><th scope="col">${L('status')}</th><th scope="col">${L('note')}</th></tr></thead>
    <tbody>${closedRows.length ? closedRows : h`<tr><td data-label="${L('ref')}" colspan="7" class="muted">${L('noClosed')}</td></tr>`}</tbody>
  </table>
</div>`;

  return { title: t('adm.r.title', { n: arNum(open.length) }), body, active: 'reports' };
}

// ---------------------------------------------------------------- الإدارة: قائمة الحجب

export function adminBlocklist(ctx, { rows, error = '', interstitialOn = false }) {
  const kindOptions = BLOCK_KINDS.map(([key, label]) => raw(`<option value="${key}">${label}</option>`));
  const bodyRows = rows.map((row) => h`<tr>
  <td data-label="النمط" dir="ltr">${row.pattern}</td>
  <td data-label="النوع" class="muted small">${blockKindLabel(row.kind)}</td>
  <td data-label="الملاحظة" class="muted small" dir="auto">${row.note || '—'}</td>
  <td data-label="أُضيف" class="muted small">${arDate(row.created_at)}</td>
  <td data-label="إجراء"><form method="post" action="/admin/blocklist/${row.id}/delete" class="inline-form" data-confirm="رفع الحجب عن هذا النمط؟">
    ${csrfInput(ctx)}<button class="btn btn-ghost btn-sm" type="submit">رفع الحجب</button></form></td>
</tr>`);

  const protection = h`
<div class="card report-card">
  <h2 class="sub-title">صفحة التحذير قبل التحويل</h2>
  <p class="muted small">حين تكون مفعّلة، يرى من يمسح رمزاً عليه بلاغان معلّقان أو أكثر صفحةً تسمّي المضيف قبل التحويل، ويضغط «متابعة» بنفسه. لا تحويل تلقائي ولا تجاوز بمعامل في العنوان. الشرط هو البلاغان المعلّقان على الرمز نفسه، لا كل رمز جديد: لا عمر الرمز ولا المضيف الجديد يعرضان الصفحة، ورمز بلا بلاغات ينتقل مباشرة.</p>
  <p><span class="badge ${interstitialOn ? 'badge-ok' : 'badge-warn'}">${interstitialOn ? 'مفعّلة' : 'متوقفة'}</span></p>
  <form method="post" action="/admin/protection" class="inline-form">
    ${csrfInput(ctx)}
    <input type="hidden" name="interstitial" value="${interstitialOn ? 'off' : 'on'}">
    <button class="btn ${interstitialOn ? 'btn-ghost' : 'btn-primary'} btn-sm" type="submit">${interstitialOn ? 'أوقف صفحة التحذير' : 'فعّل صفحة التحذير'}</button>
  </form>
</div>`;

  const body = h`
${alertBlock(error)}
${protection}
<p class="muted small">قائمة الحجب تُفحص عند إنشاء الرمز أو تعديله، وعند كل تحويل أو فتح صفحة مستضافة. لا شيء يُضاف إليها تلقائياً من بلاغ أو من قاعدة آلية: الإضافة قرارك أنت. الحجب بالمضيف يشمل نطاقاته الفرعية.</p>
<form method="post" action="/admin/blocklist" class="form form-inline">
  ${csrfInput(ctx)}
  <label class="field">
    <span class="field-label">النمط</span>
    <input class="input" type="text" name="pattern" maxlength="200" required dir="ltr" placeholder="bank-example.com أو https://bad.example/">
  </label>
  <label class="field">
    <span class="field-label">النوع</span>
    <select class="input select" name="kind">${kindOptions}</select>
  </label>
  <label class="field">
    <span class="field-label">ملاحظة</span>
    <input class="input" type="text" name="note" maxlength="300" placeholder="سبب الحجب أو رقم البلاغ">
  </label>
  <button class="btn btn-primary" type="submit">أضف إلى الحجب</button>
</form>

<div class="table-wrap">
  <table class="table table-compact">
    <thead><tr><th scope="col">النمط</th><th scope="col">النوع</th><th scope="col">الملاحظة</th>
    <th scope="col">أُضيف</th><th scope="col">إجراء</th></tr></thead>
    <tbody>${bodyRows.length ? bodyRows : raw('<tr><td data-label="النمط" colspan="5" class="muted">القائمة فارغة. حجب بلا مدخلات لا يمنع شيئاً، ولا ندّعي غير ذلك.</td></tr>')}</tbody>
  </table>
</div>`;

  return { title: `قائمة الحجب (${rows.length})`, body, active: 'blocklist' };
}
