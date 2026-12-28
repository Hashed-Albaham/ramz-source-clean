src = open('/workspace/ui3/src/lib/config.js').read()
start = src.index('export function formatPrice')
rest = src[start:]
out = []
depth = 0
started = False
for line in rest.split('\n'):
    out.append(line)
    depth += line.count('{') - line.count('}')
    if '{' in line:
        started = True
    if started and depth == 0:
        break
func = '\n'.join(out)

p = '/workspace/ramz-qr/src/lib/config.js'
mine = open(p).read()
assert 'formatPrice' not in mine
open(p, 'w').write(mine.rstrip() + '\n\n// تنسيق السعر: يستخدمه كتالوج الواجهة الجديد\n' + func + '\n')
print('formatPrice added from their config')
print(func[:200])
