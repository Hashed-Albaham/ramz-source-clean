p = 'test/smoke.mjs'
s = open(p).read()
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('28) الخط مستضاف عندنا: يُخدم من الموقع ويُحمّل فعلاً');

  const cssRes = await new Client('font-css').get('/assets/site.css');
  eq(cssRes.status, 200, 'ملف التنسيق يعمل');
  const cssText = await cssRes.text();
  ok(cssText.includes('@font-face'), 'التنسيق يعرّف @font-face');
  ok(cssText.includes('font-display: swap'), 'الخط يُعرض بالبديل أولاً ثم يُستبدل');
  ok(cssText.includes('/assets/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2'), 'الملف يُطلب من الموقع نفسه لا من طرف ثالث');

  for (const file of [
    'ibm-plex-sans-arabic-arabic-400-normal.woff2',
    'ibm-plex-sans-arabic-arabic-600-normal.woff2',
    'ibm-plex-sans-arabic-latin-400-normal.woff2',
    'ibm-plex-sans-arabic-latin-600-normal.woff2',
  ]) {
    const font = await new Client(`font-${file}`).get(`/assets/fonts/${file}`);
    eq(font.status, 200, `الملف ${file} يُخدم`);
    eq(font.headers.get('content-type'), 'font/woff2', `نوع المحتوى لـ ${file} هو font/woff2`);
    const bytes = new Uint8Array(await font.arrayBuffer());
    eq(String.fromCharCode(...bytes.slice(0, 4)), 'wOF2', `توقيع woff2 صحيح لـ ${file}`);
  }

  const license = await new Client('font-license').get('/assets/fonts/OFL.txt');
  eq(license.status, 200, 'ترخيص OFL منشور بجانب الخطوط');

  const homeForFont = await (await new Client('font-home').get('/')).text();
  ok(homeForFont.includes('rel="preload"') && homeForFont.includes('arabic-400-normal.woff2'),
    'الصفحة تحمّل الخط العربي مسبقاً فلا ترتجف أول رسم');
  ok(homeForFont.includes('font/woff2'), 'التحميل المسبق يعلن نوع الملف');

""" + end
assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 28 added')
