// شاشتا المحتوى والخطط: كل نص يراه الزائر له حقلان، عربي وإنجليزي، وتحتهما
// سطر يقول للمدير إن الصفحة ستعرض العربي حتى يملأ الإنجليزي. التنبيه عند
// الحقل لا في صفحة إعدادات بعيدة، لأن صاحب المنتج يحتاج أن يرى أين ينقص
// الإنجليزي دون أن يفتح كل صفحة.

import { h, raw, page, csrfInput, arNum } from '../lib/html.js';
import { CONTENT_KEYS, GROUPS, defaultFor } from '../lib/content-keys.js';
import { englishFallbackHint, pick, makeT } from '../lib/i18n.js';
import { tabs } from './admin.js';

const GROUP_LABELS = {
  marketing: 'صفحات التسويق',
  hosted: 'الصفحات المستضافة',
  legal: 'الصفحات القانونية',
};

function shell(ctx, { title, body, active }) {
  const content = h`
<section class="section section-tight">
  <div class="container">
    <div class="app-head">
      <div>
        <h1 class="page-title">الإدارة</h1>
        <p class="muted">${title}</p>
      </div>
      <a class="btn btn-ghost" href="/app">لوحتي</a>
    </div>
    ${raw(adminTabs(ctx, active))}
    ${body}
  </div>
</section>`;
  return page(ctx, { title: (ctx.t || makeT(ctx.locale))('adm.admin'), description: (ctx.t || makeT(ctx.locale))('adm.metaDesc'), body: content, active: 'admin', noindex: true });
}

// شريط الأقسام واحد، من admin.js: قائمتان منفصلتان تباعدتا فسقط
// منهما قسمان، وصار قسمٌ لا يُفتح إلا بكتابة عنوانه.
function adminTabs(ctx, active) { return tabs(ctx, active); }

/**
 * محرّر المحتوى: مجموعة لكل نوع صفحة، وداخل كل مجموعة مفتاح بحقلين.
 * rows: صفوف جدول content (قد تكون فارغة).
 */
export function contentEditor(ctx, { rows = [], message = '', error = '', footer = '' } = {}) {
  const stored = new Map(rows.map((row) => [row.key, row]));

  const groups = GROUPS.map((group) => {
    const entries = CONTENT_KEYS.filter((entry) => entry.group === group);
    const fields = entries.map((entry) => {
      const row = stored.get(entry.key);
      const arValue = row ? row.value_ar : '';
      const enValue = row ? row.value_en : '';
      // التنبيه يقيس ما سيُعرض فعلاً: نص المدير إن كتبه، وإلا الافتراضي.
      const hint = englishFallbackHint(arValue || defaultFor(entry.key, 'ar'), enValue);
      return h`
<div class="field-pair" id="key-${entry.key}">
  <div class="field-pair-head">
    <code class="code-inline" dir="ltr">${entry.key}</code>
    <span class="muted small">${entry.labelAr} · ${entry.labelEn}</span>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">عربي</span>
      <textarea class="input" name="ar__${entry.key}" rows="2" dir="rtl" placeholder="${defaultFor(entry.key, 'ar')}">${arValue}</textarea>
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">English</span>
      <textarea class="input" name="en__${entry.key}" rows="2" dir="ltr">${enValue}</textarea>
      ${hint ? h`<span class="field-hint muted small">${hint}</span>` : ''}
    </label>
  </div>
</div>`;
    });
    return h`
<fieldset class="card">
  <legend>${GROUP_LABELS[group]}</legend>
  ${fields}
</fieldset>`;
  });

  const body = h`
${message ? h`<div class="flash flash-ok">${message}</div>` : ''}
${error ? h`<div class="flash flash-err">${error}</div>` : ''}
<p class="muted small">كل حقل له نسخة عربية ونسخة إنجليزية. املأ ما تريد؛ الحقل الفارغ يعرض النسخة الأخرى، فالصفحة لا تظهر ناقصة.</p>
<form method="post" action="/admin/content">
  ${csrfInput(ctx)}
  ${groups}
  <div class="form-actions"><button class="btn btn-primary" type="submit">حفظ المحتوى</button></div>
</form>
${footer}`;

  return shell(ctx, { title: 'نصوص الصفحات بلغتين', body, active: 'content' });
}

/** محرّر الخطط: اسم ووصف وميزات بلغتين، وسعر وحدود. */
// جمع العدد في العربية: ١ خطة، ٢ خطتان، ٣-١٠ خطط، ١١ فأكثر خطة.
function plansCountLabel(n) {
  const count = Math.abs(Number(n) || 0);
  if (count === 1) return 'خطة واحدة';
  if (count === 2) return 'خطتان';
  if (count >= 3 && count <= 10) return `${count} خطط`;
  return `${count} خطة`;
}

export function plansEditor(ctx, { plans = [], message = '', error = '' } = {}) {
  const cards = plans.map((plan) => {
    const featuresAr = JSON.parse(plan.features_json || '[]');
    const featuresEn = JSON.parse(plan.features_en_json || '[]');
    const enHint = englishFallbackHint(plan.name_ar || '', plan.name_en || '');
    return h`
<form class="card" method="post" action="/admin/plans/${plan.key}">
  ${csrfInput(ctx)}
  <div class="field-pair-head">
    <code class="code-inline" dir="ltr">${plan.key}</code>
    <span class="muted small">${plan.is_custom
      ? 'خطة مخصّصة'
      : (plan.seeded_at && plan.updated_at && plan.updated_at > plan.seeded_at
        ? 'من البذرة، وعُدّلت بعدها'
        : 'من البذرة، كما زُرعت')}</span>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">الاسم بالعربية</span>
      <input class="input" name="name_ar" value="${plan.name_ar || ''}" dir="rtl">
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">Name in English</span>
      <input class="input" name="name_en" value="${plan.name_en || ''}" dir="ltr">
      ${enHint ? h`<span class="field-hint muted small">${enHint}</span>` : ''}
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">الوصف بالعربية</span>
      <textarea class="input" name="blurb_ar" rows="2" dir="rtl">${plan.blurb_ar || ''}</textarea>
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">Description in English</span>
      <textarea class="input" name="blurb_en" rows="2" dir="ltr">${plan.blurb_en || ''}</textarea>
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">الميزات بالعربية (سطر لكل ميزة)</span>
      <textarea class="input" name="features_ar" rows="4" dir="rtl">${featuresAr.join('\n')}</textarea>
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">Features in English (one per line)</span>
      <textarea class="input" name="features_en" rows="4" dir="ltr">${featuresEn.join('\n')}</textarea>
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">شروط الخطة بالعربية (تظهر في الأسعار والحساب ورسالة واتساب)</span>
      <textarea class="input" name="terms_ar" rows="3" dir="rtl" maxlength="2000">${plan.terms_ar || ''}</textarea>
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">Plan terms in English</span>
      <textarea class="input" name="terms_en" rows="3" dir="ltr" maxlength="2000">${plan.terms_en || ''}</textarea>
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">السعر الشهري</span>
      <input class="input" name="price_monthly" value="${plan.price_monthly ?? ''}" dir="ltr" inputmode="decimal">
    </label>
    <label class="field">
      <span class="field-label">السعر السنوي</span>
      <input class="input" name="price_annual" value="${plan.price_annual ?? ''}" dir="ltr" inputmode="decimal">
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">حد الرموز</span>
      <input class="input" name="limit_codes" value="${(JSON.parse(plan.limits_json || '{}').codes ?? 3)}" dir="ltr" inputmode="numeric">
    </label>
    <label class="field">
      <span class="field-label">حد الأصناف</span>
      <input class="input" name="limit_items" value="${(JSON.parse(plan.limits_json || '{}').items ?? 10)}" dir="ltr" inputmode="numeric">
    </label>
    <label class="field">
      <span class="field-label">حد الصور</span>
      <input class="input" name="limit_photos" value="${(JSON.parse(plan.limits_json || '{}').photos ?? 0)}" dir="ltr" inputmode="numeric">
      <span class="field-hint muted small">-1 يعني بلا حد. الصفر يعني لا رفع صور.</span>
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">سقف المسحات شهرياً</span>
      <input class="input" name="quota_scans" value="${plan.scans ?? 5000}" dir="ltr" inputmode="numeric">
      <span class="field-hint muted small">-1 يعني بلا سقف. يقرأه محرك التسعير وفحص المسح.</span>
    </label>
    <label class="field">
      <span class="field-label">أيام التحليلات</span>
      <input class="input" name="quota_analytics_days" value="${plan.analytics_days ?? 30}" dir="ltr" inputmode="numeric">
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">شروط الخطة بالعربية</span>
      <textarea class="input" name="terms_ar" rows="3" dir="rtl">${plan.terms_ar || ''}</textarea>
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">Plan terms in English</span>
      <textarea class="input" name="terms_en" rows="3" dir="ltr">${plan.terms_en || ''}</textarea>
    </label>
  </div>
  <label class="field-inline"><input type="checkbox" name="is_active" value="1" ${plan.is_active ? 'checked' : ''}> <span>ظاهرة في صفحة الأسعار</span></label>
  <label class="field-inline"><input type="checkbox" name="featured" value="1" ${plan.featured ? 'checked' : ''}> <span>«الأكثر اختياراً» — شارة على بطاقتها في صفحة الأسعار. واحدة على الأكثر.</span></label>
  <div class="form-actions"><button class="btn btn-primary btn-sm" type="submit">حفظ الخطة</button></div>
</form>
<form class="inline-form" method="post" action="/admin/plans/${plan.key}/delete" onsubmit="return confirm('حذف الخطة ${plan.key}؟ لا تُحذف إلا خطة بلا مستخدمين.');">
  ${csrfInput(ctx)}
  <button class="btn btn-danger-ghost btn-sm" type="submit">حذف الخطة</button>
</form>`;
  });

  const body = h`
${message ? h`<div class="flash flash-ok">${message}</div>` : ''}
${error ? h`<div class="flash flash-err">${error}</div>` : ''}
<p class="muted small">${plansCountLabel(plans.length)}. كل خطة تحمل نسختين من الاسم والوصف والميزات، وتظهر لصاحبها بلغته.</p>
${cards}
<form class="card" method="post" action="/admin/plans">
  ${csrfInput(ctx)}
  <h2 class="sub-title">خطة جديدة</h2>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">المعرّف (حروف إنجليزية صغيرة وأرقام وشرطات)</span>
      <input class="input" name="key" dir="ltr" placeholder="team">
    </label>
    <label class="field">
      <span class="field-label">الترتيب</span>
      <input class="input" name="sort_order" dir="ltr" inputmode="numeric" value="50">
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">الاسم بالعربية</span>
      <input class="input" name="name_ar" dir="rtl">
    </label>
    <label class="field" lang="en" dir="ltr">
      <span class="field-label">Name in English</span>
      <input class="input" name="name_en" dir="ltr">
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">السعر الشهري</span>
      <input class="input" name="price_monthly" dir="ltr" inputmode="numeric" value="0">
    </label>
    <label class="field">
      <span class="field-label">السعر السنوي</span>
      <input class="input" name="price_annual" dir="ltr" inputmode="numeric" value="0">
    </label>
  </div>
  <div class="field-pair-grid">
    <label class="field">
      <span class="field-label">حد الرموز</span>
      <input class="input" name="limit_codes" dir="ltr" inputmode="numeric" value="3">
    </label>
    <label class="field">
      <span class="field-label">حد الأصناف</span>
      <input class="input" name="limit_items" dir="ltr" inputmode="numeric" value="10">
    </label>
    <label class="field">
      <span class="field-label">حد الصور</span>
      <input class="input" name="limit_photos" dir="ltr" inputmode="numeric" value="0">
    </label>
  </div>
  <label class="field-inline"><input type="checkbox" name="is_active" value="1" checked> <span>ظاهرة في صفحة الأسعار</span></label>
  <div class="form-actions"><button class="btn btn-primary btn-sm" type="submit">أنشئ الخطة</button></div>
</form>`;

  return shell(ctx, { title: 'الخطط والأسعار بلغتين', body, active: 'plans' });
}

/** قائمة روابط التذييل بلغتين، مع الحفظ والحذف. */
export function footerSection(ctx, { links = [], message = '' } = {}) {
  const rows = links.map((link) => h`
<form class="footer-link-row" method="post" action="/admin/content/footer/${link.id}">
  ${csrfInput(ctx)}
  <input class="input" name="label_ar" value="${link.label_ar || ''}" dir="rtl" aria-label="التسمية بالعربية">
  <input class="input" name="label_en" value="${link.label_en || ''}" dir="ltr" aria-label="Label in English">
  <input class="input" name="url" value="${link.url || ''}" dir="ltr" aria-label="الرابط">
  <input class="input input-narrow" name="sort_order" value="${link.sort_order ?? 0}" dir="ltr" aria-label="الترتيب">
  <label class="field-inline"><input type="checkbox" name="is_active" value="1" ${link.is_active ? 'checked' : ''}> <span>ظاهر</span></label>
  <button class="btn btn-primary btn-sm" type="submit">حفظ</button>
</form>`);

  const body = h`
${message ? h`<div class="flash flash-ok">${message}</div>` : ''}
<form class="card" method="post" action="/admin/content/footer">
  ${csrfInput(ctx)}
  <h2 class="card-title">إضافة رابط</h2>
  <div class="field-pair-grid">
    <label class="field"><span class="field-label">التسمية بالعربية</span><input class="input" name="label_ar" dir="rtl"></label>
    <label class="field" lang="en" dir="ltr"><span class="field-label">Label in English</span><input class="input" name="label_en" dir="ltr">
      <span class="field-hint muted small">${englishFallbackHint('', '')}</span></label>
  </div>
  <div class="field-pair-grid">
    <label class="field"><span class="field-label">الرابط</span><input class="input" name="url" dir="ltr" placeholder="/privacy"></label>
    <label class="field"><span class="field-label">الترتيب</span><input class="input" name="sort_order" value="0" dir="ltr"></label>
  </div>
  <div class="form-actions"><button class="btn btn-primary btn-sm" type="submit">إضافة</button></div>
</form>
<div class="card"><h2 class="card-title">روابط التذييل</h2>${rows.length ? rows : h`<p class="muted">لا روابط بعد.</p>`}</div>`;

  return body;
}

// صفحة مستقلة تبقى للتوافق، لكن /admin/content يستخدم المقطع وحده داخل
// صفحته. قبل ذلك كان المسار يحقن صفحة كاملة داخل صفحة، فتظهر «أقسام
// الإدارة» مرتين ويبتلع التخطيط المحتوى.
export function footerEditor(ctx, { links = [], message = '' } = {}) {
  return shell(ctx, { title: 'روابط التذييل بلغتين', body: footerSection(ctx, { links, message }), active: 'content' });
}
