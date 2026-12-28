p = 'src/index.js'
s = open(p).read()
start = s.find("// مسارات فحص مؤقتة: تقيس ما يقتل العامل")
assert start != -1
end = s.find("get(/^\\/favicon\\.ico$/, () => redirect(")
assert end > start
s = s[:start] + s[end:]
open(p, 'w').write(s)
print('probe routes removed')
