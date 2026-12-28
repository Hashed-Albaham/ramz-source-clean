// CSV لرموز العميل: تصدير يفتح في Excel بالعربية، واستيراد يقرأ ما صدّره هو
// أو ما كتبه في أي جدول. لا مكتبة خارجية: القواعد قليلة ومعروفة.
//
// القاعدة الحاكمة: الاستيراد لا يُنشئ شيئاً ناقصاً. كل صف لا يصلح يُتخطّى
// ويُذكر سببه، ولا يُنشأ رمز بوجهة فارغة أو نوع لا نفهمه.

// Excel على ويندوز يقرأ UTF-8 بلا BOM رموزاً مشوّهة، فالعلامة تُكتب أولاً.
export const BOM = '\ufeff';

const cell = (value) => {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** يبني نص CSV من صفوف كائنات وقائمة أعمدة [مفتاح، عنوان]. */
export function toCsv(rows, columns) {
  const header = columns.map(([, title]) => cell(title)).join(',');
  const body = rows.map((row) => columns.map(([key]) => cell(row[key])).join(','));
  return `${BOM}${[header, ...body].join('\r\n')}\r\n`;
}

/**
 * يقرأ CSV نصياً إلى صفوف مصفوفات، مع علامات التنصيص والفواصل داخلها وأسطر Windows.
 */
export function parseCsv(text) {
  const source = String(text ?? '').replace(/^\ufeff/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { field += '"'; i += 1; }
        else quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') { quoted = true; continue; }
    if (char === ',') { row.push(field); field = ''; continue; }
    if (char === '\r') continue;
    if (char === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += char;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((line) => line.some((value) => String(value).trim() !== ''));
}

const HEADER_ALIASES = {
  name: ['name', 'الاسم', 'اسم الرمز'],
  type: ['type', 'النوع'],
  destination: ['destination', 'url', 'link', 'الوجهة', 'الرابط'],
};

function headerIndex(headerRow) {
  const normalized = headerRow.map((value) => String(value).trim().toLowerCase());
  const index = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    const found = normalized.findIndex((value) => aliases.includes(value));
    if (found !== -1) index[key] = found;
  }
  return index;
}

/**
 * يحوّل نص CSV إلى صفوف مفهومة: { name, type, destination }.
 * السطر الأول عنوان إن احتوى كلمة معروفة، وإلا فهو بيانات بترتيب الاسم ثم الوجهة.
 */
export function readCodeRows(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { rows: [], hadHeader: false };
  const index = headerIndex(rows[0]);
  const hadHeader = Object.keys(index).length > 0;
  const body = hadHeader ? rows.slice(1) : rows;
  const pick = (line, key, fallback) => {
    const position = index[key] ?? fallback;
    return position === undefined ? '' : String(line[position] ?? '').trim();
  };
  return {
    hadHeader,
    rows: body.map((line) => ({
      name: pick(line, 'name', 0).slice(0, 80),
      // النوع من عموده وحده: عمود غائب يعني «رابط»، ولا يُقرأ من عمود الوجهة.
      type: (index.type === undefined ? '' : String(line[index.type] ?? '').trim().toLowerCase()) || 'link',
      destination: pick(line, 'destination', hadHeader ? undefined : 1),
    })),
  };
}
