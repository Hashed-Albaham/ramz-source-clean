import shutil
shutil.copy('/workspace/ramz-qr/src/views/pages.js', '/tmp/pages.mine.bak')
shutil.copy('/workspace/ui2/src/views/pages.js', '/workspace/ramz-qr/src/views/pages.js')
print('pages.js ported from ui2')
