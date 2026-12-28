import shutil
shutil.copy('/workspace/ramz-qr/src/views/public.js', '/tmp/public.mine.bak')
shutil.copy('/workspace/ui2/src/views/public.js', '/workspace/ramz-qr/src/views/public.js')
print('public.js ported from ui2')

p = '/workspace/ramz-qr/src/index.js'
s = open(p).read()
old = "    lang,\n    langExplicit,"
new = "    lang,\n    // اسم اللغة كما تتوقعه واجهات الواجهة الجديدة\n    locale: lang,\n    langExplicit,"
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('ctx.locale alias added')
