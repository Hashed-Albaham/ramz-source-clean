p = 'test/smoke.mjs'
s = open(p).read()
s = s.replace("import * as contentLib from '../src/lib/content.js';",
              "import * as contentLib from '../src/lib/content.js';\nimport * as designLib from '../src/lib/design.js';")
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('30) التصميم والمقاسات: أرقام حقيقية، ورفض ما لا يُمسح');

  eq(designLib.printSizeCm(1024), 8.67, '١٠٢٤ بكسل = ٨٫٦٧ سم عند ٣٠٠ نقطة');
  eq(designLib.printSizeCm(2048), 17.34, '٢٠٤٨ بكسل = ١٧٫٣٤ سم');
  eq(designLib.printSizeCm(4096), 34.69, '٤٠٩٦ بكسل = ٣٤٫٦٩ سم');
  eq(designLib.contrastRatio('#000000', '#ffffff'), 21, 'تباين الأسود على الأبيض ٢١:١');

  eq(designLib.designProblem({ foreground: '#111827', background: '#ffffff' }), null, 'تصميم عالي التباين مقبول');
  ok(designLib.designProblem({ foreground: '#eeeeee', background: '#ffffff' }), 'تباين ضعيف مرفوض');
  ok(designLib.designProblem({ foreground: '#111827', background: '#ffffff' }, 'en').includes('Contrast'),
    'رسالة الرفض بالإنجليزية تسمّي القاعدة');
  ok(designLib.designProblem({ foreground: '#111827', background: '#ffffff', quietZone: 2 }).includes('الهامش'),
    'هامش أقل من أربع وحدات مرفوض ويسمّي الهامش');
  ok(designLib.designProblem({ foreground: '#111827', background: '#ffffff', logoSize: 0.4 }).includes('الشعار'),
    'شعار يغطي أكثر من الخُمس مرفوض');
  const normalized = designLib.normalizeDesign({ foreground: '#000000', background: '#ffffff', logoSize: 0.9, quietZone: 1, exportSize: 999 });
  eq(normalized.logoSize, 0.2, 'التطبيع يقيّد حجم الشعار بالحد');
  eq(normalized.quietZone, 4, 'التطبيع يرفع الهامش إلى الحد الأدنى');
  eq(normalized.exportSize, 2048, 'المقاس غير المدعوم يعود إلى الافتراضي');

  // المقاس المطلوب يصل فعلاً: ١٠٢٤ و٢٠٤٨ بكسل، والرمز يبقى قابلاً للفك.
  for (const size of [1024, 2048]) {
    const res = await admin.get(`/app/codes/${link.id}/qr.png?size=${size}&download=1`);
    eq(res.status, 200, `تنزيل PNG بمقاس ${size}`);
    eq(res.headers.get('x-qr-pixels'), String(size), `الترويسة تعلن ${size} بكسل`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const png = PNG.sync.read(Buffer.from(bytes));
    eq(png.width, size, `عرض الصورة ${size} بكسل فعلاً`);
    eq(png.height, size, `ارتفاع الصورة ${size} بكسل فعلاً`);
    eq(decodeQr(bytes), `${canonicalBase}/r/${linkSlug}`, `والرمز بمقاس ${size} يُفك إلى وجهته`);
  }

  const svgMm = await admin.get(`/app/codes/${link.id}/qr.svg?mm=100`);
  const svgText = await svgMm.text();
  ok(svgText.includes('width="100mm"') && svgText.includes('height="100mm"'), 'SVG يحمل عرضاً فيزيائياً بالمليمتر');

  // حفظ التصميم: مرفوض عند التباين الضعيف، ومقبول عند السليم.
  const badDesign = await admin.post(`/app/codes/${link.id}/design`, {
    design: JSON.stringify({ foreground: '#f0f0f0', background: '#ffffff' }),
  });
  eq(badDesign.status, 400, 'تصميم ضعيف التباين يُرفض بـ400');
  ok((await badDesign.text()).includes('التباين'), 'ورسالة الرفض تسمّي التباين');

  const goodDesign = await admin.post(`/app/codes/${link.id}/design`, {
    design: JSON.stringify({ foreground: '#111827', background: '#ffffff', dotShape: 'rounded', quietZone: 4, exportSize: 2048 }),
  });
  eq(goodDesign.status, 303, 'تصميم مقبول يُحفظ');
  const storedDesign = d1Rows(`SELECT design FROM codes WHERE id = ${link.id}`)[0].design;
  ok(storedDesign && JSON.parse(storedDesign).dotShape === 'rounded', 'التصميم محفوظ في عمود الرمز');

  const otherUser = new Client('design-other');
  await otherUser.post('/signup', {
    name: 'آخر', email: `design+${TAG}@example.com`, password: 'OtherPass123', password2: 'OtherPass123',
  });
  const foreign = await otherUser.post(`/app/codes/${link.id}/design`, { design: '{}' });
  ok(foreign.status === 404 || foreign.status === 403, 'غير المالك لا يحفظ تصميماً لرمز غيره');

""" + end
assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 30 added')
