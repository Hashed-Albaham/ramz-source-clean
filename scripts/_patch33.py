p = 'test/smoke.mjs'
s = open(p).read()
old = "eq(designLib.printSizeCm(4096), 34.69, '٤٠٩٦ بكسل = ٣٤٫٦٩ سم');"
new = "eq(designLib.printSizeCm(4096), 34.68, '٤٠٩٦ بكسل = ٣٤٫٦٨ سم');"
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('expectation corrected to the actual arithmetic')
