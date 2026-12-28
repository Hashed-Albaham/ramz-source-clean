p = 'test/smoke.mjs'
s = open(p).read()
old = """  const downloadText = await downloadFile.text();
  ok(downloadText.includes('width="1024"'), 'وبعرض ١٠٢٤ بكسل فعلاً');"""
new = """  const downloadText = await downloadFile.text();
  const downloadSize = extract(downloadTarget, /size=(\\d+)/);
  ok(downloadText.includes(`width="${downloadSize}"`), `وبعرض ${downloadSize} بكسل فعلاً`);"""
assert old in s, 'assertion not found'
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('assertion follows the redirect size')
