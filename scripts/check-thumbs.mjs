// بوّابة نشر للمصغّرات: كل صورة عرض يُعلَن لها srcset يجب أن تكون مصغّرتها
// موجودة فعلاً على الموقع. صُمِّمت بعد أن نُشرت صفحة العرض وفيها ٢٣ مصغّرة
// مفقودة: المتصفح لا يرجع إلى src حين يفشل مرشّح srcset، فيرى الزائر صورة مكسورة.
// تفشل بصوت عالٍ (exit 1) بدل أن تُنسى بصمت.
import { readFileSync } from 'node:fs';

const BASE = (process.argv[2] || 'https://ramz.page').replace(/\/$/, '');
const files = ['demo/demo-lite.json', 'demo/demo-data.json'];
const urls = new Set();
const featured = new Set();
for (const file of files) {
  const raw = readFileSync(file, 'utf8');
  // البذر يحوّل .jpg إلى .webp عند الرفع، فالمصدر يقول jpg والمنشور webp.
  for (const match of raw.matchAll(/"image"\s*:\s*"(\/media\/[^"]+)\.(?:jpg|webp)"/g)) urls.add(`${match[1]}.webp`);
  // 960 للمميزة وحدها: أول صنف مصوَّر في القسم الأول، وهو ما يعرضه القالب كبيراً.
  try {
    const data = JSON.parse(raw);
    const first = (data.sections || [])[0] || {};
    const hit = (first.items || []).find((item) => item.image);
    if (hit) featured.add(`${String(hit.image).replace(/\.(?:jpg|webp)$/, '')}.webp`);
  } catch {}
}
if (!urls.size) {
  console.error('لم أجد أي صورة في ملفات العرض — تحقّق من المسارات قبل النشر.');
  process.exit(1);
}
const missing = [];
let checked = 0;
for (const url of urls) {
  const suffixes = featured.has(url) ? ['-320.webp', '-960.webp'] : ['-320.webp'];
  for (const suffix of suffixes) {
    const target = url.replace(/\.webp$/, suffix);
    const res = await fetch(BASE + target, { method: 'HEAD' });
    checked += 1;
    if (res.status !== 200) missing.push(`${target} → ${res.status}`);
  }
}
if (missing.length) {
  console.error(`مصغّرات مفقودة (${missing.length} من ${checked}):`);
  for (const line of missing.slice(0, 40)) console.error('  ' + line);
  process.exit(1);
}
console.log(`المصغّرات كلها موجودة: ${checked} ملفاً على ${BASE}`);
