p = 'test/smoke.mjs'
s = open(p).read()
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('25) لوحة المحتوى والخطط: حقلان لكل نص، والتنبيه عند الحقل');

  const editor = new Client('content-admin');
  await editor.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });

  const editorPage = await editor.get('/admin/content');
  const editorHtml = await editorPage.text();
  eq(editorPage.status, 200, 'صفحة المحتوى تفتح للمدير');
  ok(editorHtml.includes('name="ar__hosted.footer.note"'), 'حقل عربي لمفتاح الصفحة المستضافة');
  ok(editorHtml.includes('name="en__hosted.footer.note"'), 'حقل إنجليزي لنفس المفتاح');
  ok(editorHtml.includes('الصفحة ستعرض النص العربي حتى تملأ الحقل الإنجليزي'), 'تنبيه الارتداد ظاهر عند الحقل الفارغ');

  const notAdmin = new Client('content-user');
  const deniedEditor = await notAdmin.get('/admin/content');
  eq(deniedEditor.status, 403, 'غير المدير لا يفتح محرّر المحتوى');
  const deniedPlans = await notAdmin.get('/admin/plans');
  eq(deniedPlans.status, 403, 'غير المدير لا يفتح محرّر الخطط');

  // حفظ الإنجليزية وحدها: تظهر على الصفحة الإنجليزية ويختفي التنبيه.
  const saveEn = await editor.post('/admin/content', {
    'ar__hosted.footer.note': '',
    'en__hosted.footer.note': 'Served by Ramz',
  });
  eq(saveEn.status, 303, 'حفظ المحتوى يعيد التوجيه');
  const enAfter = await (await new Client('content-check-en').get(`/en/p/${menuSlug}`)).text();
  ok(enAfter.includes('Served by Ramz'), 'النص الإنجليزي المحفوظ يظهر على الصفحة الإنجليزية');
  const arFallback = await (await new Client('content-check-ar').get(`/p/${menuSlug}`)).text();
  ok(arFallback.includes('Served by Ramz'), 'العربية الفارغة ترتد إلى النص الإنجليزي المحفوظ');
  const editorAfter = await (await editor.get('/admin/content')).text();
  ok(!editorAfter.includes('id="key-hosted.footer.note"') || editorAfter.includes('Served by Ramz'),
    'الحقل يعرض ما حُفظ بعد الحفظ');

  // الحفظ الجزئي لا يمحو مفتاحاً آخر.
  await editor.post('/admin/content', { 'en__hosted.footer.report': 'Tell us' });
  const rowsAfterPartial = d1Rows(`SELECT key FROM content ORDER BY key`).map((row) => row.key);
  ok(rowsAfterPartial.includes('hosted.footer.note') && rowsAfterPartial.includes('hosted.footer.report'),
    'حفظ مفتاح لا يمحو مفتاحاً آخر');

  // زوج فارغ تماماً يعيد المفتاح إلى افتراضيه.
  await editor.post('/admin/content', { 'ar__hosted.footer.note': '', 'en__hosted.footer.note': '' });
  const restored = await (await new Client('content-restored').get('/en/p/' + menuSlug)).text();
  ok(restored.includes('Hosted page'), 'إفراغ الحقلين يعيد النص الافتراضي');
  d1Rows(`DELETE FROM content WHERE key IN ('hosted.footer.report')`);

  // الخطط: الاسم والميزات بلغتين.
  const plansPage = await editor.get('/admin/plans');
  const plansHtml = await plansPage.text();
  eq(plansPage.status, 200, 'صفحة الخطط تفتح للمدير');
  ok(plansHtml.includes('name="name_en"') && plansHtml.includes('name="features_en"'),
    'حقول الاسم والميزات الإنجليزية موجودة');

  const planKeys = d1Rows(`SELECT key, price_monthly, price_annual FROM plans ORDER BY key`).map((row) => row.key);
  ok(planKeys.length > 0, 'توجد خطط في القاعدة');
  const targetKey = planKeys[0];
  const targetRow = d1Rows(`SELECT price_monthly, price_annual FROM plans WHERE key = '${targetKey}'`)[0];
  const savePlan = await editor.post(`/admin/plans/${targetKey}`, {
    name_ar: 'خطة عربية',
    name_en: 'English plan',
    blurb_ar: 'وصف عربي',
    blurb_en: 'English blurb',
    features_ar: 'ميزة أولى\\nميزة ثانية',
    features_en: 'First feature\\nSecond feature',
    price_monthly: String(targetRow.price_monthly),
    price_annual: String(targetRow.price_annual),
    is_active: '1',
  });
  eq(savePlan.status, 303, 'حفظ الخطة يعيد التوجيه');
  const storedPlan = d1Rows(`SELECT name_ar, name_en, blurb_en, features_json, features_en_json FROM plans WHERE key = '${targetKey}'`)[0];
  eq(storedPlan.name_en, 'English plan', 'الاسم الإنجليزي محفوظ');
  eq(JSON.parse(storedPlan.features_en_json).length, 2, 'الميزات الإنجليزية محفوظة');
  eq(JSON.parse(storedPlan.features_json).length, 2, 'الميزات العربية محفوظة في عمودها');
  const planPageAfter = await (await editor.get('/admin/plans')).text();
  ok(planPageAfter.includes('Second feature'), 'الميزات الإنجليزية تظهر في المحرّر');

  // رابط تذييل بلغتين.
  const addLink = await editor.post('/admin/content/footer', {
    label_ar: 'سياسة الخصوصية', label_en: 'Privacy policy', url: '/privacy', sort_order: '1', is_active: '1',
  });
  eq(addLink.status, 303, 'إضافة رابط تذييل تعيد التوجيه');
  const linkRow = d1Rows(`SELECT label_ar, label_en FROM footer_links WHERE url = '/privacy'`)[0];
  ok(linkRow && linkRow.label_en === 'Privacy policy', 'رابط التذييل محفوظ بلغتين');
  const badLink = await editor.post('/admin/content/footer', { label_ar: 'خبيث', url: '//evil.example' });
  eq(badLink.headers.get('location'), '/admin/content?e=invalid_url', 'رابط خارجي مرفوض في التذييل');

""" + end

assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 25 added')
