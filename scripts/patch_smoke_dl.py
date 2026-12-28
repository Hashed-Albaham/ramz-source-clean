p = 'test/smoke.mjs'
s = open(p).read()

old = """  // تنقيط الخادم مسقوف عند ١٠٢٤: ما فوقه يُركَّب في المتصفح من SVG.
  // الطلب الأكبر يُخدم بالسقف ويعلن السقف، ولا يدّعي مقاساً لا يحمله الملف.
  for (const size of [1024, 2048, 4096]) {
    const expected = Math.min(size, 1024);
    const res = await admin.get(`/app/codes/${link.id}/qr.png?size=${size}&download=1`);
    eq(res.status, 200, `تنزيل PNG بمقاس ${size}`);
    eq(res.headers.get('x-qr-pixels'), String(expected), `الترويسة تعلن ${expected} بكسل لطلب ${size}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const png = PNG.sync.read(Buffer.from(bytes));
    eq(png.width, expected, `عرض الصورة ${expected} بكسل فعلاً لطلب ${size}`);
    eq(png.height, expected, `ارتفاع الصورة ${expected} بكسل فعلاً لطلب ${size}`);
    eq(decodeQr(bytes), `${canonicalBase}/r/${linkSlug}`, `والرمز بمقاس ${size} يُفك إلى وجهته`);
  }"""

new = """  // تنقيط الخادم مسقوف عند ١٠٢٤ للعرض، والتنزيل لا يسلّم ملفاً مربّعاً بلا شريط:
  // ?download=1 يحوّل إلى SVG بالمقاس المطلوب، فهو يحمل الشريط ويعلن عرضه بالبكسل.
  for (const size of [1024, 2048, 4096]) {
    const expected = Math.min(size, 1024);
    const res = await admin.get(`/app/codes/${link.id}/qr.png?size=${size}`);
    eq(res.status, 200, `عرض PNG بمقاس ${size}`);
    eq(res.headers.get('x-qr-pixels'), String(expected), `الترويسة تعلن ${expected} بكسل لطلب ${size}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const png = PNG.sync.read(Buffer.from(bytes));
    eq(png.width, expected, `عرض الصورة ${expected} بكسل فعلاً لطلب ${size}`);
    eq(png.height, expected, `ارتفاع الصورة ${expected} بكسل فعلاً لطلب ${size}`);
    eq(decodeQr(bytes), `${canonicalBase}/r/${linkSlug}`, `والرمز بمقاس ${size} يُفك إلى وجهته`);

    const dl = await admin.get(`/app/codes/${link.id}/qr.png?size=${size}&download=1`);
    eq(dl.status, 303, `تنزيل PNG بمقاس ${size} يحوّل`);
    eq(dl.headers.get('location'), `/app/codes/${link.id}/qr.svg?size=${size}&download=1`,
      `إلى SVG بالمقاس المطلوب نفسه لا بالسقف`);
    const svgDl = await admin.get(dl.headers.get('location'));
    eq(svgDl.status, 200, `وملف التنزيل يصل ${size}`);
    const svgDlText = await svgDl.text();
    ok(svgDlText.includes(`width="${size}"`), `وعرضه ${size} بكسل فعلاً`);
  }"""

assert old in s, 'png size block not found'
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('suite: download contract updated to the SVG redirect')
