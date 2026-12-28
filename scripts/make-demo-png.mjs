// رمز البطاقة في الصفحة الرئيسية: يُخبز مرة واحدة إلى أصل ثابت بدل تنقيطه في
// كل عرض. كان /qr-demo.png يبني PNG بحجم ~١٥ مللي ثانية من زمن المعالج في كل
// زيارة للرئيسية؛ الأصل الثابت يخدمه حافة Cloudflare بلا تشغيل العامل أصلاً.
//
// الهدف هو صفحة القائمة التجريبية في الإنتاج دائماً. النسخة المعاينة كانت تشير
// إلى صفحتها الرئيسية حين لا رمز عرض فيها؛ الأصل الثابت لا يفرّع، فيشير إلى
// قائمة الإنتاج، وهي الوجهة الصحيحة للبطاقة في أي نسخة.
//
// أعد التوليد بعد تغيير نص البطاقة أو التصميم:
//   node scripts/make-demo-png.mjs
import { writeFileSync } from 'node:fs';
import { qrPng } from '../src/lib/qr.js';

const target = process.env.DEMO_TARGET || 'https://ramz.page/r/demomenu';
const png = await qrPng(target, { scale: 8 });
const out = new URL('../public/qr-demo.png', import.meta.url);
writeFileSync(out, Buffer.from(png));
console.log(`wrote public/qr-demo.png ${png.length} bytes for ${target}`);
