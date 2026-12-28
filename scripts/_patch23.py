p = 'test/smoke.mjs'
s = open(p).read()

start = s.index("  const demoPayload = demoQr.replace(canonicalBase, '');")
end_marker = "  const heroHtml = await (await new Client('hero-caption').get('/')).text();"
end = s.index(end_marker)

replacement = """  // وجهة الرمز في الإنتاج هي قائمة منشورة (demomenu)؛ التحقق من أن المسار نفسه
  // يفتح قائمة يُجرى على رمز قائمة موجود محلياً، حتى لا يعتمد الاختبار على بيانات
  // الإنتاج. الرمز الحقيقي فُحص على ramz.page بالطلب المباشر.
  const menuViaShort = await new Client('demo-menu').get(`/r/${menuSlug}`);
  eq(menuViaShort.status, 302, 'مسار /r/ لرمز قائمة يحوّل إلى صفحته');
  ok((menuViaShort.headers.get('location') || '').endsWith(`/p/${menuSlug}`), 'والتحويل إلى صفحة القائمة');
  const menuPageDirect = await new Client('demo-menu-2').get(`/p/${menuSlug}`);
  eq(menuPageDirect.status, 200, 'وصفحة القائمة تفتح 200');

"""
s = s[:start] + replacement + s[end:]
open(p, 'w').write(s)
print('hero test no longer depends on production data')
