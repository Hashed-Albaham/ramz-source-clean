p = 'test/smoke.mjs'
s = open(p).read()
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('24) مبدّل اللغة على كل لوحة، ولغة الصفحة المستضافة');

  // لكل لوحة: عربي فيه رابط إلى الإنجليزية، وإنجليزي فيه رابط إلى العربية.
  const panels = [
    ['الرئيسية', '/', '/en/'],
    ['الأسعار', '/pricing', '/en/pricing'],
    ['الدخول', '/login', '/en/login'],
    ['التسجيل', '/signup', '/en/signup'],
  ];
  for (const [label, arPath, enPath] of panels) {
    const arPage = await (await new Client(`panel-ar-${label}`).get(arPath)).text();
    ok(arPage.includes('lang-switch'), `لوحة ${label}: المبدّل ظاهر بالعربية`);
    ok(arPage.includes(`href="${enPath}"`), `لوحة ${label}: المبدّل يقود إلى ${enPath}`);
    const enPage = await (await new Client(`panel-en-${label}`).get(enPath)).text();
    ok(enPage.includes('lang="en"') && enPage.includes('dir="ltr"'), `لوحة ${label}: الإنجليزية LTR`);
    ok(enPage.includes('lang-switch') && enPage.includes(`href="${arPath}"`),
      `لوحة ${label}: المبدّل يعود إلى ${arPath}`);
  }

  // لوحة الحساب والإدارة تحتاج جلسة: تُفحص بتسجيل دخول جديد.
  const panelAdmin = new Client('panel-admin');
  await panelAdmin.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  const appAr = await panelAdmin.get('/app');
  const appArHtml = await appAr.text();
  eq(appAr.status, 200, 'لوحة الحساب تفتح للمسجل');
  ok(appArHtml.includes('lang-switch') && appArHtml.includes('href="/en/app"'), 'لوحة الحساب: المبدّل إلى /en/app');
  const appEn = await panelAdmin.get('/en/app');
  const appEnHtml = await appEn.text();
  eq(appEn.status, 200, '/en/app يعمل');
  ok(appEnHtml.includes('lang="en"') && appEnHtml.includes('dir="ltr"'), 'لوحة الحساب الإنجليزية LTR');
  ok(appEnHtml.includes('href="/app"'), 'لوحة الحساب: المبدّل يعود إلى /app');
  const adminEn = await panelAdmin.get('/en/admin');
  const adminEnHtml = await adminEn.text();
  eq(adminEn.status, 200, '/en/admin يعمل');
  ok(adminEnHtml.includes('lang="en"') && adminEnHtml.includes('dir="ltr"'), 'لوحة الإدارة الإنجليزية LTR');
  ok(adminEnHtml.includes('href="/admin"'), 'لوحة الإدارة: المبدّل يعود إلى /admin');

  // الصفحة المستضافة: العربية تعرض العربي والمبدّل، والإنجليزية تعرض الإنجليزي.
  const menuAr = await (await new Client('host-ar').get(`/p/${menuSlug}`)).text();
  ok(menuAr.includes('lang="ar"') && menuAr.includes('dir="rtl"'), 'صفحة القائمة عربية RTL افتراضياً');
  ok(menuAr.includes(`href="/en/p/${menuSlug}"`), 'صفحة القائمة: المبدّل إلى نسختها الإنجليزية');
  ok(menuAr.includes('صفحة مستضافة'), 'صفحة القائمة العربية تعرض النص العربي');

  const menuEn = await (await new Client('host-en').get(`/en/p/${menuSlug}`)).text();
  ok(menuEn.includes('lang="en"') && menuEn.includes('dir="ltr"'), 'نسخة القائمة الإنجليزية LTR');
  ok(menuEn.includes('Hosted page'), 'النص الثابت يظهر بالإنجليزية');
  ok(!menuEn.includes('صفحة مستضافة'), 'لا نص عربي ثابت داخل الصفحة الإنجليزية');
  ok(menuEn.includes(`href="/p/${menuSlug}"`), 'المبدّل يعود إلى النسخة العربية');

  // قراءة الصفحة بلغة أخرى ليست مسحة جديدة: العدّاد لا يتغير.
  const scansBefore = d1Rows(`SELECT COUNT(*) AS n FROM scans WHERE code_id = (SELECT id FROM codes WHERE slug = '${menuSlug}')`)[0].n;
  const totalBefore = d1Rows(`SELECT scans_total AS n FROM codes WHERE slug = '${menuSlug}'`)[0].n;
  await new Client('host-v1').get(`/p/${menuSlug}`);
  await new Client('host-v2').get(`/en/p/${menuSlug}`);
  await new Client('host-v3').get(`/p/${menuSlug}`);
  const scansAfter = d1Rows(`SELECT COUNT(*) AS n FROM scans WHERE code_id = (SELECT id FROM codes WHERE slug = '${menuSlug}')`)[0].n;
  const totalAfter = d1Rows(`SELECT scans_total AS n FROM codes WHERE slug = '${menuSlug}'`)[0].n;
  eq(scansAfter, scansBefore, 'تبديل اللغة لا ينشئ صف مسحة');
  eq(totalAfter, totalBefore, 'تبديل اللغة لا يزيد عدّاد المسحات');

  // لغة صاحب الرمز: رمز لغة إنجليزي يُعرض بالإنجليزية بلا بادئة.
  d1Rows(`UPDATE codes SET lang = 'en' WHERE slug = '${wifiSlug}'`);
  const wifiEn = await (await new Client('host-owner-en').get(`/p/${wifiSlug}`)).text();
  ok(wifiEn.includes('lang="en"') && wifiEn.includes('dir="ltr"'), 'رمز لغته إنجليزية يُعرض بالإنجليزية');
  ok(wifiEn.includes('Network name'), 'وسوم الصفحة تأتي من الكتالوج الإنجليزي');
  d1Rows(`UPDATE codes SET lang = 'ar' WHERE slug = '${wifiSlug}'`);

  // المحتوى المحرَّر يغلب الافتراضي، والارتداد يعمل على صفحة حقيقية.
  d1Rows(`INSERT INTO content (key, value_ar, value_en, updated_at)
          VALUES ('hosted.footer.note', 'صفحة من رمز', '', '2026-12-24T00:00:00Z')
          ON CONFLICT(key) DO UPDATE SET value_ar = excluded.value_ar, value_en = excluded.value_en`);
  const editedAr = await (await new Client('host-edit-ar').get(`/p/${menuSlug}`)).text();
  ok(editedAr.includes('صفحة من رمز'), 'نص المدير العربي يظهر على الصفحة');
  const editedEn = await (await new Client('host-edit-en').get(`/en/p/${menuSlug}`)).text();
  ok(editedEn.includes('صفحة من رمز'), 'غياب الإنجليزية يعرض نص المدير العربي، لا الافتراضي ولا فراغاً');
  ok(!editedEn.includes('Hosted page'), 'الافتراضي لا يظهر حين كتب المدير نصاً');
  d1Rows(`DELETE FROM content WHERE key = 'hosted.footer.note'`);

""" + end

assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 24 added')
