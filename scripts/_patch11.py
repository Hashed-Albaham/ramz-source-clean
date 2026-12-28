p = 'test/smoke.mjs'
s = open(p).read()
old = """  const notAdmin = new Client('content-user');
  const deniedEditor = await notAdmin.get('/admin/content');"""
new = """  // مستخدم عادي مسجَّل: الحجب يجب أن يكون 403 لا تحويلاً إلى الدخول.
  const notAdmin = new Client('content-user');
  await notAdmin.post('/signup', {
    name: 'مستخدم عادي', email: `plain+${TAG}@example.com`,
    password: 'PlainPass123', password2: 'PlainPass123',
  });
  const deniedEditor = await notAdmin.get('/admin/content');"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('non-admin test uses a signed-in plain user')
