p = 'test/smoke.mjs'
s = open(p).read()
s = s.replace("import * as designLib from '../src/lib/design.js';",
              "import * as designLib from '../src/lib/design.js';\nimport * as htmlLib from '../src/lib/html.js';")
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('31) شارة الحالة وصفحة الخطأ بلغتين');

  const activeEn = String(htmlLib.statusBadge('active', 'en'));
  const suspendedEn = String(htmlLib.statusBadge('suspended', 'en'));
  ok(activeEn.includes('Active') && !activeEn.includes('نشط'), 'شارة النشط إنجليزية على الصفحة الإنجليزية');
  ok(suspendedEn.includes('Suspended') && !suspendedEn.includes('موقوف'), 'وشارة الموقوف كذلك');
  ok(String(htmlLib.statusBadge('active', 'ar')).includes('نشط'), 'والعربية تعرض نصها');

  const notFoundEn = await new Client('err-en').get('/en/this-page-does-not-exist');
  eq(notFoundEn.status, 404, 'صفحة غير موجودة تعيد 404');
  const notFoundEnHtml = await notFoundEn.text();
  ok(notFoundEnHtml.includes('That page does not exist.'), 'نص 404 إنجليزي على الصفحة الإنجليزية');
  ok(!notFoundEnHtml.includes('الرابط الذي فتحته غير موجود'), 'ولا نص عربي في صفحة 404 الإنجليزية');

  const notFoundAr = await (await new Client('err-ar').get('/this-page-does-not-exist')).text();
  ok(notFoundAr.includes('الرابط الذي فتحته غير موجود'), 'وصفحة 404 العربية تعرض نصها');

""" + end
assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 31 added')
