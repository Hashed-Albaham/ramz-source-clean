p = 'test/smoke.mjs'
s = open(p).read()
old = "  ok(designLib.designProblem({ foreground: '#111827', background: '#ffffff' }, 'en').includes('Contrast'),"
new = "  ok(designLib.designProblem({ foreground: '#eeeeee', background: '#ffffff' }, 'en').includes('Contrast'),"
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('EN contrast test uses the failing pair')
