p = 'test/upstream-smoke.mjs'
s = open(p).read()

old = """  const linkPng = await admin.get(`/app/codes/${link.id}/qr.png?download=1`);
  eq(linkPng.headers.get('content-type'), 'image/png', 'تنزيل PNG يعيد صورة');
  ok(/attachment/.test(linkPng.headers.get('content-disposition') || ''), 'PNG يُنزَّل كمرفق');
  const linkPngBytes = new Uint8Array(await linkPng.arrayBuffer());
  eq(String.fromCharCode(...linkPngBytes.slice(0, 4)), '\\x89PNG', 'ملف PNG صحيح التوقيع');
  eq(decodeQr(linkPngBytes), `${PUBLIC}/r/${linkSlug}`, 'رمز PNG يفك إلى الرابط القصير على النطاق العام');"""

new = """  // التنزيل يحوّل إلى SVG بالمقاس المطلوب: ملف PNG المربّع بلا شريط لا يُسلَّم.
  const linkPng = await admin.get(`/app/codes/${link.id}/qr.png?download=1`);
  eq(linkPng.status, 303, 'تنزيل PNG يحوّل إلى ملف صحيح');
  const downloadTarget = linkPng.headers.get('location') || '';
  ok(downloadTarget.includes('/qr.svg?size='), 'إلى SVG بالمقاس', downloadTarget);
  const downloadFile = await admin.get(downloadTarget);
  eq(downloadFile.status, 200, 'وملف التنزيل يصل');
  ok(/attachment/.test(downloadFile.headers.get('content-disposition') || ''), 'ويُسلَّم كمرفق');
  const downloadText = await downloadFile.text();
  ok(downloadText.startsWith('<?xml'), 'ملف SVG صحيح التوقيع');
  const downloadSize = (downloadTarget.match(/size=(\\d+)/) || [])[1];
  ok(downloadText.includes(`width="${downloadSize}"`), `وبعرض ${downloadSize} بكسل فعلاً`);"""

assert old in s, 'upstream png block not found'
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('upstream suite: download contract updated')
