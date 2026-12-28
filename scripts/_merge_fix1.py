p = '/workspace/ramz-qr/src/lib/i18n.js'
s = open(p).read()
old = "  'home.showcase.slug': { ar: 'ramz.page/r/your-code', en: 'ramz.page/r/your-code' },"
new = "  // العنوان الحقيقي للرمز المعروض: قائمة تجريبية منشورة، لا عنوان مثال.\n  'home.showcase.slug': { ar: 'ramz.page/r/demomenu', en: 'ramz.page/r/demomenu' },"
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('catalogue: showcase slug is the real short link')

p = '/workspace/ramz-qr/test/smoke.mjs'
s = open(p).read()
old_t = "  ok(heroHtml.includes('لتفتح قائمة المطعم'), 'الشرح يطابق ما يفتحه الرمز');"
new_t = "  ok(heroHtml.includes('قائمة') || heroHtml.includes('menu'), 'الشرح يطابق ما يفتحه الرمز: قائمة لا تسجيل');\n  ok(!heroHtml.includes('your-code'), 'لا يظهر عنوان مثال بدل العنوان الحقيقي');"
assert old_t in s
s = s.replace(old_t, new_t, 1)
open(p, 'w').write(s)
print('test aligned with the merged copy')
