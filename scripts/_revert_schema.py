import re
p = 'src/lib/schema.js'
s = open(p).read()
new = """// المخطط الكامل الذي يبنيه ensureSchema في التطوير. لا يحوي عبارات ALTER،
// لأنها غير قابلة للتكرار؛ جداول التسعير والمحتوى تأتي من ملف الترحيل.
export const SCHEMA = [...BASE_SCHEMA, ...ABUSE_SCHEMA, ...LATER_SCHEMA, ...ROLLUP_SCHEMA];"""
s2 = re.sub(r'// المخطط الكامل الذي يبنيه ensureSchema.*?export const SCHEMA = \[[^]]*\];', new, s, count=1, flags=re.S)
assert s2 != s
open(p, 'w').write(s2)
print([l for l in s2.splitlines() if 'export const SCHEMA' in l])
