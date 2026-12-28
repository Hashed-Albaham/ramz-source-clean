p = 'test/smoke.mjs'
s = open(p).read()

# --- section 24: switch links now carry the stored-language parameter
repl = [
    ('ok(arPage.includes(`href="${enPath}"`), `لوحة ${label}: المبدّل يقود إلى ${enPath}`);',
     'ok(arPage.includes(`href="${enPath}?lang=en"`) || arPage.includes(`href="${enPath}&lang=en"`), `لوحة ${label}: المبدّل يقود إلى ${enPath} محمّلاً بلغة محفوظة`);'),
    ('ok(enPage.includes(\'lang-switch\') && enPage.includes(`href="${arPath}"`),',
     'ok(enPage.includes(\'lang-switch\') && (enPage.includes(`href="${arPath}?lang=ar"`) || enPage.includes(`href="${arPath}&lang=ar"`)),'),
    ('ok(appArHtml.includes(\'lang-switch\') && appArHtml.includes(\'href="/en/app"\'), \'لوحة الحساب: المبدّل إلى /en/app\');',
     'ok(appArHtml.includes(\'lang-switch\') && appArHtml.includes(\'href="/en/app?lang=en"\'), \'لوحة الحساب: المبدّل إلى /en/app مع لغة محفوظة\');'),
    ('ok(appEnHtml.includes(\'href="/app"\'), \'لوحة الحساب: المبدّل يعود إلى /app\');',
     'ok(appEnHtml.includes(\'href="/app?lang=ar"\'), \'لوحة الحساب: المبدّل يعود إلى /app مع لغة محفوظة\');'),
    ('ok(adminEnHtml.includes(\'href="/admin"\'), \'لوحة الإدارة: المبدّل يعود إلى /admin\');',
     'ok(adminEnHtml.includes(\'href="/admin?lang=ar"\'), \'لوحة الإدارة: المبدّل يعود إلى /admin مع لغة محفوظة\');'),
    ('ok(menuAr.includes(`href="/en/p/${menuSlug}"`), \'صفحة القائمة: المبدّل إلى نسختها الإنجليزية\');',
     'ok(menuAr.includes(`href="/en/p/${menuSlug}?lang=en"`), \'صفحة القائمة: المبدّل إلى نسختها الإنجليزية\');'),
    ('ok(menuEn.includes(`href="/p/${menuSlug}"`), \'المبدّل يعود إلى النسخة العربية\');',
     'ok(menuEn.includes(`href="/p/${menuSlug}?lang=ar"`), \'المبدّل يعود إلى النسخة العربية\');'),
]
for old, new in repl:
    assert old in s, old[:60]
    s = s.replace(old, new, 1)

end = "  // ------------------------------------------------------------ النهاية"
section = """  section('27) اللغة المختارة محفوظة: الجذر يحترمها، ومسار الرمز لا يتغير');

  const chooser = new Client('lang-choice');
  const pickEn = await chooser.get('/?lang=en');
  eq(pickEn.status, 302, 'اختيار الإنجليزية يحوّل');
  ok((pickEn.headers.get('location') || '').endsWith('/en/'), 'التحويل يقود إلى النسخة الإنجليزية');
  ok((pickEn.headers.get('set-cookie') || '').includes('lang=en'), 'الاختيار يُحفظ في كوكي');

  // بالكوكي نفسه: الجذر والمسارات العامة تبقى إنجليزية بلا بادئة في العنوان.
  const afterChoice = await chooser.get('/pricing');
  eq(afterChoice.status, 302, 'طلب لاحق بلا بادئة يحوّل إلى اللغة المحفوظة');
  ok((afterChoice.headers.get('location') || '').endsWith('/en/pricing'), 'والتحويل إلى /en/pricing');
  const afterChoiceLogin = await chooser.get('/login');
  ok((afterChoiceLogin.headers.get('location') || '').endsWith('/en/login'), 'والدخول يبقى إنجليزياً');

  // مسار الرمز لا يُمسّ: حمولة QR لا تتغير بلغة الزائر.
  const codePath = await chooser.get(`/r/${linkSlug}`);
  ok(codePath.status !== 302 || !(codePath.headers.get('location') || '').includes('/en/'),
    'مسار /r/ لا يُحوَّل إلى الإنجليزية');

  // والعودة إلى العربية تحفظ الاختيار كذلك.
  const pickAr = await chooser.get('/en/pricing?lang=ar');
  eq(pickAr.status, 302, 'اختيار العربية يحوّل');
  ok((pickAr.headers.get('location') || '').endsWith('/pricing'), 'التحويل يقود إلى الجذر العربي');
  const backAr = await chooser.get('/pricing');
  eq(backAr.status, 200, 'بعد اختيار العربية لا تحويل');
  ok((await backAr.text()).includes('lang="ar"'), 'والصفحة عربية');

""" + end

assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('tests updated for stored language')
