p = 'test/upstream-smoke.mjs'
lines = open(p).read().split('\n')

# The block spans the four assertion lines 366-371 (1-based) in their file.
start = None
for i, line in enumerate(lines):
    if 'تنزيل PNG يعيد صورة' in line:
        start = i
        break
assert start is not None, 'anchor line not found'

# find the closing assertion line that follows
end = start
while end < len(lines) and 'رمز PNG يفك إلى الرابط القصير على النطاق العام' not in lines[end]:
    end += 1
assert end < len(lines), 'end line not found'

replacement = """  // التنزيل يحوّل إلى SVG بالمقاس المطلوب: ملف PNG المربّع بلا شريط لا يُسلَّم.
  eq(linkPng.status, 303, 'تنزيل PNG يحوّل إلى ملف صحيح');
  const downloadTarget = linkPng.headers.get('location') || '';
  ok(downloadTarget.includes('/qr.svg?size='), 'إلى SVG بالمقاس', downloadTarget);
  const downloadFile = await admin.get(downloadTarget);
  eq(downloadFile.status, 200, 'وملف التنزيل يصل');
  ok(/attachment/.test(downloadFile.headers.get('content-disposition') || ''), 'ويُسلَّم كمرفق');
  const downloadText = await downloadFile.text();
  ok(downloadText.startsWith('<?xml'), 'ملف SVG صحيح التوقيع');
  const downloadSize = (downloadTarget.match(/size=(\\d+)/) || [])[1];
  ok(downloadText.includes(`width="${downloadSize}"`), `وبعرض ${downloadSize} بكسل فعلاً`);""".split('\n')

lines[start:end + 1] = replacement
open(p, 'w').write('\n'.join(lines))
print('upstream suite: download contract updated')
