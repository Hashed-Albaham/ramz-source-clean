p = 'test/smoke.mjs'
s = open(p).read()

old = "  eq(demoQr, `${canonicalBase}/signup`, 'رمز الصفحة الرئيسية يفك إلى رابط التسجيل');"
new = """  eq(demoQr, `${canonicalBase}/r/demomenu`, 'رمز الصفحة الرئيسية يفك إلى قائمة تجريبية منشورة');
  const demoPayload = demoQr.replace(canonicalBase, '');
  const demoPage = await new Client('demo-menu').get(demoPayload);
  ok([200, 302].includes(demoPage.status), 'وجهة رمز الصفحة الرئيسية تعمل');
  const homeHtml = await (await new Client('hero-caption').get('/')).text();
  ok(homeHtml.includes('ramz.page/r/demomenu'), 'العنوان المطبوع تحت الرمز هو العنوان الحقيقي');
  ok(homeHtml.includes('لتفتح قائمة المطعم'), 'الشرح يطابق ما يفتحه الرمز');"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('hero QR tests updated')
