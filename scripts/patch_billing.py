import re

# 1) codeForm: the type blurb came from the raw Arabic field, so English pages
#    showed Arabic copy.
p = 'src/views/app.js'
s = open(p).read()
old = '        <p class="muted">${info.blurb}</p>'
new = '        <p class="muted">${t(`type.${kind}.blurb`)}</p>'
assert old in s, 'blurb line missing'
s = s.replace(old, new, 1)

# 2) billing: a pro account needs a way out. With card payment off, the exit is a
#    request the operator processes, stated as such on the page.
old_block = """  const body = h`
<section class="section section-tight">
  <div class="container narrow-md">
    <h1 class="page-title">${t('bill.title')}</h1>"""
new_block = """  // لا اشتراك بلا مخرج: صاحب الخطة الاحترافية يرى هنا كيف ينتقل إلى المجانية.
  // الدفع بالبطاقة غير مُفعّل، فالخروج طلب يصل المشغّل ويُنفَّذ يدوياً، ويُقال ذلك.
  if (ctx.user.plan === 'pro') {
    upgrade = pendingRequest
      ? h`<div class="alert alert-info">
    <p style="margin:0 0 .3rem">${t('bill.cancelPending')}</p>
    ${pendingRequest.id ? h`<p class="small" style="margin:0">${t('bill.pendingRef', { ref: `PR-${pendingRequest.id}`, date: arDate(pendingRequest.created_at, ctx.locale) })}</p>` : ''}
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

  const body = h`
<section class="section section-tight">
  <div class="container narrow-md">
    <h1 class="page-title">${t('bill.title')}</h1>"""
assert old_block in s, 'billing body anchor missing'
s = s.replace(old_block, new_block, 1)
open(p, 'w').write(s)
print('codeForm blurb + billing exit wired')

# 3) i18n keys for the exit
p2 = 'src/lib/i18n.js'
s2 = open(p2).read()
anchor = "  'bill.pending':"
assert anchor in s2
keys = """  'bill.cancelTitle': { ar: 'الانتقال إلى الخطة المجانية', en: 'Move to the free plan' },
  'bill.cancelLead': {
    ar: 'الدفع بالبطاقة غير مُفعّل في هذه النسخة، فالانتقال طلب يصل المشغّل ويُنفَّذ يدوياً. تبقى خطتك الحالية كما هي حتى يُنفَّذ الطلب. الرموز القائمة تبقى تعمل، لكنك لا تُنشئ رموزاً جديدة فوق حد الخطة المجانية.',
    en: 'Card payment is not enabled in this release, so moving plans is a request the operator processes by hand. Your current plan stays as it is until it is processed. Existing codes keep working, but you cannot create new ones above the free plan limit.',
  },
  'bill.cancelSend': { ar: 'أرسل طلب الانتقال إلى المجانية', en: 'Request the move to free' },
  'bill.cancelNotePh': { ar: 'سبب اختياري', en: 'Optional reason' },
  'bill.cancelPending': { ar: 'طلب الانتقال إلى الخطة المجانية وصل المشغّل وهو قيد التنفيذ.', en: 'Your request to move to the free plan has reached the operator and is being processed.' },
"""
s2 = s2.replace(anchor, keys + anchor, 1)
open(p2, 'w').write(s2)
print('i18n keys added')
