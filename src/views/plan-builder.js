// صفحة «اختر خطتك»: الحقول تُرسل إلى الخادم، والخادم وحده يحسب السعر.
// لا رقم يُعرض من حساب المتصفح، ولا سعر يُقبل من العميل.
import { h, raw, page, csrfInput } from '../lib/html.js';
import { ITEMS, COMBO_CAPS, quoteCombo, validateCombo, planLimits } from '../lib/plan-quote.js';

const LABELS = {
  codes: { ar: 'الرموز', en: 'Codes' },
  items: { ar: 'الأصناف', en: 'Items' },
  storageMb: { ar: 'الصور (ميجابايت)', en: 'Photos (MB)' },
  scans: { ar: 'المسحات شهرياً', en: 'Scans per month' },
  analyticsDays: { ar: 'مدة التحليلات (يوم)', en: 'Analytics (days)' },
  domains: { ar: 'الدومينات', en: 'Domains' },
};

const money = (n, locale) => {
  const v = Number(n) || 0;
  return locale === 'en' ? `$${v.toFixed(2)}` : `${v.toFixed(2)}$`;
};

export function planBuilder(ctx, { plans = [], combo = {}, period = 'monthly', quote = null, errors = [], touched = false, waHref = '', paymentsOn = false }) {
  const t = ctx.t || ((k) => k);
  const en = ctx.locale === 'en';
  const fields = ITEMS.map((key) => h`<label class="field pb-field">
    <span class="field-label">${en ? LABELS[key].en : LABELS[key].ar}</span>
    <input class="input" type="number" min="0" max="${COMBO_CAPS[key]}" step="1" name="${key}" value="${combo[key] ?? 0}" data-pb-input>
    ${key === 'storageMb' ? h`<span class="muted small">${en ? '5,000 photos ≈ 5 GB' : '5,000 صورة ≈ 5 جيجا'}</span>` : ''}
  </label>`);

  const errorBlock = errors.length
    ? h`<div class="alert alert-warn">${errors.map((e) => h`<div>${en
        ? `${e.item}: the maximum is ${e.limit} (you asked for ${e.got}).`
        : `${LABELS[e.item] ? LABELS[e.item].ar : e.item}: الحد الأقصى ${e.limit} (طلبت ${e.got}).`}</div>`)}</div>`
    : '';

  const priceText = quote ? money(quote.price, ctx.locale) : '—';
  const planName = quote && quote.planKey ? (plans.find((p) => p.key === quote.planKey) || {}).name_ar || quote.planKey : '';
  const periodText = period === 'annual' ? (en ? 'per year' : 'سنوياً') : (en ? 'per month' : 'شهرياً');

  const body = h`
<section class="section section-tight">
  <div class="container narrow">
    <h1 class="page-title">${en ? 'Choose your plan' : 'اختر خطتك'}</h1>
    <p class="muted">${en
      ? 'Pick what you need. The price is calculated on our server, and the same number is used at checkout.'
      : 'اختر ما تحتاجه. السعر يُحسب على خادمنا، والرقم نفسه هو الذي يُستخدم عند الدفع.'}</p>
    ${errorBlock}
    <form method="get" action="/plan" class="card form-card" id="pb-form">
      <div class="pb-grid">${fields}</div>
      <label class="field">
        <span class="field-label">${en ? 'Billing period' : 'مدة الاشتراك'}</span>
        <select class="input" name="period" data-pb-input>
          <option value="monthly"${period === 'monthly' ? ' selected' : ''}>${en ? 'Monthly' : 'شهرياً'}</option>
          <option value="annual"${period === 'annual' ? ' selected' : ''}>${en ? 'Annual — save 25%' : 'سنوياً — وفّر 25%'}</option>
        </select>
      </label>
      <button class="btn btn-primary" type="submit">${en ? 'Calculate' : 'احسب السعر'}</button>
    </form>

    <div class="pb-quote card" aria-live="polite">
      <div class="pb-price" id="pb-price">${priceText}</div>
      <div class="muted small">${planName ? (en ? `on ${planName}, ` : `على خطة ${planName}، `) : ''}${periodText}</div>
      <p class="muted small">${en
        ? 'Annual billing saves 25%: the same plan costs 12 × monthly × 0.75, rounded up to the dollar.'
        : 'الاشتراك السنوي يوفّر 25%: نفس الخطة تساوي 12 × الشهري × 0.75 مقرَّبة للأعلى إلى الدولار.'}</p>
      ${quote && quote.free && touched ? h`<p class="badge badge-ok">${en ? 'Within the free plan: 0' : 'داخل الخطة المجانية: 0'}</p>` : ''}
      ${quote && !quote.free
        ? h`<div class="pb-actions">
        ${paymentsOn
          ? h`<button class="btn btn-primary" type="submit" formaction="/plan/checkout">${en ? 'Pay now' : 'ادفع الآن'}</button>`
          : h`<button class="btn btn-primary" type="button" disabled aria-disabled="true" title="${en ? 'Online payment is not enabled yet' : 'الدفع الإلكتروني غير مفعّل بعد'}">${en ? 'Pay now (soon)' : 'ادفع الآن (قريباً)'}</button>`}
        ${waHref ? h`<a class="btn btn-outline" href="${waHref}" target="_blank" rel="noopener noreferrer">${en ? 'Order on WhatsApp' : 'اطلب على واتساب'}</a>` : ''}
      </div>`
        : ''}
    </div>
  </div>
</section>
<script>
(function(){
  var form = document.getElementById('pb-form');
  var out = document.getElementById('pb-price');
  if (!form || !out) return;
  var timer = null;
  function refresh() {
    var params = new URLSearchParams(new FormData(form));
    fetch('/api/plan-quote?' + params.toString(), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) { if (data && typeof data.price === 'number') out.textContent = data.text; })
      .catch(function () { /* يبقى الرقم المعروض من الخادم */ });
  }
  form.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(refresh, 250); });
  form.addEventListener('change', refresh);
})();
</script>`;
  return page(ctx, { title: en ? 'Choose your plan' : 'اختر خطتك', description: '', body, noindex: false });
}
