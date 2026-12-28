p = 'test/smoke.mjs'
s = open(p).read()

old = """  const demoPayload = demoQr.replace(canonicalBase, '');
  const demoPage = await new Client('demo-menu').get(demoPayload);
  ok([200, 302].includes(demoPage.status), 'وجهة رمز الصفحة الرئيسية تعمل');"""
new = """  const demoPayload = demoQr.replace(canonicalBase, '');
  // القائمة التجريبية موجودة في الإنتاج؛ الاختبار المحلي ينشئ نسخة منها بنفس
  // المعرّف حتى يفحص أن الوجهة تفتح صفحة قائمة فعلاً.
  d1Rows(`INSERT INTO codes (user_id, slug, name, type, destination, content, is_active, scans_total, created_at, updated_at)
          SELECT id, 'demomenu', 'قائمة تجريبية', 'menu', '',
                 '{"title":"قائمة تجريبية","sections":[{"name":"المقبلات","items":[{"name":"حمص","price":14}]}]}',
                 1, 0, '2026-12-24T00:00:00Z', '2026-12-24T00:00:00Z'
          FROM users WHERE is_admin = 1 LIMIT 1
          ON CONFLICT(slug) DO UPDATE SET is_active = 1`);
  const demoPage = await new Client('demo-menu').get(demoPayload);
  ok([200, 302].includes(demoPage.status), 'وجهة رمز الصفحة الرئيسية تعمل');
  const demoMenu = await new Client('demo-menu-2').get(`/p/demomenu`);
  eq(demoMenu.status, 200, 'والوجهة صفحة قائمة لا صفحة خطأ');
  ok((await demoMenu.text()).includes('حمص'), 'وفيها محتوى القائمة');"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('demo menu created locally in the test')
