p = 'src/views/admin-content.js'
s = open(p).read()

old = """      <textarea class="input" name="ar__${entry.key}" rows="2" dir="rtl">${arValue || defaultFor(entry.key, 'ar')}</textarea>"""
new = """      <textarea class="input" name="ar__${entry.key}" rows="2" dir="rtl" placeholder="${defaultFor(entry.key, 'ar')}">${arValue}</textarea>"""
assert old in s
s = s.replace(old, new, 1)

old2 = """      const hint = englishFallbackHint(arValue || defaultFor(entry.key, 'ar'), enValue);"""
new2 = """      // التنبيه يقيس ما سيُعرض فعلاً: نص المدير إن كتبه، وإلا الافتراضي.
      const hint = englishFallbackHint(arValue || defaultFor(entry.key, 'ar'), enValue);"""
assert old2 in s
s = s.replace(old2, new2, 1)
open(p, 'w').write(s)
print('placeholders instead of pre-filled defaults')

# ---------------- routes ----------------
p = 'src/index.js'
s = open(p).read()

s = s.replace("import * as contentLib from './lib/content.js';",
              "import * as contentLib from './lib/content.js';\nimport * as adminContentView from './views/admin-content.js';\nimport { CONTENT_KEYS, defaultFor } from './lib/content-keys.js';", 1)

anchor = "  return html(adminViews.auditLog(ctx, { rows }));\n});"
assert anchor in s

routes = anchor + """

// ---------------------------------------------------------------- المحتوى والخطط

get('/admin/content', async (ctx) => {
  const rows = await db.listContent(ctx.env);
  const links = await db.listFooterLinks(ctx.env);
  const message = ctx.url.searchParams.get('m') === 'content_saved' ? 'حُفظ المحتوى.' : '';
  const editor = adminContentView.contentEditor(ctx, { rows, message });
  return html(editor.replace('</div>\\n</section>', adminContentView.footerEditor(ctx, { links }) + '\\n</section>'));
});

post('/admin/content', async (ctx) => {
  const fields = ctx.form.fields;
  let saved = 0;
  for (const entry of CONTENT_KEYS) {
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
  return redirect('/admin/content?m=content_saved');
});

get('/admin/plans', async (ctx) => {
  const plans = await db.listPlans(ctx.env);
  const message = ctx.url.searchParams.get('m') === 'plan_saved' ? 'حُفظت الخطة.' : '';
  return html(adminContentView.plansEditor(ctx, { plans, message }));
});

post(/^\\/admin\\/plans\\/([a-z0-9_-]{1,40})$/, async (ctx, params) => {
  const key = params[0];
  const existing = await db.getPlan(ctx.env, key);
  if (!existing) return html(errorPage(ctx, 404, 'الخطة غير موجودة'), 404);
  const fields = ctx.form.fields;
  const nameAr = String(fields.name_ar ?? '').trim();
  const nameEn = String(fields.name_en ?? '').trim();
  const problem = bilingualProblem(nameAr, nameEn, { limit: 80 });
  if (problem) return redirect('/admin/plans?e=invalid_text');
  const lines = (value) => String(value ?? '').split('\\n').map((line) => line.trim()).filter(Boolean).slice(0, 12);
  const featuresAr = lines(fields.features_ar);
  const featuresEn = lines(fields.features_en);
  const numberOr = (value, fallback) => {
    const parsed = Number(String(value ?? '').trim());
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  await db.savePlan(ctx.env, {
    key,
    name_ar: nameAr,
    name_en: nameEn,
    blurb_ar: String(fields.blurb_ar ?? '').trim().slice(0, 300),
    blurb_en: String(fields.blurb_en ?? '').trim().slice(0, 300),
    price_monthly: numberOr(fields.price_monthly, existing.price_monthly),
    price_annual: numberOr(fields.price_annual, existing.price_annual),
    currency: existing.currency,
    limits: JSON.parse(existing.limits_json || '{}'),
    features: featuresAr,
    features_en: featuresEn,
    is_active: fields.is_active === '1',
    is_custom: Boolean(existing.is_custom),
    sort_order: existing.sort_order,
  });
  await db.audit(ctx.env, ctx.user, 'plan_saved', `plan:${key}`);
  return redirect('/admin/plans?m=plan_saved');
});

post('/admin/content/footer', async (ctx) => {
  const fields = ctx.form.fields;
  const labelAr = String(fields.label_ar ?? '').trim();
  const labelEn = String(fields.label_en ?? '').trim();
  const url = String(fields.url ?? '').trim();
  if (!/^\\/(?!\\/)[A-Za-z0-9/_-]*$/.test(url)) return redirect('/admin/content?e=invalid_url');
  if (bilingualProblem(labelAr, labelEn, { limit: 60 })) return redirect('/admin/content?e=invalid_text');
  await db.saveFooterLink(ctx.env, {
    labelAr, labelEn, url,
    sortOrder: Number(fields.sort_order || 0) || 0,
    isActive: fields.is_active === '1',
  });
  await db.audit(ctx.env, ctx.user, 'footer_link_added', `url:${url}`);
  return redirect('/admin/content?m=content_saved');
});

post(/^\\/admin\\/content\\/footer\\/(\\d+)$/, async (ctx, params) => {
  const fields = ctx.form.fields;
  const labelAr = String(fields.label_ar ?? '').trim();
  const labelEn = String(fields.label_en ?? '').trim();
  const url = String(fields.url ?? '').trim();
  if (!/^\\/(?!\\/)[A-Za-z0-9/_-]*$/.test(url)) return redirect('/admin/content?e=invalid_url');
  if (bilingualProblem(labelAr, labelEn, { limit: 60 })) return redirect('/admin/content?e=invalid_text');
  await db.saveFooterLink(ctx.env, {
    id: Number(params[0]), labelAr, labelEn, url,
    sortOrder: Number(fields.sort_order || 0) || 0,
    isActive: fields.is_active === '1',
  });
  await db.audit(ctx.env, ctx.user, 'footer_link_saved', `footer:${params[0]}`);
  return redirect('/admin/content?m=content_saved');
});"""

s = s.replace(anchor, routes, 1)

# bilingualProblem import
s = s.replace("import { CONTENT_KEYS, defaultFor } from './lib/content-keys.js';",
              "import { CONTENT_KEYS } from './lib/content-keys.js';\nimport { bilingualProblem } from './lib/i18n.js';", 1)
open(p, 'w').write(s)
print('admin content/plans/footer routes added')
