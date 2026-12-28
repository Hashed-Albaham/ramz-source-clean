p = 'src/index.js'
s = open(p).read()

# ---------- PNG: exact size parameter ----------
old_png = """  const png = await qrPng(payloadFor(ctx, code), { scale: 12 });
  const download = ctx.url.searchParams.get('download') === '1';
  return new Response(png, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'no-store',
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="qr-${code.slug}.png"`,
    },
  });"""
new_png = """  // المقاس بالبكسل: ١٠٢٤ أو ٢٠٤٨ أو ٤٠٩٦، والافتراضي للتنزيل ٢٠٤٨.
  // الصورة تُنتَج بالعرض المطلوب تماماً، والقياس المطبوع محسوب منه لا مُدّعى.
  const requested = Number(ctx.url.searchParams.get('size'));
  const size = DESIGN_SIZES.includes(requested) ? requested : DEFAULT_DESIGN_SIZE;
  const png = await qrPng(payloadFor(ctx, code), { pixelSize: size });
  const download = ctx.url.searchParams.get('download') === '1';
  return new Response(png, {
    headers: {
      'content-type': 'image/png',
      'cache-control': 'no-store',
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="qr-${code.slug}-${size}.png"`,
      'x-qr-pixels': String(size),
      'x-qr-print-cm': String(printSizeCm(size)),
    },
  });"""
assert old_png in s
s = s.replace(old_png, new_png, 1)

# ---------- SVG: physical width in mm ----------
old_svg = """  const svg = qrSvg(payloadFor(ctx, code), { modulePx: 10 });"""
new_svg = """  // العرض الفيزيائي: ?mm= يعطي عرضاً بالمليمتر ليطبعه العميل بمقاسه الحقيقي.
  const mm = Number(ctx.url.searchParams.get('mm'));
  const widthMm = Number.isFinite(mm) && mm >= 20 && mm <= 2000 ? Math.round(mm) : 0;
  const svg = qrSvg(payloadFor(ctx, code), { modulePx: 10, widthMm });"""
assert old_svg in s
s = s.replace(old_svg, new_svg, 1)

# ---------- design POST ----------
anchor = """// ---------------------------------------------------------------- الحساب"""
design_route = """// حفظ تصميم الرمز: للمالك وحده، وبعد فحص القواعد التي تحفظ قابلية المسح.
post(/^\\/app\\/codes\\/(\\d+)\\/design$/, async (ctx, params) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  const code = await db.getCodeForUser(ctx.env, Number(params[0]), ctx.user.id);
  if (!code) return html(errorPage(ctx, 404, 'الرمز غير موجود'), 404);

  let design;
  try {
    design = JSON.parse(String(ctx.form.fields.design || '{}'));
  } catch {
    return redirect(`/app/codes/${code.id}?e=invalid_design`);
  }
  const problem = designProblem(design, ctx.lang);
  if (problem) {
    // الرسالة تسمّي القاعدة التي فشلت، فلا يُرفض التصميم بلا سبب مفهوم.
    return html(errorPage(ctx, 400, problem), 400);
  }
  await db.saveCodeDesign(ctx.env, code.id, JSON.stringify(normalizeDesign(design)));
  await db.audit(ctx.env, ctx.user, 'code_design_saved', `code:${code.id}`, code.name);
  return redirect(`/app/codes/${code.id}?m=design_saved`);
});

// ---------------------------------------------------------------- الحساب"""
assert anchor in s
s = s.replace(anchor, design_route, 1)

# imports
s = s.replace("import { qrPng, qrSvg } from './lib/qr.js';",
              "import { qrPng, qrSvg } from './lib/qr.js';\nimport { DESIGN_SIZES, DEFAULT_DESIGN_SIZE, designProblem, normalizeDesign, printSizeCm } from './lib/design.js';", 1)
open(p, 'w').write(s)
print('routes: size param, mm param, design POST')

# ---------- db helper ----------
p = 'src/lib/db.js'
s = open(p).read()
anchor = "export const deleteCode = async (env, id) => {"
if anchor not in s:
    anchor = "export async function deleteCode(env, id) {"
assert anchor in s
s = s.replace(anchor, """export const saveCodeDesign = (env, codeId, designJson) =>
  run(env, 'UPDATE codes SET design = ?, updated_at = ? WHERE id = ?', designJson, nowIso(), codeId);

""" + anchor, 1)
open(p, 'w').write(s)
print('db: saveCodeDesign')

# ---------- svg width in mm ----------
p = 'src/lib/qr.js'
s = open(p).read()
old_svg_sig = "export function qrSvg(textValue, { modulePx = 10, border = 4 } = {}) {\n  return svgFromMatrix(matrixFor(textValue, border), modulePx);\n}"
new_svg_sig = """export function qrSvg(textValue, { modulePx = 10, border = 4, widthMm = 0 } = {}) {
  return svgFromMatrix(matrixFor(textValue, border), modulePx, widthMm);
}"""
assert old_svg_sig in s
s = s.replace(old_svg_sig, new_svg_sig, 1)

old_svg_body = "export function svgFromMatrix(matrix, modulePx = 10) {"
new_svg_body = "export function svgFromMatrix(matrix, modulePx = 10, widthMm = 0) {"
assert old_svg_body in s
s = s.replace(old_svg_body, new_svg_body, 1)

old_dims = """  const px = size * modulePx;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img">"""
new_dims = """  const px = size * modulePx;
  // العرض الفيزيائي بالمليمتر حين يُطلب: يطبع بنفس المقاس على أي طابعة.
  const dims = widthMm
    ? `width="${widthMm}mm" height="${widthMm}mm"`
    : `width="${px}" height="${px}"`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" ${dims} viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img">"""
assert old_dims in s
s = s.replace(old_dims, new_dims, 1)
open(p, 'w').write(s)
print('qr.js: svg width in mm')
