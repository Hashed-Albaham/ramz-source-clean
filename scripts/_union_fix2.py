p = '/workspace/ramz-qr/test/upstream-smoke.mjs'
s = open(p).read()
old = "      const response = await fetch(`${BASE}/healthz`);"
new = "      const response = await fetch(`${BASE}/healthz`, { redirect: 'manual' });"
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('readiness fetch does not follow the redirect')
