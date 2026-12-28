p = 'test/smoke.mjs'
s = open(p).read()
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('29) رسائل اللوحة بلغتين، وحقول لا تقصّ أرقامها');

  const enFlash = await (await new Client('flash-en').get('/en/login?m=login_ok')).text();
  ok(enFlash.includes('You are signed in.'), 'رسالة النجاح تظهر بالإنجليزية على الصفحة الإنجليزية');
  ok(!enFlash.includes('تم تسجيل الدخول'), 'ولا تظهر الجملة العربية داخل الصفحة الإنجليزية');

  const arFlash = await (await new Client('flash-ar').get('/login?m=login_ok')).text();
  ok(arFlash.includes('تم تسجيل الدخول.'), 'وتظهر بالعربية على الصفحة العربية');

  const enErr = await (await new Client('flash-en-err').get('/en/login?e=invalid_credentials')).text();
  ok(enErr.includes('That email and password do not match.'), 'رسالة الخطأ إنجليزية على الصفحة الإنجليزية');
  ok(!enErr.includes('البريد الإلكتروني أو كلمة المرور غير صحيحة'), 'ولا نص عربي في رسالة الخطأ الإنجليزية');

  const cssNow = await (await new Client('css-check').get('/assets/site.css')).text();
  ok(cssNow.includes('.design-grid'), 'شبكة لوحة التصميم في التنسيق');
  ok(cssNow.includes('input[type="color"]'), 'حقل اللون له قاعدة تُظهره مربّعاً');
  ok(cssNow.includes('.field-hint.is-warn'), 'سطر التحذير له نمط تحذيري');
  ok(cssNow.includes('minmax(0, 1fr)'), 'الأعمدة تقبل الانكماش فلا يُقصّ الحقل');

""" + end
assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 29 added')
