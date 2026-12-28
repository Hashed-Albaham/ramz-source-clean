p = '/workspace/ramz-qr/src/index.js'
s = open(p).read()
old = "  if (url.protocol === 'http:' && env.ENVIRONMENT === 'production') {"
new = """  // تحويل http إلى https في الإنتاج وحده، وليس على عنوان محلي: لا شهادة
  // ولا TLS على 127.0.0.1، فتحويله يجعل كل فحص محلي يفشل بلا سبب.
  const localHost = /^(127\\.0\\.0\\.1|localhost|\\[::1\\])$/.test(url.hostname);
  if (url.protocol === 'http:' && env.ENVIRONMENT === 'production' && !localHost) {"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('https redirect skips local hosts')
