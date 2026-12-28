p = 'test/smoke.mjs'
s = open(p).read()
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('32) عنوان صفحة الخطأ بلغة الصفحة، لا بالعربية دائماً');

  const en404 = await (await new Client('title-en').get('/en/nothing-here')).text();
  ok(en404.includes('Page not found') || en404.includes('Something went wrong'),
    'عنوان 404 على الصفحة الإنجليزية إنجليزي');
  ok(!en404.includes('الصفحة غير موجودة'), 'ولا يظهر العنوان العربي في الصفحة الإنجليزية');

  const ar404 = await (await new Client('title-ar').get('/nothing-here')).text();
  ok(ar404.includes('الصفحة غير موجودة'), 'والعنوان العربي يظهر على الصفحة العربية');

  const enSuspended = await (await new Client('title-susp').get('/en/p/nosuchcode')).text();
  ok(!enSuspended.includes('الرمز غير موجود'), 'عنوان الرمز غير الموجود إنجليزي على الصفحة الإنجليزية');
  ok(enSuspended.includes('Code not found'), 'ويظهر بنصه الإنجليزي');

""" + end
assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 32 added')
