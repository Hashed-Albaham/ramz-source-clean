// توليد رمز QR: مصفوفة الوحدات، ثم PNG مكتوب يدوياً أو SVG.
//
// qrcode-generator مكتبة صغيرة خالصة JavaScript (رخصة MIT) تحسب المصفوفة.
// لا نستخدم منها سوى الحساب، ونبني ملف PNG بأنفسنا عبر CompressionStream
// المتاح في وقت تشغيل Workers، فلا حاجة إلى أي مكتبة صور.

import qrcode from 'qrcode-generator';

const DARK = [17, 24, 39];
const LIGHT = [255, 255, 255];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// مكتبة qrcode-generator تقرأ النص بايتاً لكل حرف، لذا نحوّل النص إلى UTF-8
// بأنفسنا ثم نمرّر كل بايت كحرف. هذا ما يجعل الأسماء العربية في vCard صحيحة.
function toBinaryString(textValue) {
  const bytes = new TextEncoder().encode(textValue);
  let binary = '';
  const CHUNK = 0x2000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return binary;
}

export function matrixFor(textValue, border = 4) {
  const qr = qrcode(0, 'M');
  qr.addData(toBinaryString(textValue), 'Byte');
  qr.make();
  const count = qr.getModuleCount();
  const size = count + border * 2;
  const matrix = [];
  for (let y = 0; y < size; y += 1) {
    const row = new Array(size).fill(false);
    for (let x = 0; x < size; x += 1) {
      const my = y - border;
      const mx = x - border;
      row[x] = my >= 0 && my < count && mx >= 0 && mx < count && qr.isDark(my, mx);
    }
    matrix.push(row);
  }
  return matrix;
}

// يرسم المصفوفة بمقاس وحدات صحيح، ثم يُبطّنها بهامش أبيض حتى تصل الصورة إلى
// العرض المطلوب بالبكسل تماماً. البطانة تحفظ الوحدات متساوية (وهو ما يقرأه
// الماسح) بدل تمديد الوحدات إلى كسور بكسل.
export async function pngFromMatrix(matrix, scale = 10, canvasWidth = 0, design = null) {
  // التصميم يصل هنا: لونا الرمز والخلفية. غيابه يعني الافتراضي الأسود على الأبيض.
  const fg = (design && design.foregroundRgb) || DARK;
  const bg = (design && design.backgroundRgb) || LIGHT;
  const size = matrix.length;
  const inner = size * scale;
  const width = canvasWidth && canvasWidth >= inner ? canvasWidth : inner;
  const pad = Math.floor((width - inner) / 2);
  const stride = width * 3 + 1;
  const raw = new Uint8Array(stride * width);
  // سطر وحدات واحد يُبنى مرة ثم يُنسخ scale مرة: الرسم كان يمرّ على كل بكسل
  // (١٦ مليون بكسل عند ٤٠٩٦) وهذا ما جعل الطلب يلامس حدّ المعالج.
  const rowPixels = new Uint8Array(width * 3);
  let offset = 0;
  let builtFor = -2;
  for (let y = 0; y < width; y += 1) {
    raw[offset] = 0; // فلتر السطر: بلا فلترة
    offset += 1;
    const my = Math.floor((y - pad) / scale);
    if (my !== builtFor) {
      builtFor = my;
      for (let x = 0; x < width; x += 1) {
        const mx = Math.floor((x - pad) / scale);
        const on = my >= 0 && my < size && mx >= 0 && mx < size && matrix[my][mx];
        const color = on ? fg : bg;
        rowPixels[x * 3] = color[0];
        rowPixels[x * 3 + 1] = color[1];
        rowPixels[x * 3 + 2] = color[2];
      }
    }
    raw.set(rowPixels, offset);
    offset += width * 3;
  }

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, width);
  header[8] = 8; // عمق البت
  header[9] = 2; // RGB
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', await deflate(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];

  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let position = 0;
  for (const part of parts) {
    out.set(part, position);
    position += part.length;
  }
  return out;
}

export function svgFromMatrix(matrix, modulePx = 10, widthMm = 0, design = null, frame = true) {
  const size = matrix.length;
  const dotShape = (design && design.dotShape) || 'square';
  const paths = [];
  if (dotShape === 'dots' || dotShape === 'rounded') {
    // شكل النقطة كما اختاره العميل: دائرة أو مربّع بزوايا مدوّرة.
    const r = dotShape === 'dots' ? 0.5 : 0.18;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!matrix[y][x]) continue;
        paths.push(dotShape === 'dots'
          ? `M${x + 0.5} ${y + 0.5}m-0.5 0a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0-1 0z`
          : `M${x + r} ${y}h${1 - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${1 - 2 * r}a${r} ${r} 0 0 1-${r} ${r}h-${1 - 2 * r}a${r} ${r} 0 0 1-${r}-${r}v-${1 - 2 * r}a${r} ${r} 0 0 1 ${r}-${r}z`);
      }
    }
  } else {
    for (let y = 0; y < size; y += 1) {
      let x = 0;
      while (x < size) {
        if (!matrix[y][x]) { x += 1; continue; }
        let run = 1;
        while (x + run < size && matrix[y][x + run]) run += 1;
        paths.push(`M${x} ${y}h${run}v1h-${run}z`);
        x += run;
      }
    }
  }
  const px = size * modulePx;
  // العرض الفيزيائي بالمليمتر حين يُطلب: يطبع بنفس المقاس على أي طابعة.
  const dims = widthMm
    ? `width="${widthMm}mm" height="${widthMm}mm"`
    : `width="${px}" height="${px}"`;
  // الألوان ونص الإطار من التصميم المحفوظ: ملف الطباعة يجب أن يحمل ما اختاره
  // العميل، وإلا صار الاستوديو وعداً لا يصل إلى الورق.
  const fgColor = (design && design.foreground) || '#111827';
  const bgColor = (design && design.background) || '#ffffff';
  // نص الإطار بلغتيه: العميل كتب الاثنين، وملف الطباعة يحمل الاثنين، سطراً لكل لغة.
  const lines = [];
  const pushLine = (value) => {
    const text = typeof value === 'string' ? value.trim().slice(0, 40) : '';
    if (text && !lines.includes(text)) lines.push(text);
  };
  if (design && frame) {
    pushLine(design.frameTextAr);
    pushLine(design.frameTextEn);
    pushLine(design.frameText);
  }
  const lineHeight = Math.round(size * 0.11);
  const bandHeight = lines.length ? lineHeight * lines.length + Math.round(size * 0.03) : 0;
  const totalHeight = size + bandHeight;
  const textSize = Math.max(1, Math.round(size * 0.085));
  const escapeXml = (text) => text.replace(/[<>&]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[ch]));
  const frameMarkup = lines.map((line, index) => {
    const y = size + Math.round(lineHeight * (index + 0.8));
    return `<text x="${size / 2}" y="${y}" fill="${fgColor}" font-family="IBM Plex Sans Arabic, sans-serif" font-size="${textSize}" text-anchor="middle">${escapeXml(line)}</text>`;
  }).join('');
  // الارتفاع يتبع نسبة الرسم: viewBox يحمل الشريط، فلو أعلنّا مربعاً لبُطّن الرمز.
  const outWidth = widthMm ? `${widthMm}mm` : `${px}`;
  const outHeight = widthMm
    ? `${Math.round(((widthMm * totalHeight) / size) * 100) / 100}mm`
    : `${Math.round((px * totalHeight) / size)}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="0 0 ${size} ${totalHeight}" shape-rendering="crispEdges" role="img">
<rect width="${size}" height="${totalHeight}" fill="${bgColor}"/>
<path d="${paths.join('')}" fill="${fgColor}"/>
${frameMarkup}
</svg>
`;
}

export async function qrPng(textValue, { scale = 10, border = 4, pixelSize = 0, design = null } = {}) {
  const matrix = matrixFor(textValue, border);
  // الحجم المطلوب بالبكسل يحدّد مقياس الوحدات، والبطانة تُكمل الفرق.
  const target = Number(pixelSize) || 0;
  const effectiveScale = target ? Math.max(1, Math.floor(target / matrix.length)) : scale;
  return pngFromMatrix(matrix, effectiveScale, target, design);
}

export function qrSvg(textValue, { modulePx = 10, border = 4, widthMm = 0, pixelSize = 0, design = null, frame = true } = {}) {
  const matrix = matrixFor(textValue, border);
  // ?size يعطي عرضاً بالبكسل تماماً كـ PNG: الوحدة تُحسب من المقاس المطلوب لا
  // تُدَّعى، فما يُعلن في الترويسة هو ما في الملف.
  const unit = pixelSize ? pixelSize / matrix.length : modulePx;
  return svgFromMatrix(matrix, unit, widthMm, design, frame);
}
