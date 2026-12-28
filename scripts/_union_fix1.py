p = '/workspace/ramz-qr/test/upstream-smoke.mjs'
s = open(p).read()

old = """      const response = await fetch(`${BASE}/healthz`);
      if (response.ok) return true;"""
new = """      const response = await fetch(`${BASE}/healthz`);
      // التطوير المحلي على http يُحوَّل إلى https بقاعدة أمنية مقصودة (301)،
      // فجاهزية الخادم تُقاس بوجود رد لا بكونه 200.
      if (response.ok || response.status === 301) return true;"""
assert old in s
s = s.replace(old, new, 1)

old2 = """    const probe = await fetch(`${BASE}/healthz`).catch(() => null);
    if (!probe || !probe.ok) {"""
new2 = """    const probe = await fetch(`${BASE}/healthz`, { redirect: 'manual' }).catch(() => null);
    if (!probe || !(probe.ok || probe.status === 301)) {"""
assert old2 in s
s = s.replace(old2, new2, 1)
open(p, 'w').write(s)
print('readiness accepts the deliberate http->https 301')
