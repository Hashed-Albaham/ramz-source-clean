#!/usr/bin/env node
// بذر الحساب التجريبي الكامل على رمز: مستخدم واحد، 14 رمزاً بالعربية والإنجليزية،
// وصور R2. قابل للتشغيل أكثر من مرة: كل كتابة upsert بمفتاح ثابت.
//
//   node scripts/seed-demo.mjs --preview              # كتابة على قاعدة المعاينة
//   node scripts/seed-demo.mjs --prod                 # كتابة على الإنتاج (بعد الموافقة)
//   node scripts/seed-demo.mjs --preview --upload     # + رفع الصور إلى R2
//   node scripts/seed-demo.mjs --preview --local      # D1 محلي + R2 محلي (wrangler dev)
//
// لا يلمس أي مستخدم أو رمز قائم: الحساب demo@ramz.page ورموزه فقط، بمفاتيح ثابتة.

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, dumpContent } from '../src/lib/types.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const DEMO = join(ROOT, 'demo');
// خريطة صورة ← رقم صفّها في /credits، مولَّدة بـscripts/credit-map.mjs.
const CREDIT_OF = JSON.parse(readFileSync(join(DEMO, 'credit-map.json'), 'utf8'));

const EMAIL = 'demo@ramz.page';
const MERCHANT_AR = 'مطعم بيت الشام';
const MERCHANT_EN = 'Beit Al-Sham Restaurant';
const PHONE = '+966500000000'; // رقم وهمي مقصود: لا يصل إلى أحد
// وجهة الطلب في بيانات العرض: رقم صاحب الحساب نفسه، فيجرّب الإرسال كاملاً
// ولا يصل شيء إلى أحد غيره. (كان رقماً وهمياً فلا يجرّب أحد شيئاً.)
// يُقرأ من الوسائط بعد تعريف value() أدناه.
const ORDER_PHONE_DEFAULT = '+967773180974';
const SITE = 'https://ramz.page';
// ملف PDF وصفحة نصية حقيقيان نستضيفهما بأنفسنا: يُنسخ demo/public/* إلى public/demo/
// فيُخدَمان من أصول المشروع نفسها، لا من مضيف خارجي ولا صورة مكان ملف.

const args = process.argv.slice(2);
const flag = (name) => args.includes('--' + name);
const value = (name, fallback = '') => {
  const hit = args.find((a) => a.startsWith('--' + name + '='));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const MODE = flag('prod') ? 'prod' : flag('preview') ? 'preview' : '';
const ORDER_PHONE = value('phone', ORDER_PHONE_DEFAULT);
// حساب العرض على الإنتاج يحمل بريد صاحبه، لا بريد العرض. والبريد يُمرَّر علماً
// حتى لا يخلط أحد بين الحسابين: demo@ramz.page يبقى للمعاينة.
const DEMO_EMAIL = value('email', EMAIL);
// زر الطلب في بيانات العرض مغلق افتراضياً: لا شيء يصل إلى واتساب أحد.
const CART_ON = value('cart', 'off') === 'on';
if (!MODE) {
  console.error('اختر --preview أو --prod');
  process.exit(2);
}

// ---------------------------------------------------------------- الإعداد

function loadConfig(file) {
  const raw = readFileSync(join(ROOT, file), 'utf8')
    .split('\n').map((line) => (line.trim().startsWith('//') ? '' : line)).join('\n');
  return JSON.parse(raw);
}

const configFile = MODE === 'prod' ? 'wrangler.jsonc' : 'wrangler.preview.jsonc';
const config = loadConfig(configFile);
const dbName = (config.d1_databases && config.d1_databases[0] && config.d1_databases[0].database_name) || 'ramz-db';
const bucket = (config.r2_buckets && config.r2_buckets[0] && config.r2_buckets[0].bucket_name) || 'ramz-media';
const baseUrl = value('base') || (MODE === 'prod' ? 'https://ramz.page' : (config.vars && config.vars.APP_BASE_URL) || 'https://ramz-qr-preview.hashedhassanzaeed222.workers.dev');

const PDF_URL = baseUrl + '/demo/menu.pdf';
const TEXT_URL = baseUrl + '/demo/notes';

const data = JSON.parse(readFileSync(join(DEMO, 'demo-data.json'), 'utf8'));      // الكتالوج الكامل: 150 صنفاً
const lite = JSON.parse(readFileSync(join(DEMO, 'demo-lite.json'), 'utf8'));      // قائمة العرض: 24 صنفاً في 7 أقسام
const images = JSON.parse(readFileSync(join(DEMO, 'images.json'), 'utf8'));
const imageByItem = new Map(images.map((m) => [m.item, m]));

// ---------------------------------------------------------------- الحساب

function hashPassword(password) {
  const salt = randomBytes(16);
  // نفس عدد تكرارات العامل (PBKDF2_ITERATIONS = 100000). كان 20000، فتجزئة
  // يكتبها البذر تختلف عن تجزئة التطبيق لنفس كلمة المرور، وحساب البذر لا يُدخَل
  // إليه بكلمة المرور التي كتبها — وهو ما حدث لحساب العرض على الإنتاج.
  const iterations = 100000;
  const digest = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  return `pbkdf2_sha256$${iterations}$${salt.toString('base64')}$${digest.toString('base64')}`;
}

const password = value('password') || process.env.DEMO_PASSWORD || randomBytes(12).toString('base64url');
const passwordFile = join(DEMO, 'demo-password.txt');
if (!value('password') && !process.env.DEMO_PASSWORD) writeFileSync(passwordFile, password + '\n', { mode: 0o600 });

// ---------------------------------------------------------------- المحتوى

function menuFields(lang, dataset) {
  const fields = {
    title: lang === 'en' ? dataset.merchant.name_en : dataset.merchant.name_ar,
    subtitle: lang === 'en' ? 'Menu' : 'قائمة الطعام',
    currency: 'SAR',
    phone: ORDER_PHONE,
    cart: CART_ON ? 'on' : 'off',
    askCustomer: 'on',
  };
  // تسعة أقسام، 150 صنفاً، كل صنف مرة واحدة. وسم «مميز» يرسمه المنتج نفسه:
  // أول صنف له صورة في القسم الأول، فلا حقل مميز في البيانات.
  const all = dataset.sections;
  all.forEach((s, si) => {
    fields[`section[${si}][name]`] = lang === 'en' ? s.name_en : s.name_ar;
    s.items.forEach((it, ii) => {
      const img = imageByItem.get(it.key);
      fields[`item[${si}][${ii}][name]`] = lang === 'en' ? it.name_en : it.name_ar;
      fields[`item[${si}][${ii}][desc]`] = lang === 'en' ? it.desc_en : it.desc_ar;
      fields[`item[${si}][${ii}][price]`] = Number(it.price).toFixed(2);
      fields[`item[${si}][${ii}][image]`] = img ? img.url : '';
      const credit = img ? CREDIT_OF[String(img.url).replace(/^.*\//, '')] : 0;
      if (credit) fields[`item[${si}][${ii}][credit]`] = String(credit);
    });
  });
  return fields;
}

function cardFields(lang) {
  const ar = lang !== 'en';
  return {
    full_name: ar ? 'أحمد الشامي' : 'Ahmad Al-Shami',
    title: ar ? 'مدير المطعم' : 'Restaurant Manager',
    company: ar ? 'مطعم بيت الشام' : 'Beit Al-Sham Restaurant',
    phone: PHONE,
    email: 'ahmad@beitalsham.demo',
    website: `${SITE}/p/${ar ? 'demomenu' : 'demomenuen'}`,
    photo: '/media/menu/demo-portrait.jpg',
    'social[0][label]': 'LinkedIn',
    'social[0][url]': 'https://www.linkedin.com/in/ahmad-alshami-demo',
    'social[1][label]': 'GitHub',
    'social[1][url]': 'https://github.com/ahmad-alshami-demo',
    'social[2][label]': ar ? 'واتساب' : 'WhatsApp',
    'social[2][url]': 'https://wa.me/966500000000',
    'social[3][label]': 'Facebook',
    'social[3][url]': 'https://www.facebook.com/beitalsham.demo',
    'social[4][label]': ar ? 'السيرة الذاتية' : 'CV',
    'social[4][url]': PDF_URL,
  };
}

function linksFields(lang) {
  const ar = lang !== 'en';
  const rows = [
    [ar ? 'الموقع الرسمي' : 'Website', SITE],
    [ar ? 'قائمة الطعام' : 'Our menu', `${SITE}/p/${ar ? 'demomenu' : 'demomenuen'}`],
    [ar ? 'اطلب على واتساب' : 'Order on WhatsApp', 'https://wa.me/966500000000'],
    ['Instagram', 'https://www.instagram.com/beitalsham.demo'],
    ['TikTok', 'https://www.tiktok.com/@beitalsham.demo'],
    ['Snapchat', 'https://www.snapchat.com/add/beitalsham'],
    ['X', 'https://x.com/beitalsham'],
    ['Facebook', 'https://www.facebook.com/beitalsham.demo'],
    ['YouTube', 'https://www.youtube.com/@beitalsham'],
    [ar ? 'الموقع على الخريطة' : 'Find us on the map', 'https://maps.google.com/?q=Beit+Al+Sham+Riyadh'],
    [ar ? 'تقييمنا على جوجل' : 'Google reviews', 'https://www.google.com/maps/search/restaurants+Riyadh'],
    [ar ? 'ملف المطعم PDF' : 'Restaurant PDF', PDF_URL],
  ];
  const fields = { title: ar ? 'مطعم بيت الشام' : 'Beit Al-Sham Restaurant', subtitle: ar ? 'كل روابطنا في مكان واحد' : 'All our links in one place' };
  rows.forEach((r, i) => {
    fields[`link[${i}][title]`] = r[0];
    fields[`link[${i}][url]`] = r[1];
  });
  return fields;
}

function wifiFields(lang) {
  return {
    ssid: 'BeitAlSham_Guest',
    password: 'Sham@2026Guest',
    encryption: 'WPA',
  };
}

function vcardFields(lang) {
  const ar = lang !== 'en';
  return {
    full_name: ar ? 'أحمد الشامي' : 'Ahmad Al-Shami',
    org: ar ? 'مطعم بيت الشام' : 'Beit Al-Sham Restaurant',
    title: ar ? 'مدير المطعم' : 'Restaurant Manager',
    phone: PHONE,
    email: 'ahmad@beitalsham.demo',
    website: SITE,
    address: ar ? 'الرياض، حي العليا، شارع التحلية' : 'Al Olaya, Tahlia Street, Riyadh',
    note: ar ? 'مفتوح يومياً من ١٢ ظهراً إلى ١ بعد منتصف الليل.' : 'Open daily from 12:00 to 01:00.',
  };
}

const CODE_PLAN = [
  ['demomenu', 'menu', 'ar', MERCHANT_AR, () => menuFields('ar', lite)],
  ['demomenuen', 'menu', 'en', MERCHANT_EN, () => menuFields('en', lite)],
  ['democatalog', 'menu', 'ar', 'كتالوج كامل 150 صنفاً (اختبار)', () => menuFields('ar', data)],
  ['democatalogen', 'menu', 'en', 'Full 150-item catalogue (test)', () => menuFields('en', data)],
  ['democard', 'card', 'ar', 'بطاقة أحمد الشامي', () => cardFields('ar')],
  ['democarden', 'card', 'en', 'Ahmad Al-Shami card', () => cardFields('en')],
  ['demolinks', 'links', 'ar', 'روابط مطعم بيت الشام', () => linksFields('ar')],
  ['demolinksen', 'links', 'en', 'Beit Al-Sham links', () => linksFields('en')],
  ['demowifi', 'wifi', 'ar', 'واي فاي الضيوف', () => wifiFields('ar')],
  ['demowifien', 'wifi', 'en', 'Guest Wi-Fi', () => wifiFields('en')],
  ['demovcard', 'vcard', 'ar', 'جهة اتصال المطعم', () => vcardFields('ar')],
  ['demovcarden', 'vcard', 'en', 'Restaurant contact card', () => vcardFields('en')],
  ['demopdf', 'link', 'ar', 'ملف PDF: قائمة المطعم', null, PDF_URL],
  ['demopdfen', 'link', 'en', 'PDF: restaurant menu', null, PDF_URL],
  ['demotext', 'link', 'ar', 'صفحة نصية: نبذة عن المطعم', null, TEXT_URL],
  ['demotexten', 'link', 'en', 'Text page: about us', null, TEXT_URL],
];

function buildCodes() {
  const out = [];
  for (const [slug, type, lang, name, fields, destination] of CODE_PLAN) {
    let content = '{}';
    if (fields) {
      const { data: clean, errors } = validate(type, fields());
      if (errors.length) throw new Error(`${slug}: ${errors.join(' | ')}`);
      content = dumpContent(clean);
    }
    // سطر «صفحة تجريبية» ووجهة الطلب يُكتبان في المحتوى نفسه: هما ما تقرأه
    // الصفحة عند العرض. كان البذر يتركهما فارغين، فبُذرت الصفحة بزرّ طلب
    // يعمل وبلا رقم يُرسل إليه، وسطر العرض غائب — عيب ظهر على الإنتاج.
    const withDemo = { ...JSON.parse(content), demo: true };
    if (/^demo(menu|catalog|card|links|wifi|vcard)/.test(slug)) withDemo.phone = ORDER_PHONE;
    out.push({ slug, type, lang, name, destination: destination || '', content: dumpContent(withDemo) });
  }
  return out;
}

// ---------------------------------------------------------------- SQL

// npx يضيف ثانية لكل استدعاء؛ مع 150 صورة هذا فرق دقائق. نستخدم الثنائي المحلي إن وُجد.
const WRANGLER_BIN = existsSync(join(ROOT, 'node_modules/.bin/wrangler'))
  ? join(ROOT, 'node_modules/.bin/wrangler') : 'npx';
function wrangler(args, opts = {}) {
  const full = WRANGLER_BIN === 'npx' ? ['wrangler', ...args] : args;
  return execFileSync(WRANGLER_BIN, full, { cwd: ROOT, ...opts });
}

const q = (v) => `'${String(v ?? '').replace(/'/g, "''")}'`;
const now = new Date().toISOString();

function buildSql() {
  const codes = buildCodes();
  const lines = ['PRAGMA foreign_keys = ON;'];
  lines.push(`INSERT INTO users (email, display_name, password_hash, plan, status, is_admin, created_at, email_verified)
VALUES (${q(DEMO_EMAIL)}, ${q(MERCHANT_AR)}, ${q(hashPassword(password))}, 'pro', 'active', 0, ${q(now)}, 1)
ON CONFLICT(email) DO UPDATE SET display_name = excluded.display_name, password_hash = excluded.password_hash, plan = 'pro', status = 'active';`);
  for (const c of codes) {
    lines.push(`INSERT INTO codes (user_id, slug, name, type, lang, destination, content, is_active, created_at, updated_at)
SELECT id, ${q(c.slug)}, ${q(c.name)}, ${q(c.type)}, ${q(c.lang)}, ${q(c.destination)}, ${q(c.content)}, 1, ${q(now)}, ${q(now)} FROM users WHERE email = ${q(DEMO_EMAIL)}
ON CONFLICT(slug) DO UPDATE SET user_id = excluded.user_id, name = excluded.name, type = excluded.type, lang = excluded.lang,
  destination = excluded.destination, content = excluded.content, is_active = 1, updated_at = excluded.updated_at;`);
  }
  const slugs = codes.map((c) => q(c.slug)).join(', ');
  lines.push(`DELETE FROM codes WHERE user_id = (SELECT id FROM users WHERE email = ${q(DEMO_EMAIL)}) AND slug NOT IN (${slugs});`);
  return { sql: lines.join('\n') + '\n', codes };
}

// ---------------------------------------------------------------- R2

function uploadMedia() {
  const limit = Number(value('media-limit', '0')) || 0;
  let files = images.filter((m) => m.r2_key && m.url);
  if (limit) files = files.slice(0, limit);
  if (flag('local')) {
    // R2 المحلي في wrangler 4 مخزن SQLite لا مجلد ملفات، فالنقل بالرفع لا بالنسخ.
    let n = 0;
    for (const m of files) {
      const src = join(DEMO, 'img', m.url.split('/').pop());
      if (!existsSync(src)) continue;
      wrangler(['r2', 'object', 'put', `${bucket}/${m.r2_key}`, `--file=${src}`,
        '--content-type=image/jpeg', '--local', '--config', configFile], { stdio: 'ignore' });
      n += 1;
    }
    const portrait = join(DEMO, 'assets/portrait.jpg');
    if (existsSync(portrait)) {
      wrangler(['r2', 'object', 'put', `${bucket}/menu/demo-portrait.jpg`, `--file=${portrait}`,
        '--content-type=image/jpeg', '--local', '--config', configFile], { stdio: 'ignore' });
      n += 1;
    }
    console.log(`R2 محلي: ${n} ملفاً`);
    return;
  }
  let n = 0;
  const failed = [];
  for (const m of files) {
    // نسخة العرض WebP 480×360 (والأصل يبقى في demo/img وR2 بالنسخة الكاملة).
    const name = m.url.split('/').pop();
    const src = m.format === 'webp'
      ? join(DEMO, 'img480', name)
      : join(DEMO, 'img', name);
    const contentType = m.format === 'webp' ? 'image/webp' : 'image/jpeg';
    if (!existsSync(src)) { console.warn('ناقص محلياً:', src); continue; }
    try {
      wrangler(['r2', 'object', 'put', `${bucket}/${m.r2_key}`, `--file=${src}`,
        `--content-type=${contentType}`, '--remote', '--config', configFile], { stdio: 'ignore' });
      n += 1;
    } catch (error) {
      failed.push(`${m.r2_key}: ${String(error.message || error).slice(0, 80)}`);
    }
    if ((n + failed.length) % 25 === 0) console.log(`… ${n + failed.length}/${files.length}`);
  }
  if (failed.length) {
    console.log(`فشل رفع ${failed.length} صورة (أعد التشغيل، الرفع idempotent):`);
    for (const f of failed.slice(0, 5)) console.log(' -', f);
  }
  const portrait = join(DEMO, 'assets/portrait.jpg');
  if (existsSync(portrait)) {
    wrangler(['r2', 'object', 'put', `${bucket}/menu/demo-portrait.jpg`, `--file=${portrait}`,
      '--content-type=image/jpeg', '--remote', '--config', configFile], { stdio: 'ignore' });
    n += 1;
  }
  console.log(`R2: ${n} ملفاً مرفوعاً إلى ${bucket}`);
}

// ---------------------------------------------------------------- التنفيذ

function applySql(sql) {
  const file = join(ROOT, 'demo/seed.sql');
  writeFileSync(file, sql);
  const args = ['d1', 'execute', dbName, flag('local') ? '--local' : '--remote',
    `--file=${file}`, '--config', configFile];
  console.log(`تنفيذ SQL على ${dbName}${flag('local') ? ' (محلي)' : ' (بعيد)'}…`);
  wrangler(args, { stdio: 'inherit' });
}

async function verify(codes) {
  const problems = [];
  const pool = async (items, worker, size = 8) => {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const item = items[i];
        i += 1;
        await worker(item);
      }
    }));
  };
  await pool(codes, async (c) => {
    const url = c.type === 'link' ? `${baseUrl}/r/${c.slug}` : `${baseUrl}/p/${c.slug}`;
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (c.type === 'link') {
        const location = res.headers.get('location') || '';
        if (![301, 302, 303, 307, 308].includes(res.status) || !location) {
          problems.push(`${url} → ${res.status} (لا تحويل)`);
          return;
        }
        const target = await fetch(location, { method: 'GET' });
        const type = target.headers.get('content-type') || '';
        const expected = c.slug.startsWith('demopdf') ? 'application/pdf' : 'text/html';
        if (target.status !== 200 || !type.includes(expected)) {
          problems.push(`${url} → ${location} → ${target.status} ${type}`);
        }
      } else if (res.status !== 200) {
        problems.push(`${url} → ${res.status}`);
      }
    } catch (e) {
      problems.push(`${url} → ${e.message}`);
    }
  });
  const seen = new Set();
  const unique = images.filter((m) => (seen.has(m.r2_key) ? false : (seen.add(m.r2_key), true)));
  await pool(unique, async (m) => {
    const url = `${baseUrl}${m.url}`;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const type = res.headers.get('content-type') || '';
      if (res.status !== 200 || !type.startsWith('image/')) problems.push(`${url} → ${res.status} ${type}`);
    } catch (e) {
      problems.push(`${url} → ${e.message}`);
    }
  });
  return problems;
}

function linkList(codes) {
  const groups = { ar: [], en: [] };
  const labels = { menu: ['كتالوج', 'Catalogue'], card: ['بطاقة تعريف', 'Digital card'], links: ['صفحة روابط', 'Links page'], wifi: ['واي فاي', 'Wi-Fi'], vcard: ['جهة اتصال', 'vCard'], link: ['رابط', 'Link'] };
  for (const c of codes) {
    const url = c.type === 'link' ? `${baseUrl}/r/${c.slug}` : `${baseUrl}/p/${c.slug}`;
    const row = `| ${labels[c.type][c.lang === 'en' ? 1 : 0]} | ${c.name} | ${url} |`;
    groups[c.lang].push(row);
  }
  const md = ['# روابط الحساب التجريبي', '', '## العربية', '| النوع | الاسم | الرابط |', '| --- | --- | --- |',
    ...groups.ar, '', '## English', '| Type | Name | Link |', '| --- | --- | --- |', ...groups.en, '',
    `الحساب: ${DEMO_EMAIL} — الدخول برمز يُرسل إلى البريد، لا بكلمة مرور في أي رسالة.`, ''].join('\n');
  writeFileSync(join(DEMO, 'links.md'), md);
  console.log(md);
}


(async () => {
  const { sql, codes } = buildSql();
  if (flag('dry-run')) {
    console.log(sql.slice(0, 1200));
    console.log(`… ${codes.length} رمزاً`);
    return;
  }
  applySql(sql);
  if (flag('upload') || flag('local')) uploadMedia();
  if (!flag('skip-verify')) {
    const problems = await verify(codes);
    if (problems.length) {
      console.log('مشاكل في التحقق:');
      for (const p of problems.slice(0, 40)) console.log(' -', p);
    } else {
      console.log('كل الروابط والصور سليمة.');
    }
  }
  linkList(codes);
})();
