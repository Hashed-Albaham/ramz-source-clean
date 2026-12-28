import re

# ---------- 1) qr.js: exact canvas size by padding, and size-aware PNG ----------
p = 'src/lib/qr.js'
s = open(p).read()

old_sig = "export async function pngFromMatrix(matrix, scale = 10) {\n  const size = matrix.length;\n  const width = size * scale;\n  const stride = width * 3 + 1;\n  const raw = new Uint8Array(stride * width);\n  let offset = 0;\n  for (let y = 0; y < size; y += 1) {\n    for (let sy = 0; sy < scale; sy += 1) {\n      raw[offset] = 0; // فلتر السطر: بلا فلترة\n      offset += 1;\n      for (let x = 0; x < size; x += 1) {\n        const color = matrix[y][x] ? DARK : LIGHT;\n        for (let sx = 0; sx < scale; sx += 1) {\n          raw[offset] = color[0];\n          raw[offset + 1] = color[1];\n          raw[offset + 2] = color[2];\n          offset += 3;\n        }\n      }\n    }\n  }"

new_sig = """// يرسم المصفوفة بمقاس وحدات صحيح، ثم يُبطّنها بهامش أبيض حتى تصل الصورة إلى
// العرض المطلوب بالبكسل تماماً. البطانة تحفظ الوحدات متساوية (وهو ما يقرأه
// الماسح) بدل تمديد الوحدات إلى كسور بكسل.
export async function pngFromMatrix(matrix, scale = 10, canvasWidth = 0) {
  const size = matrix.length;
  const inner = size * scale;
  const width = canvasWidth && canvasWidth >= inner ? canvasWidth : inner;
  const pad = Math.floor((width - inner) / 2);
  const stride = width * 3 + 1;
  const raw = new Uint8Array(stride * width);
  let offset = 0;
  for (let y = 0; y < width; y += 1) {
    raw[offset] = 0; // فلتر السطر: بلا فلترة
    offset += 1;
    const my = Math.floor((y - pad) / scale);
    for (let x = 0; x < width; x += 1) {
      const mx = Math.floor((x - pad) / scale);
      const on = my >= 0 && my < size && mx >= 0 && mx < size && matrix[my][mx];
      const color = on ? DARK : LIGHT;
      raw[offset] = color[0];
      raw[offset + 1] = color[1];
      raw[offset + 2] = color[2];
      offset += 3;
    }
  }"""

assert old_sig in s
s = s.replace(old_sig, new_sig, 1)

old_tail = """export async function qrPng(textValue, { scale = 10, border = 4 } = {}) {
  return pngFromMatrix(matrixFor(textValue, border), scale);
}"""
new_tail = """export async function qrPng(textValue, { scale = 10, border = 4, pixelSize = 0 } = {}) {
  const matrix = matrixFor(textValue, border);
  // الحجم المطلوب بالبكسل يحدّد مقياس الوحدات، والبطانة تُكمل الفرق.
  const target = Number(pixelSize) || 0;
  const effectiveScale = target ? Math.max(1, Math.floor(target / matrix.length)) : scale;
  return pngFromMatrix(matrix, effectiveScale, target);
}"""
assert old_tail in s
s = s.replace(old_tail, new_tail, 1)
open(p, 'w').write(s)
print('qr.js: exact pixel size with padding')

# ---------- 2) schema: design column + frame text ----------
p = 'src/lib/schema.js'
s = open(p).read()
s += """
// تصميم الرمز المحفوظ لكل رمز، ونص الإطار الافتراضي لكل حساب.
export const DESIGN_SCHEMA = [
  `ALTER TABLE codes ADD COLUMN design TEXT`,
  `ALTER TABLE users ADD COLUMN frame_text_ar TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE users ADD COLUMN frame_text_en TEXT NOT NULL DEFAULT ''`,
];
"""
open(p, 'w').write(s)

p = 'scripts/build-migrations.mjs'
s = open(p).read()
s = s.replace("PRICING_SCHEMA, CODE_LANG_SCHEMA }", "PRICING_SCHEMA, CODE_LANG_SCHEMA, DESIGN_SCHEMA }")
s = s.replace("""console.log('تم تحديث 0001 و0005 و0006 و0007 و0008 و0009');""",
"""writeFileSync(
  new URL('../migrations/0010_design.sql', import.meta.url),
  `-- ترحيل 0010: تصميم الرمز ونص الإطار. مولَّد من DESIGN_SCHEMA.

${render(DESIGN_SCHEMA)}
`,
  'utf8',
);

console.log('تم تحديث 0001 و0005 و0006 و0007 و0008 و0009 و0010');""")
open(p, 'w').write(s)
print('schema + build script for 0010')
