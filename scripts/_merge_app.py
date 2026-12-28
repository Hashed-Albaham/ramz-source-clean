import shutil
shutil.copy('/workspace/ramz-qr/src/views/app.js', '/tmp/app.mine.bak')
shutil.copy('/workspace/ui3/src/views/app.js', '/workspace/ramz-qr/src/views/app.js')
print('app.js ported from ui3')

s = open('/workspace/ramz-qr/src/views/app.js').read()
imports = [l for l in s.split('\n') if l.startswith('import ')]
print('\n'.join(imports))
