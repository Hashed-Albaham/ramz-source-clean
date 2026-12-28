// خريطة صورة ← رقم صفّها في /credits، من ملف الإسناد مباشرة (العمود `file`).
// لا مطابقة بالاسم: في الكتالوج ثلاثة أسماء مكررة لصورتين مختلفتين برخصتين
// مختلفتين، فالمطابقة بالاسم نسبت صورتين إلى رخصتين غير رخصتيهما (قاسها فحص
// على المعاينة: صورتان من ٢٤). اسم الملف هو المفتاح الوحيد الذي لا يتكرر.
import { readFileSync, writeFileSync } from 'node:fs';

const csv = readFileSync('demo/demo-image-credits.csv', 'utf8').trim().split(/\r?\n/);
const header = csv.shift().split(',').map((h) => h.trim());
const fileIndex = header.indexOf('file');
if (fileIndex === -1) {
  console.error('عمود file غير موجود في ملف الإسناد.');
  process.exit(1);
}
const parseLine = (line) => {
  const cells = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { cells.push(field); field = ''; }
    else field += ch;
  }
  cells.push(field);
  return cells;
};

const map = {};
csv.forEach((line, index) => {
  const file = parseLine(line)[fileIndex];
  if (file) map[file] = index + 1;
});
writeFileSync('demo/credit-map.json', JSON.stringify(map, null, 1) + '\n');
writeFileSync('src/lib/demo-credit-map.js',
  '// مولَّد من scripts/credit-map.mjs — لا يُحرَّر بيد.\n'
  + 'export const DEMO_CREDIT_OF = ' + JSON.stringify(map, null, 1) + ';\n');
console.log(`rows=${Object.keys(map).length}`);
