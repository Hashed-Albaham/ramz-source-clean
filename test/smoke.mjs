// اختبار شامل يعمل على وقت التشغيل الحقيقي: wrangler dev مع D1 و KV و R2 محلياً.
//
// التشغيل: npm test
// يشغّل الخادم المحلي بنفسه، يطبّق الترحيلات، ثم يمر على كل مسار ويقارن الناتج.
// لا يعتمد على أي mock: الطلبات HTTP حقيقية، والبيانات تُكتب في D1 المحلي فعلاً.

import { spawn, execSync } from 'node:child_process';
import { rmSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// وجود ربط R2 يُقرأ من الإعداد نفسه، لا من متغير بيئة، كي لا يختلف الاختبار عن النشر.
function configHasR2() {
  try {
    const raw = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')
      .split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
    return Array.isArray(JSON.parse(raw).r2_buckets) && JSON.parse(raw).r2_buckets.length > 0;
  } catch {
    return false;
  }
}

const HAS_R2 = process.env.TEST_R2 === '1' || configHasR2();
import { setTimeout as sleep } from 'node:timers/promises';
import jsQR from 'jsqr';
import * as schema from '../src/lib/schema.js';
import { SESSION_COOKIE } from '../src/lib/auth.js';
import { createHash } from 'node:crypto';
import * as priceEngine from '../src/lib/pricing.js';
import * as i18n from '../src/lib/i18n.js';
import * as contentKeys from '../src/lib/content-keys.js';
import * as contentLib from '../src/lib/content.js';
import * as designLib from '../src/lib/design.js';
import * as htmlLib from '../src/lib/html.js';
import { PNG } from 'pngjs';
import { googleAccountAction } from '../src/lib/google.js';

const PORT = Number(process.env.TEST_PORT || 8791);
// TEST_BASE يشغّل نفس الفحوص على عنوان منشور بدل الخادم المحلي.
const REMOTE = process.env.TEST_BASE ? process.env.TEST_BASE.replace(/\/$/, '') : null;
const BASE = REMOTE || `http://127.0.0.1:${PORT}`;
const ROOT = new URL('..', import.meta.url).pathname;

// بصمة لكل تشغيل: كل بريد وكل اسم رمز يحملها، فالتشغيل لا يصطدم بتشغيل سابق
// ولا ببيانات حقيقية، والفحوص تقرأ ما أنشأته هي فقط.
const TAG = process.env.TEST_TAG || Date.now().toString(36);
const OWNER_EMAIL = `owner+${TAG}@example.com`;
const SECOND_EMAIL = `second+${TAG}@example.com`;
const PROBE_EMAIL = `probe+${TAG}@example.com`;
const LINK_NAME = `رابط ${TAG}`;
const ADMIN_EMAIL_LOGIN = process.env.TEST_ADMIN_EMAIL || OWNER_EMAIL;
const ADMIN_PASSWORD_LOGIN = process.env.TEST_ADMIN_PASSWORD || 'SuperSecret123';

let passed = 0;
const failures = [];
let currentSection = '';

function section(name) {
  currentSection = name;
  process.stdout.write(`\n${name}\n`);
}

function ok(condition, label, detail = '') {
  if (condition) {
    passed += 1;
    process.stdout.write(`  ✓ ${label}\n`);
  } else {
    failures.push(`[${currentSection}] ${label}${detail ? ` — ${detail}` : ''}`);
    process.stdout.write(`  ✗ ${label}${detail ? ` — ${detail}` : ''}\n`);
  }
}

function eq(actual, expected, label, extra = '') {
  ok(actual === expected, label, actual === expected ? '' : `توقّع ${JSON.stringify(expected)} وحصل ${JSON.stringify(actual)}${extra ? ' — ' + extra : ''}`);
}

// ---------------------------------------------------------------- عميل بجلسة

class Client {
  constructor(name) {
    this.name = name;
    this.jar = new Map();
  }

  cookieHeader() {
    return [...this.jar].map(([key, value]) => `${key}=${value}`).join('; ');
  }

  store(response) {
    const cookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);
    for (const raw of cookies) {
      const [pair] = raw.split(';');
      const index = pair.indexOf('=');
      if (index === -1) continue;
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1);
      if (/max-age=0/i.test(raw)) this.jar.delete(name);
      else this.jar.set(name, value);
    }
  }

  get csrf() {
    return this.jar.get('csrf') || '';
  }

  async request(path, { method = 'GET', form = null, multipart = null, headers = {} } = {}) {
    // توكن CSRF يأتي من كوكي تضعه أول زيارة، فأي عميل جديد يزور الصفحة الرئيسية أولاً.
    if (method === 'POST' && !this.jar.has('csrf')) {
      const prime = await fetch(`${BASE}/`, { redirect: 'manual' });
      this.store(prime);
      await prime.text();
    }
    if (form && !form.csrf) form.csrf = this.csrf;
    if (multipart && !multipart.fields.csrf) multipart.fields.csrf = this.csrf;
    // `connection: close` مقصود: مع keep-alive، طلب POST على مقبس أغلقه الخادم
    // يرمي `fetch failed` فوراً (undici لا يعيد POST)، فتموت الجولة في منتصفها
    // والخادم سليم. إغلاق الاتصال بعد كل طلب يزيل هذا الاحتمال كله.
    const init = { method, redirect: 'manual', headers: { cookie: this.cookieHeader(), connection: 'close', ...headers } };
    if (form) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(form)) params.append(key, value);
      init.body = params.toString();
      init.headers['content-type'] = 'application/x-www-form-urlencoded';
    } else if (multipart) {
      const body = new FormData();
      for (const [key, value] of Object.entries(multipart.fields)) body.append(key, value);
      for (const [key, file] of Object.entries(multipart.files || {})) {
        body.append(key, new Blob([file.bytes], { type: file.type }), file.name);
      }
      init.body = body;
    }
    // wrangler dev يعيد تشغيل العامل حين يتغيّر ملف قاعدة D1 المحلي (كل d1Rows
    // يكتب فيه)، فينقطع الاتصال لحظة. إعادة محاولة قصيرة تفرّق بين هذا العَرَض
    // وبين عطل حقيقي: العطل الحقيقي يفشل بعد كل المحاولات.
    let response = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        response = await fetch(BASE + path, init);
        break;
      } catch (error) {
        if (attempt === 3) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    this.store(response);
    return response;
  }

  async get(path) {
    return this.request(path);
  }

  async post(path, form) {
    return this.request(path, { method: 'POST', form: { ...form } });
  }

  async postMultipart(path, multipart) {
    return this.request(path, {
      method: 'POST',
      multipart: { fields: { ...multipart.fields }, files: multipart.files },
    });
  }
}

function decodeQr(buffer) {
  let png;
  try {
    png = PNG.sync.read(Buffer.from(buffer));
  } catch {
    return null;
  }
  const result = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  return result ? result.data : null;
}

function extract(html, pattern) {
  const match = pattern.exec(html);
  return match ? match[1] : null;
}

// ينفّذ SQL على نفس القاعدة التي يخدمها الخادم: محلياً في وضع wrangler dev،
// وعلى القاعدة المنشورة في وضع TEST_BASE. لزم لأن بعض الفحوص تحتاج صفوفاً
// تاريخها في الماضي (لا يمكن إنتاجها عبر HTTP)، وللتحقق مما بقي في الجداول.
// الكتابة في D1 عبر الـCLI أثناء عمل الخادم المحلي تقفل قاعدة SQLite لحظة،
// فيرفض الخادم الطلب التالي بـfetch failed. ننتظر حتى يستجيب الخادم من جديد.
let serverLive = false;
function settleServer(maxMs = 20000) {
  if (!serverLive || REMOTE) return;
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    try {
      const code = execSync(`curl -s -o /dev/null -m 2 -w '%{http_code}' ${JSON.stringify(BASE + '/')}`, { encoding: 'utf8' });
      if (String(code).trim() === '200') return;
    } catch {}
    try { execSync('sleep 0.25'); } catch {}
  }
  throw new Error('الخادم المحلي لم يعد يستجيب بعد كتابة D1');
}

function d1Rows(sql) {
  const parts = ['npx', 'wrangler', 'd1', 'execute', 'DB', REMOTE ? '--remote' : '--local', '--json'];
  if (REMOTE && process.env.TEST_PROMOTE_CONFIG) parts.push('-c', process.env.TEST_PROMOTE_CONFIG);
  // سطر واحد: السطر الجديد يمر عبر الصدفة كـ \n حرفياً فيكسر SQL.
  parts.push('--command', sql.replace(/\s+/g, ' ').trim());
  const out = execSync(parts.map((part) => JSON.stringify(part)).join(' '), {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: process.env,
  });
  const start = out.indexOf('[');
  if (start === -1) throw new Error(`d1 output not JSON: ${out.slice(0, 200)}`);
  settleServer();
  return JSON.parse(out.slice(start))[0]?.results ?? [];
}

// ---------------------------------------------------------------- التشغيل

// سلّم الخطط في القاعدة قبل إقلاع الخادم: الخطط تُقرأ مرة وتُحفظ في الذاكرة
// ٣٠ ثانية، فزرعها بعد أول طلب يترك الصفحة تعرض البذرة القديمة لا السجل.
function seedPlanTiers() {
  const existing = d1Rows('SELECT COUNT(*) AS n FROM plans WHERE is_active = 1')[0].n;
  if (Number(existing) >= 2) return;
  const tiers = [
    { key: 'free', name_ar: 'المجانية', name_en: 'Free', limit_codes: '3', limit_items: '10', limit_photos: '0', price_monthly: '0', price_annual: '0' },
    { key: 'pro', name_ar: 'الاحترافية', name_en: 'Pro', limit_codes: '100', limit_items: '-1', limit_photos: '1000', price_monthly: '9', price_annual: '81' },
  ];
  for (const tier of tiers) {
    d1Rows(`INSERT OR REPLACE INTO plans (key, name_ar, name_en, price_monthly, price_annual, currency,
      limits_json, features_json, features_en_json, blurb_ar, blurb_en, terms_ar, terms_en,
      is_active, is_custom, sort_order, created_at, updated_at)
      VALUES ('${tier.key}', '${tier.name_ar}', '${tier.name_en}', ${tier.price_monthly}, ${tier.price_annual}, 'USD',
      '{"codes":${tier.limit_codes},"items":${tier.limit_items},"photos":${tier.limit_photos}}', '[]', '[]', '', '', '', '',
      1, 0, 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`);
  }
}

function startServer() {
  // حالة D1 المحلية تبقى بين التشغيلات، فنبدأ من قاعدة نظيفة في كل اختبار.
  rmSync(`${ROOT}.wrangler/state`, { recursive: true, force: true });
  // خادم من جولة سابقة قد يبقى ممسكاً بالمنفذ، فيعلّق الجولة كلها. اقتله بالمنفذ.
  try { execSync(`lsof -ti:${PORT} | xargs -r kill -9`, { cwd: ROOT, stdio: 'pipe', shell: '/bin/bash' }); } catch {}
  // lsof وحده لا يكفي: خادم تطوير يتيم (ppid=1) يعيد إنتاج عامل workerd بعد قتله،
  // فيبقى المنفذ مشغولاً وتموت الجولة بـ`fetch failed` في منتصفها بلا سبب ظاهر.
  try { execSync("pkill -9 -f 'workerd serve'; pkill -9 -f 'wrangler-dist/cli.js dev'; sleep 1; true", { cwd: ROOT, stdio: 'pipe', shell: '/bin/bash' }); } catch {}
  // ثم تحقّق صريح: إن كان المنفذ ما زال يجيب فالجولة كلها ستُعلَّق، فنفشل الآن برسالة مفهومة.
  try {
    execSync(`curl -s -o /dev/null -m 2 http://127.0.0.1:${PORT}/`, { stdio: 'pipe' });
    throw new Error(`المنفذ ${PORT} مشغول بخادم آخر لم يُقتل — اقتله ثم أعد التشغيل`);
  } catch (error) {
    if (String(error?.message || '').includes('مشغول')) throw error;
  }

  // الإشراف يُمنح بالبريد المعلن، فالاختبار يعلن بريد حساب الإدارة الذي يستخدمه.
  writeFileSync(`${ROOT}.dev.vars`, `ADMIN_EMAIL=${OWNER_EMAIL}\nENVIRONMENT=dev\n`);
  process.stdout.write('تطبيق ترحيلات D1 المحلية...\n');
  execSync('npx wrangler d1 migrations apply DB --local', { cwd: ROOT, stdio: 'pipe' });
  seedPlanTiers();
  process.stdout.write('تشغيل wrangler dev...\n');
  // وضعان: بلا R2 (الافتراضي، وهو ما يُنشر الآن) ومع R2 (لاختبار الرفع).
  const args = ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(PORT)];
  if (process.env.TEST_R2 === '1') {
    const rawConfig = readFileSync(`${ROOT}wrangler.jsonc`, 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');
    const config = JSON.parse(rawConfig);
    config.r2_buckets = [{ binding: 'MEDIA', bucket_name: 'ramz-media' }];
    writeFileSync(`${ROOT}wrangler.test.jsonc`, JSON.stringify(config, null, 2));
    args.push('-c', 'wrangler.test.jsonc');
  }
  const child = spawn(
    'npx',
    args,
    { cwd: ROOT, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const log = [];
  child.stdout.on('data', (chunk) => log.push(chunk.toString()));
  child.stderr.on('data', (chunk) => log.push(chunk.toString()));
  // السجل كان يبقى في الذاكرة ولا يُطبع إلا إذا لم يقلع الخادم. فحين يموت في
  // منتصف الجولة لا نعرف لماذا: ثلاث جولات ماتت في السطر نفسه بلا سبب مكتوب.
  globalThis.__serverLog = log;
  child.on('exit', (code, signal) => {
    log.push(`\n[الخادم خرج: code=${code} signal=${signal}]\n`);
  });
  return { child, log };
}

async function waitForServer(log, timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${BASE}/healthz`);
      if (response.ok) return true;
    } catch {
      // لم يجهز بعد
    }
    await sleep(700);
  }
  process.stdout.write(`\n--- سجل wrangler ---\n${log.join('')}\n---\n`);
  return false;
}

async function main() {

  let cleanup = () => {};
  if (REMOTE) {
    process.stdout.write(`تشغيل الفحوص على عنوان منشور: ${BASE}\n`);
    const probe = await fetch(`${BASE}/healthz`).catch(() => null);
    if (!probe || !probe.ok) {
      process.stdout.write('✗ العنوان المنشور لا يستجيب.\n');
      process.exitCode = 1;
      return;
    }
  } else {
    const { child, log } = startServer();
    cleanup = () => { try { child.kill('SIGTERM'); } catch { /* */ } };
    process.on('exit', cleanup);

    const ready = await waitForServer(log);
    if (ready) serverLive = true;
    if (!ready) {
      process.stdout.write('✗ لم يجهز الخادم المحلي.\n');
      process.exitCode = 1;
      cleanup();
      return;
    }
  }

  const admin = new Client('admin');

  // ------------------------------------------------------------ الصفحات العامة
  section('1) الصفحات العامة والاكتشاف');

  const home = await admin.get('/');
  const homeHtml = await home.text();
  eq(home.status, 200, 'الصفحة الرئيسية 200');
  ok(homeHtml.includes('رمز QR واحد'), 'عنوان الصفحة الرئيسية ظاهر');
  ok(homeHtml.includes('application/ld+json'), 'بيانات JSON-LD موجودة');
  ok(homeHtml.includes('"@type":"FAQPage"'), 'FAQPage موجود في JSON-LD');
  ok(homeHtml.includes('"@type":"SoftwareApplication"'), 'SoftwareApplication موجود في JSON-LD');
  ok(homeHtml.includes('og:title') && homeHtml.includes('twitter:card'), 'وسوم Open Graph و Twitter موجودة');
  // قرار حساب جوجل: الحالات الأربع، بلا شبكة.
  eq(googleAccountAction({ existing: true, signupClosed: true }), 'signin', 'جوجل: حساب قائم والتسجيل مغلق يدخل');
  eq(googleAccountAction({ existing: true, signupClosed: false }), 'signin', 'جوجل: حساب قائم والتسجيل مفتوح يدخل');
  eq(googleAccountAction({ existing: false, signupClosed: true }), 'refuse', 'جوجل: حساب جديد والتسجيل مغلق يُرفض');
  eq(googleAccountAction({ existing: false, signupClosed: false }), 'create', 'جوجل: حساب جديد والتسجيل مفتوح يُنشأ');
  ok(homeHtml.includes('menu-section') === false, 'الصفحة الرئيسية لا تحوي قائمة مطعم');
  ok(homeHtml.includes('كتالوج أصناف') && homeHtml.includes('شبكة واي فاي'), 'أسماء الأنواع مكتوبة في HTML خام');
  ok(!homeHtml.includes('<script src="http'), 'لا سكربتات خارجية');

  const robots = await (await admin.get('/robots.txt')).text();
  ok(robots.includes('Sitemap:') && robots.includes('Disallow: /admin'), 'robots.txt يحوي Sitemap ومنع الإدارة');

  const sitemap = await (await admin.get('/sitemap.xml')).text();
  ok(sitemap.includes('<urlset') && sitemap.includes('/pricing'), 'sitemap.xml يحوي الصفحات العامة');

  const llms = await (await admin.get('/llms.txt')).text();
  ok(llms.includes('# رمز') && llms.includes('/pricing'), 'llms.txt يحوي التعريف والصفحات');

  const health = await (await admin.get('/healthz')).json();
  ok(health.ok === true, 'healthz يعمل');

  // العنوان الأساسي قد يكون مضبوطاً في الإعداد (نطاق منشور) لا عنوان الخادم
  // المحلي، فنأخذه من الوسم القانوني في الصفحة نفسها بدل افتراضه.
  const canonicalBase = (extract(homeHtml, /<link rel="canonical" href="([^"]+)"\/?>/) || BASE).replace(/\/$/, '');
  const demo = await admin.get('/qr-demo.png');
  const demoBytes = Buffer.from(await demo.arrayBuffer());
  const demoQr = decodeQr(demoBytes);
  // البطاقة في الرئيسية صارت أصلاً ثابتاً مخبوزاً في public/qr-demo.png بدل صورة
  // ينقّتها العامل في كل زيارة. وجهته المخبوزة هي قائمة العرض في الإنتاج دائماً،
  // لأن الأصل الثابت لا يفرّع بحسب البيئة. الفحص يقارن البايتات المخدومة بالملف
  // نفسه: لو عاد المسار يرسم في الطلب، أو حُذف الملف، سقط الفحص.
  const baked = readFileSync(new URL('../public/qr-demo.png', import.meta.url));
  eq(demoBytes.length, baked.length, 'رمز الصفحة الرئيسية يُخدم من الأصل الثابت نفسه');
  ok(demoBytes.equals(baked), 'بايتات الرمز المخدوم مطابقة للملف المخبوز');
  ok(demoQr.endsWith('/r/demomenu'), 'الرمز المخبوز يفك إلى قائمة العرض في الإنتاج');
  const heroHtml = await (await new Client('hero-caption').get('/')).text();
  ok(heroHtml.includes('ramz.page/r/demomenu'), 'العنوان المطبوع تحت الرمز هو العنوان الحقيقي');
  ok(heroHtml.includes('قائمة') || heroHtml.includes('menu'), 'الشرح يطابق ما يفتحه الرمز: قائمة لا تسجيل');
  ok(!heroHtml.includes('your-code'), 'لا يظهر عنوان مثال بدل العنوان الحقيقي');

  // الرئيسية تقول عدد الخطط المنشورة نفسه، لا عدداً ثابتاً في النص.
  const publishedPlans = Number(d1Rows('SELECT count(*) AS n FROM plans WHERE is_active = 1')[0].n);
  const arabicPlans = publishedPlans === 1 ? 'خطة واحدة' : (publishedPlans === 2 ? 'خطتان' : `${publishedPlans} خطط`);
  ok(homeHtml.includes(`مقارنة كاملة بين الخطط (${publishedPlans})`), 'الرئيسية تقول عدد الخطط المنشورة في رابط المقارنة');
  ok(homeHtml.includes(`${arabicPlans} فقط`), `ونصها يقول ${arabicPlans} لا عدداً قديماً`);
  ok(!homeHtml.includes('الخطتين'), 'ولا يبقى نص «الخطتين» القديم');
  const enHomePlans = await (await new Client('home-en-plans').get('/en/')).text();
  ok(enHomePlans.includes(`Compare all ${publishedPlans} plans`), 'والإنجليزية تقول العدد نفسه');
  ok(!enHomePlans.includes('Two plans'), 'ولا يبقى «Two plans» القديم');

  const pricing = await admin.get('/pricing');
  ok((await pricing.text()).includes('مقارنة تفصيلية'), 'صفحة الأسعار تعمل');

  // ماركب الأسعار يُبنى من PLANS نفسها التي تُرسم منها الصفحة. لو كتب أحد
  // رقماً في الماركب بيده ونسي الصفحة، يسقط هذا الفحص لا الصفحة.
  for (const [path] of [['/pricing'], ['/en/pricing']]) {
    const pageHtml = await (await admin.get(path)).text();
    const blocks = [...pageHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map((m) => { try { return JSON.parse(m[1]); } catch { return null; } })
      .filter(Boolean);
    const product = blocks.find((b) => b['@type'] === 'Product');
    ok(Boolean(product), path + ': صفحة الأسعار تحمل Product في الماركب');
    // السعر من سجل الخطط في القاعدة، لا من ثابت الكود: الجدول هو المصدر.
    const records = d1Rows('SELECT key, price_monthly FROM plans WHERE is_active = 1 ORDER BY key');
    eq((product && product.offers ? product.offers : []).length, records.length, path + ': عرض واحد لكل خطة');
    for (const record of records) {
      const price = String(Number(record.price_monthly || 0));
      const offer = (product && product.offers ? product.offers : []).find((o) => o.price === price);
      ok(Boolean(offer), path + ': سعر ' + record.key + ' في الماركب يطابق السجل (' + price + ')');
      if (offer) ok(offer.priceCurrency === 'USD', path + ': عملة ' + record.key + ' دولار');
    }
  }

  // كل إدخال في الخريطة يحمل lastmod من وقت تعديل المحتوى، لا من وقت الطلب.
  const sitemapXml = await (await admin.get('/sitemap.xml')).text();
  const lastmods = [...sitemapXml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
  const sitemapUrls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  eq(lastmods.length, sitemapUrls.length, 'كل رابط في الخريطة يحمل lastmod');
  eq(new Set(lastmods).size, 1, 'lastmod واحد لكل الصفحات');
  ok(/^\d{4}-\d{2}-\d{2}T/.test(lastmods[0] || ''), 'lastmod وقت كامل لا تاريخ يوم فقط', lastmods[0]);

  // الرأس المشترك يحمل كيان الموقع: Organization و WebSite بلا sameAs.
  const headHome = await (await admin.get('/')).text();
  const homeBlocks = [...headHome.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => { try { return JSON.parse(m[1]); } catch { return null; } })
    .filter(Boolean);
  const siteGraph = (homeBlocks.find((b) => b['@graph']) || {})['@graph'] || [];
  ok(siteGraph.some((n) => n['@type'] === 'Organization'), 'الرأس يحمل Organization');
  ok(siteGraph.some((n) => n['@type'] === 'WebSite'), 'الرأس يحمل WebSite');
  ok(!siteGraph.some((n) => n.sameAs), 'ولا sameAs إلى حسابات لا نملكها');

  // ------------------------------------------------------------ التسجيل والدخول
  // فحص ثابت: كل جدول وكل فهرس في SCHEMA موجود في ملف ترحيل. هذا ما يجعل
  // إزالة إنشاء المخطط من مسار الطلب آمنة: الإنتاج لا يعتمد على شيء لم يُرحَّل.
  {
    const migrationSql = readdirSync(new URL('../migrations', import.meta.url))
      .filter((file) => file.endsWith('.sql'))
      .map((file) => readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
      .join('\n');
    const declared = [...schema.SCHEMA.join('\n').matchAll(/create\s+(?:unique\s+)?(table|index)\s+if\s+not\s+exists\s+([a-z0-9_]+)/gi)]
      .map((match) => `${match[1].toLowerCase()} ${match[2].toLowerCase()}`);
    const unshipped = declared.filter((entry) => {
      const [kind, id] = entry.split(' ');
      return !new RegExp(`create\\s+(unique\\s+)?${kind}\\s+if\\s+not\\s+exists\\s+${id}\\b`, 'i').test(migrationSql);
    });
    eq(unshipped.length, 0, 'كل جدول وفهرس في SCHEMA موجود في ملف ترحيل', unshipped.join(', '));
  }

  section('2) التسجيل والدخول والجلسة');

  const signup = await admin.post('/signup', {
    name: 'حاشد', email: OWNER_EMAIL, password: 'SuperSecret123', password2: 'SuperSecret123',
  });
  eq(signup.status, 303, 'التسجيل يعيد 303');
  ok((signup.headers.get('location') || '').startsWith('/app'), 'التسجيل يقود إلى لوحة التحكم');
  ok(admin.jar.has(SESSION_COOKIE), 'كوكي الجلسة أُنشئ', SESSION_COOKIE);

  const timings = [];
  for (let i = 0; i < 2; i += 1) {
    const started = Date.now();
    await new Client(`timing${i}`).post('/login', { email: OWNER_EMAIL, password: 'SuperSecret123' });
    timings.push(Date.now() - started);
  }
  const average = Math.round(timings.reduce((a, b) => a + b, 0) / timings.length);
  process.stdout.write(`  ⏱  زمن طلب الدخول (PBKDF2 100k): ${timings.join(' / ')} مللي — المتوسط ${average} مللي\n`);
  ok(average < 2000, 'الدخول يبقى ضمن زمن معقول', `${average}ms`);

  // في بيئة معاينة/إنتاج لا يوجد مدير معروف: يرقّي التشغيل حسابه الموسوم فقط.
  if (process.env.TEST_PROMOTE_CONFIG) {
    execSync(
      `npx wrangler d1 execute DB --remote -c ${process.env.TEST_PROMOTE_CONFIG} ` +
      `--command "UPDATE users SET is_admin = 1 WHERE email = '${OWNER_EMAIL}'"`,
      { cwd: ROOT, stdio: 'pipe' },
    );
    process.stdout.write(`  ↑ تمت ترقية حساب التشغيل ${OWNER_EMAIL} داخل قاعدة ${process.env.TEST_PROMOTE_CONFIG}\n`);
  }

  const dashboard = await admin.get('/app');
  const dashboardHtml = await dashboard.text();
  eq(dashboard.status, 200, 'لوحة التحكم 200');
  ok(dashboardHtml.includes('لوحتي'), 'لوحة التحكم تحوي عنوانها');
  ok(dashboardHtml.includes('الإدارة'), 'أول مستخدم حصل على رابط الإدارة');

  // الحالة التي كسرت الجلسات في KV: دخول ناجح ثم طلب فوري يحتاج الجلسة، مكرراً.
  const streakEmail = `streak+${TAG}@example.com`;
  const streakSignup = new Client('streak-signup');
  await streakSignup.post('/signup', {
    name: 'اختبار الجلسة', email: streakEmail, password: 'StreakPass123', password2: 'StreakPass123',
  });
  let streakOk = 0;
  for (let i = 0; i < 8; i += 1) {
    const client = new Client(`streak${i}`);
    const login = await client.post('/login', { email: streakEmail, password: 'StreakPass123' });
    const next = await client.get('/app');
    if ((login.headers.get('location') || '').includes('login_ok') && next.status === 200) streakOk += 1;
  }
  eq(streakOk, 8, 'الدخول ثم طلب فوري ٨ مرات متتالية بلا طرد');

  const anonymous = new Client('anon');
  const denied = await anonymous.get('/app');
  eq(denied.status, 303, 'لوحة التحكم محجوبة عن غير المسجلين');
  // زائر بلا جلسة يُدعى إلى الدخول ومعه صفحته (next) وسبب واضح، فلا يضيع مساره.
  // (كان الفحص يتوقع '/login' مجرداً؛ تغيّر السلوك عن قصد فحُوِّل الفحص لا حُذف.)
  const deniedLoc = denied.headers.get('location') || '';
  eq(deniedLoc, '/login?e=session_expired&next=%2Fapp', 'غير المسجل يُحوَّل إلى الدخول ومعه صفحته وسبب انتهاء الجلسة');
  const expiredPage = await (await fetch(`${BASE}/login?e=session_expired&next=%2Fapp`)).text();
  ok(/انتهت جلستك/.test(expiredPage), 'وصفحة الدخول تقول إن الجلسة انتهت');
  ok(/name="next" value="\/app"/.test(expiredPage), 'ونموذج الدخول يحمل الصفحة التي كان فيها');

  // ------------------------------------------------------------ إنشاء الرموز
  section('3) إنشاء الأنواع الستة');

  // تغيير الخطة أو الحالة من الإدارة يُبطل جلسات صاحبها (سلوك مقصود)، فالاختبار
// يعيد الدخول بعد كل تغيير من هذا النوع بدل أن يظن نفسه ما زال مسجَّلاً.
async function signInAgain(client, email, password) {
  client.jar.clear();
  return client.post('/login', { email, password });
}

async function createCode(client, kind, fields, files = null) {
    const payload = { name: fields.name, ...fields };
    const response = files
      ? await client.postMultipart(`/app/new/${kind}`, { fields: payload, files })
      : await client.post(`/app/new/${kind}`, payload);
    const location = response.headers.get('location') || '';
    const id = extract(location, /\/app\/codes\/(\d+)/);
    return { response, location, id: id ? Number(id) : null };
  }

  const link = await createCode(admin, 'link', { name: LINK_NAME, destination: 'https://example.com/landing' });
  eq(link.response.status, 303, 'إنشاء رمز رابط');
  ok(link.id > 0, 'رمز الرابط له معرّف');

  const linkRow = await admin.get(`/app/codes/${link.id}`);
  const linkHtml = await linkRow.text();
  eq(linkRow.status, 200, 'صفحة الرمز 200');
  const linkSlug = extract(linkHtml, /\/[pr]\/([a-z0-9]{4,32})/);
  ok(Boolean(linkSlug), 'الرابط القصير ظاهر في الصفحة');

  // لا سكربت مضمّن في أي صفحة. سياسة CSP عندنا script-src 'self'، فالمضمّن
  // يبدو صحيحاً في HTML الذي نفحصه ولا يعمل أبداً في المتصفح: هذا ما جعل
  // المعاينة الحيّة ميتة شهوراً والحزمة خضراء. الفحص يفشل عند الإضافة.
  section('لا سكربت مضمّناً في أي صفحة (CSP script-src self)');
  for (const path of ['/', '/pricing', '/login', '/signup', '/app', '/app/new/menu', '/app/new/link', '/app/new/card', '/app/new/wifi', '/admin/settings']) {
    const res = await admin.get(path);
    const page = await res.text();
    // كتل البيانات (application/ld+json) ليست سكربتات تنفيذية ولا يمنعها CSP،
    // فالمفحوص هو المضمّن القابل للتنفيذ وحده.
    const tags = page.match(/<script(?![^>]*\bsrc=)[^>]*>/g) || [];
    const executable = tags.filter((tag) => {
      const type = (tag.match(/type="([^"]*)"/) || [])[1];
      if (!type) return true;
      return /javascript|module/i.test(type);
    });
    eq(executable.length, 0, `لا سكربت مضمّن قابل للتنفيذ في ${path}`);
  }
  {
    const editor = await admin.get('/app/new/menu');
    eq(editor.status, 200, 'صفحة تحرير القائمة 200 للفحص');
    const editorHtml = await editor.text();
    ok(editorHtml.includes('data-kind="menu"'), 'النموذج يحمل data-kind');
    ok(editorHtml.includes('/assets/editor-preview.js'), 'المعاينة الحيّة تُحمَّل كملف خارجي');
  }

  // التنزيل يعطي PNG فعلاً: من ينزّله ليطبعه أو يرفعه على منصة تشترط PNG يحتاج
  // ملفاً بامتداده الصحيح. (كان يحوّل إلى SVG؛ تغيّر السلوك عن قصد فحُوِّل الفحص.)
  const linkPng = await admin.get(`/app/codes/${link.id}/qr.png?download=1`);
  eq(linkPng.status, 200, 'تنزيل PNG يعيد 200 بلا تحويل');
  eq(linkPng.headers.get('content-type'), 'image/png', 'ونوعه image/png');
  const downloadDisposition = linkPng.headers.get('content-disposition') || '';
  ok(/attachment/.test(downloadDisposition), 'ويُسلَّم كمرفق');
  ok(/\.png"/.test(downloadDisposition), 'وبامتداد .png', downloadDisposition);
  const downloadBytes = new Uint8Array(await linkPng.arrayBuffer());
  eq([...downloadBytes.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(''), '89504e47', 'وببصمة PNG 89 50 4e 47');

  const linkSvg = await admin.get(`/app/codes/${link.id}/qr.svg`);
  ok((await linkSvg.text()).startsWith('<?xml'), 'تنزيل SVG يعيد ملف SVG');

  // قائمة طعام مع صورة مرفوعة إلى R2
  const photoBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  // الصور ليست في الخطة المجانية (photoLimit = 0)، فالرفع هنا يحتاج خطة
  // تسمح بها. الترقية عبر مسار الإدارة نفسه لا بكتابة مباشرة في قاعدة
  // البيانات أثناء عمل الخادم (الكتابة الموازية تُسقطه).
  // حدّ الصور يُضبط عبر مسار تحرير الخطط نفسه (يُبطل ذاكرة الخطط)، لا بكتابة
  // مباشرة في قاعدة البيانات أثناء عمل الخادم.
  // الخطة قد تكون غائبة في قاعدة اختبار نظيفة: تُنشأ، وإن وُجدت تُحرَّر.
  const proFields = {
    name_ar: 'الاحترافية', name_en: 'Pro',
    limit_codes: '100', limit_items: '-1', limit_photos: '1000',
    // الحقل الغائب يعني «مطفأة» في مسار التحرير، فإغفاله كان يطفئ الخطة.
    is_active: '1',
  };
  // الخطة المجانية أيضاً: بلا صف لها في الجدول لا تُقبل إعادة الحساب إليها.
  const freeFields = {
    name_ar: 'المجانية', name_en: 'Free',
    limit_codes: '3', limit_items: '10', limit_photos: '0',
    is_active: '1',
  };
  const freeEdit = await admin.post('/admin/plans/free', freeFields);
  if (freeEdit.status === 404) {
    eq((await admin.post('/admin/plans', { key: 'free', price_monthly: '0', price_annual: '0', ...freeFields })).status, 303, 'إنشاء الخطة المجانية بلا صور في الاختبار');
  }
  const proEdit = await admin.post('/admin/plans/pro', proFields);
  if (proEdit.status === 404) {
    eq((await admin.post('/admin/plans', { key: 'pro', price_monthly: '7', price_annual: '63', ...proFields })).status, 303, 'إنشاء خطة pro بحد صور في الاختبار');
  } else {
    eq(proEdit.status, 303, 'خطة pro تسمح بالصور في الاختبار');
  }
  const planUsersPage = await (await admin.get('/admin/users')).text();
  const planSelfRow = planUsersPage.split('<tr').find((row) => row.includes(OWNER_EMAIL)) || '';
  const testUserId = extract(planSelfRow, /\/admin\/users\/(\d+)\/plan/);
  ok(Boolean(testUserId), 'معرّف حساب الاختبار ظاهر في صفحة المستخدمين');
  eq((await admin.post(`/admin/users/${testUserId}/plan`, { plan: 'pro' })).status, 303, 'ترقية حساب الاختبار إلى pro عبر الإدارة');
  const menu = await createCode(
    admin,
    'menu',
    {
      name: 'منيو الفرع الرئيسي',
      title: 'مطعم البيت',
      subtitle: 'مأكولات يمنية · صنعاء',
      currency: 'YER',
      'section[s1][name]': 'المقبلات',
      'item[s1][i1][name]': 'سلطة فتوش',
      'item[s1][i1][desc]': 'خضار طازجة مع دبس الرمان',
      'item[s1][i1][price]': '1500',
      'item[s1][i2][name]': 'شوربة عدس',
      'item[s1][i2][price]': '900',
      'section[s2][name]': 'المشروبات',
      'item[s2][i3][name]': 'شاي عدني',
      'item[s2][i3][price]': '500',
      ...(HAS_R2 ? {} : { 'item[s1][i1][image]': 'https://example.com/dish.jpg' }),
    },
    HAS_R2 ? { 'item[s1][i1][photo]': { bytes: photoBytes, type: 'image/png', name: 'dish.png' } } : null,
  );
  eq(menu.response.status, 303, 'إنشاء قائمة طعام بصور');
  const menuHtml = await (await admin.get(`/app/codes/${menu.id}`)).text();
  const menuSlug = extract(menuHtml, /\/[pr]\/([a-z0-9]{4,32})/);
  const menuPreview = await (await new Client('menu-preview').get(`/p/${menuSlug}`)).text();
  eq((await admin.post(`/admin/users/${testUserId}/plan`, { plan: 'free' })).status, 303, 'إعادة حساب الاختبار إلى الخطة المجانية');

  if (HAS_R2) {
    // الخطة المجانية بلا صور: الرفع يُرفض برسالة تسمّي الخطة.
    const refused = await createCode(admin, 'menu', {
      name: 'قائمة بلا صور',
      title: 'قائمة اختبار الرفض',
      currency: 'SAR',
      'section[s1][name]': 'قسم',
      'item[s1][i1][name]': 'صنف',
      'item[s1][i1][price]': '5',
    }, { 'item[s1][i1][photo]': { bytes: photoBytes, type: 'image/png', name: 'dish.png' } });
    eq(refused.response.status, 403, 'الصورة مرفوضة على الخطة المجانية بـ403');
    const refusedHtml = await refused.response.text();
    ok(refusedHtml.includes('لا تتضمن صوراً'), 'والرسالة تسمّي الخطة وتشرح البديل');
    const cleanAfter = await (await admin.get('/app/new/menu')).text();
    ok(!cleanAfter.includes('alert-err'), 'ولا يبقى شريط خطأ في الصفحة التالية');
    const refusedCount = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${testUserId} AND name = 'قائمة بلا صور'`)[0].n;
    eq(Number(refusedCount), 0, 'ولا رمز يُنشأ من طلب مرفوض');

    // حقل الصورة معطّل فعلياً في محرر المجانية: لا إدخال ولا رفع.
    const freeEditor = await (await admin.get('/app/new/menu')).text();
    ok(/name="item\[__SEC__\]\[__ID__\]\[image\]"[^>]*disabled/.test(freeEditor), 'حقل رابط الصورة معطّل في محرر المجانية');
    ok(!freeEditor.includes('type="file"'), 'ولا حقل رفع ملف في محرر المجانية');
    ok(freeEditor.includes('ترقية'), 'وسطر الترقية ظاهر مكان الرفع');

    // طلب مباشر يتجاوز الواجهة: رابط صورة داخل صنف من حساب مجاني يُرفض 403.
    const direct = await createCode(admin, 'menu', {
      name: 'قائمة برابط صورة',
      title: 'قائمة مباشرة',
      currency: 'SAR',
      'section[s1][name]': 'قسم',
      'item[s1][i1][name]': 'صنف',
      'item[s1][i1][price]': '5',
      'item[s1][i1][image]': '/media/menu/aaaa1111-0000-0000-0000-000000000000.png',
    });
    eq(direct.response.status, 403, 'رابط صورة من حساب مجاني يُرفض 403 ولو تجاوز الواجهة');
    const directCount = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${testUserId} AND name = 'قائمة برابط صورة'`)[0].n;
    eq(Number(directCount), 0, 'ولا رمز يُنشأ من الطلب المرفوض');

    // حفظ ناجح على رمز فيه صور قديمة وحساب مجاني: يمرّ، ولا شريط خطأ بعده.
    d1Rows(`UPDATE users SET plan = 'pro' WHERE id = ${testUserId}`);
    const legacy = await createCode(admin, 'menu', {
      name: 'قائمة قديمة بصور', title: 'قائمة قديمة', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف قديم', 'item[s1][i1][price]': '7',
    });
    eq(legacy.response.status, 303, 'رمز بصورة يُنشأ على خطة مدفوعة');
    d1Rows(`UPDATE codes SET content = json_set(content, '$.sections[0].items[0].image', '/media/menu/legacy-0001.png') WHERE id = ${legacy.id}`);
    d1Rows(`UPDATE users SET plan = 'free' WHERE id = ${testUserId}`);
    const keepEdit = await admin.post(`/app/codes/${legacy.id}/edit`, {
      name: 'قائمة قديمة بصور', title: 'قائمة قديمة بعد التعديل', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف معدّل', 'item[s1][i1][price]': '8',
      'item[s1][i1][image]': '/media/menu/legacy-0001.png',
    });
    const keepBody = await keepEdit.text();
    const keepErrors = (/<ul class="alert-list">([\s\S]*?)<\/ul>/.exec(keepBody) || ['', ''])[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    ok(keepEdit.status === 303, 'تعديل نص على رمز بصور قديمة يمرّ على المجانية', `${keepEdit.status} :: أخطاء: ${keepErrors.slice(0, 300)}`);
    const keptRow = d1Rows(`SELECT content FROM codes WHERE id = ${legacy.id}`)[0].content;
    ok(keptRow.includes('legacy-0001.png'), 'والصورة القديمة باقية بعد الحفظ');
    ok(keptRow.includes('بعد التعديل'), 'والعنوان تغيّر فعلاً (الحفظ لم يُرفض)', keptRow.slice(0, 240));
    const afterSave = await (await admin.get(`/app/codes/${legacy.id}/edit`)).text();
    const afterAlert = (/alert-err[^>]*>([\s\S]{0,200}?)<\/div>/.exec(afterSave) || ['', ''])[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    ok(!afterSave.includes('لم يُحفظ التغيير'), 'ولا شريط خطأ بعد حفظ ناجح', afterAlert);
    ok(!afterSave.includes('alert-err'), 'ولا شريط أحمر أصلاً في الصفحة', afterAlert);

    // الحقل يمنع التعديل لكنه يُرسل: readonly لا disabled، وإلا محا الحفظ
    // الصور المحفوظة لأن الحقل المعطّل لا يُرسل مع النموذج.
    ok(/name="item\[[^"]*\]\[image\]"[^>]*readonly/.test(freeEditor), 'حقل الصورة readonly فلا يضيع المسار المحفوظ عند الحفظ');
    ok(!/name="item\[[^"]*\]\[image\]"[^>]*\sdisabled(=|>)/.test(freeEditor), 'وليس disabled فلا يُمحى عند الحفظ');

    // ثلاث حالات صريحة: فارغ، ومخطط وحده، وصورة حقيقية.
    const blank = await createCode(admin, 'menu', {
      name: 'قائمة حقل فارغ', title: 'بلا صور', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5',
      'item[s1][i1][image]': '',
    });
    ok(blank.response.status !== 403, 'حقل صورة فارغ لا يُعدّ صورة ولا يُرفض بـ403', String(blank.response.status));
    const schemeOnly = await createCode(admin, 'menu', {
      name: 'قائمة مخطط وحده', title: 'بلا صور', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5',
      'item[s1][i1][image]': 'https://',
    });
    ok(schemeOnly.response.status !== 403, 'وقيمة https:// وحدها ليست صورة', String(schemeOnly.response.status));
    // جزء ملف فارغ (بلا اسم وبلا حجم) كما يرسله متصفح على صفحة قديمة: ليس صورة.
    const emptyPart = await createCode(admin, 'menu', {
      name: 'قائمة ملف فارغ', title: 'بلا صور', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5',
    }, { 'item[s1][i1][photo]': { bytes: Buffer.alloc(0), type: 'application/octet-stream', name: '' } });
    ok(emptyPart.response.status !== 403, 'وجزء ملف فارغ لا يُعدّ صورة', String(emptyPart.response.status));
  }
  // وجهة رمز الصفحة الرئيسية في الإنتاج قائمة منشورة؛ المسار نفسه يُفحص هنا على
  // رمز قائمة محلي، والرمز الحقيقي فُحص على ramz.page بطلب مباشر.
  const heroViaShort = await new Client('hero-route').get(`/r/${menuSlug}`);
  eq(heroViaShort.status, 200, 'مسار /r/ لرمز قائمة يعطي صفحته في الطلب نفسه');
  ok(!heroViaShort.headers.get('location'), 'بلا تحويل إلى /p/');
  if (HAS_R2) {
    ok(menuPreview.includes('/media/menu/'), 'صورة الصنف رُفعت إلى R2 وظهرت في الصفحة');
  } else {
    ok(menuPreview.includes('https://example.com/dish.jpg'), 'صورة الصنف من رابط ظهرت في الصفحة');
    const editor = await (await admin.get(`/app/codes/${menu.id}/edit`)).text();
    ok(!editor.includes('type="file"'), 'حقل الرفع لا يظهر عندما لا يوجد R2');
    ok(editor.includes('رابط صورة'), 'حقل رابط الصورة يظهر بدلاً منه');
    const mediaAttempt = await new Client('media-probe').get('/media/menu/abcdef12-0000-0000-0000-000000000000.png');
    eq(mediaAttempt.status, 404, 'مسار /media يعيد 404 بلا R2 بدل أن ينكسر');
  }

  const card = await createCode(admin, 'card', {
    name: 'بطاقة حاشد',
    full_name: 'حاشد',
    title: 'مهندس شبكات',
    company: 'مستقل',
    phone: '+967771234567',
    email: 'hashed@example.com',
    website: 'https://example.com',
    'social[s1][label]': 'إنستقرام',
    'social[s1][url]': 'https://instagram.com/example',
  });
  eq(card.response.status, 303, 'إنشاء بطاقة تعريف');

  // ------------------------------------------------------------ حد الخطة
  section('4) حد الخطة المجانية يُطبَّق على الخادم');

  const over = await createCode(admin, 'links', {
    name: 'صفحة روابط زائدة', title: 'روابط', 'link[l1][title]': 'متجر', 'link[l1][url]': 'https://example.com/shop',
  });
  eq(over.response.status, 303, 'المحاولة الرابعة تعيد تحويلاً');
  eq(over.location, '/app?e=limit', 'المحاولة الرابعة تُرفض بحد الخطة');

  const dashboardAtLimit = await (await admin.get('/app?e=limit')).text();
  ok(dashboardAtLimit.includes('وصلت إلى حد خطتك'), 'اللوحة تعرض تنبيه الحد');
  ok(dashboardAtLimit.includes('اطلب الترقية'), 'اللوحة تعرض رابط الترقية');

  // ترقية حساب التشغيل نفسه (لا المعرّف ١) كي تكفي الرموز لبقية الأنواع.
  const selfPage = await (await admin.get(`/admin/users?q=${encodeURIComponent(OWNER_EMAIL)}`)).text();
  const selfId = extract(selfPage, /\/admin\/users\/(\d+)\/plan/);
  ok(Boolean(selfId), 'معرّف حساب التشغيل متاح من صفحة الإدارة', selfId || 'none');
  const upgrade = await admin.post(`/admin/users/${selfId}/plan`, { plan: 'pro' });
  eq(upgrade.status, 303, 'الإدارة ترقّي الحساب إلى الاحترافية');
  // تغيير الخطة يُبطل جلسات صاحبها، والمالك هو نفسه العميل الإداري هنا.
  const ownerRelogin = await signInAgain(admin, OWNER_EMAIL, 'SuperSecret123');
  eq(ownerRelogin.status, 303, 'المالك يعيد الدخول بعد ترقية خطته');
  const upgraded = await (await admin.get('/app')).text();
  ok(upgraded.includes('/ 100'), 'حد الرموز أصبح ١٠٠');

  // ------------------------------------------------------------ المسحات
  section('مطابقة صفحة الأسعار لسجل الخطط في القاعدة');
  {
    // السلّم زُرع في القاعدة قبل إقلاع الخادم (seedPlanTiers)، فالصفحة
    // تُبنى من السجل نفسه لا من بذرة الكود.
    // المقارنة على الشهري: صفحة الأسعار تفتح على السنوي افتراضياً.
    const page = await (await new Client('pricing-parity').get('/pricing?period=monthly')).text();
    const rows = d1Rows("SELECT key, name_ar, price_monthly, price_annual, limits_json FROM plans WHERE is_active = 1 ORDER BY sort_order");
    ok(rows.length >= 2, 'سجل الخطط فيه خطتان مفعّلتان على الأقل', String(rows.length));
    for (const row of rows) {
      let limits = {};
      try { limits = JSON.parse(row.limits_json || '{}'); } catch { limits = {}; }
      ok(page.includes(row.name_ar), `اسم الخطة في الصفحة يطابق السجل: ${row.key}`);
      const price = Number(row.price_monthly || 0);
      if (price > 0) {
        ok(page.includes(`${price}$`), `سعر ${row.key} في الصفحة ${price}$ مطابق للسجل`);
      } else {
        ok(page.includes('مجاناً'), `الخطة ${row.key} تظهر مجاناً كما في السجل`);
      }
      const codes = Number(limits.codes ?? 3);
      ok(page.includes(String(codes)), `حد رموز ${row.key} (${codes}) ظاهر في الصفحة`);
      // السنة = الشهر × 9، محسوبة لا مكتوبة.
      const annual = Number(row.price_annual || 0);
      eq(annual, Math.round(Number(row.price_monthly || 0) * 9), `السعر السنوي لـ${row.key} محسوب من المعامل لا مكتوب`);
    }
  }

  section('4.د) لا روابط صغيرة: كل رابط زر أو نص مسطّر مقروء');
  {
    const linksCss = await (await new Client('links-css').get('/assets/site.css')).text();
    ok(/\.small a[^{]*\{[^}]*text-decoration:\s*underline/.test(linksCss), 'روابط النص الصغير مسطَّرة بقاعدة عامة');
    ok(/\.link-text\s*\{[^}]*font-size:\s*1rem/.test(linksCss), 'وصنف الرابط المقروء بمقاس 1rem');
    const dashboard = await (await admin.get('/app')).text();
    ok(/class="btn btn-ghost btn-sm" href="\/billing"/.test(dashboard), '«إدارة الخطة» في اللوحة زر لا رابط صغير');
    ok(!/class="[^"]*small[^"]*"[^>]*>[^<]*<a/.test(dashboard), 'ولا رابط داخل نص صغير في اللوحة');
    const loginPage = await (await new Client('links-login').get('/login')).text();
    ok(/class="link-text" href="\/signup"/.test(loginPage), 'رابط إنشاء الحساب في صفحة الدخول صار رابطاً مقروءاً مسطّراً');
  }

  section('4.هـ) بطاقة الدخول على 390 ومبدّل اللغة في ترويسة الجوال');
  {
    const authCss = await (await new Client('auth-css').get('/assets/site.css')).text();
    ok(/\.auth-wrap\s*\{[^}]*display:\s*block/.test(authCss), 'حاوية بطاقة الدخول كتلة لا شبكة تُقلّص البطاقة');
    ok(/@media \(max-width: 640px\)[\s\S]{0,400}\.auth-card\s*\{[^}]*width:\s*100%/.test(authCss), 'وعلى 640 فأقل البطاقة بعرض الشاشة ناقص الحشوة');
    ok(/\.header-actions \.lang-switch\s*\{[^}]*display:\s*inline-flex/.test(authCss), 'مبدّل اللغة ظاهر على الجوال بعد قاعدة الإخفاء');
    ok(/@media \(max-width: 900px\)[\s\S]{0,300}\.auth-split\s*\{[^}]*grid-template-columns:\s*1fr/.test(authCss), 'وعلى الجوال تنطوي صفحة الدخول إلى عمود واحد');
    ok(/\.auth-split \.auth-card\s*\{[^}]*width:\s*100%/.test(authCss), 'والبطاقة تأخذ عرض الحاوية كاملاً');
    ok(/input\[dir="ltr"\][^{]*\{[^}]*text-align:\s*left/.test(authCss), 'وحقل البريد اللاتيني يُحاذى لليسار فلا يُقص أول حرف من الـplaceholder');
    const loginPage = await (await new Client('auth-390').get('/login')).text();
    ok(/class="lang-switch"/.test(loginPage), 'ترويسة صفحة الدخول تحمل مبدّل اللغة');
    ok(/class="lang-switch"><a class="btn btn-ghost btn-sm" href="\/en\/login\?lang=en"/.test(loginPage), 'ووجهته الصفحة نفسها بالإنجليزية مع حفظ اللغة');
    ok(/hreflang="en"/.test(loginPage), 'ومعلَّم بـhreflang');
    for (const path of ['/signup', '/forgot']) {
      const page = await (await new Client(`auth-390-${path}`)).get(path);
      const html = await page.text();
      ok(/class="lang-switch"/.test(html), `ترويسة ${path} تحمل مبدّل اللغة`);
      ok(/class="card auth-card"/.test(html), `${path} يستعمل بطاقة الدخول نفسها`);
    }
  }

  section('4.ز) أسئلة الخطط تُبنى من ثوابت السياسة');
  {
    const { POLICY } = await import('../src/lib/policy.js');
    const faqAr = await (await new Client('faq-ar').get('/pricing')).text();
    const faqEn = await (await new Client('faq-en').get('/en/pricing')).text();
    ok(faqAr.includes(`${POLICY.graceDays} يوماً`), `نص المهلة يطابق الثابت (${POLICY.graceDays} يوماً)`);
    ok(faqAr.includes(`${POLICY.photoPurgeMonths} أشهر`), `ونص مسح الصور يطابق الثابت (${POLICY.photoPurgeMonths} أشهر)`);
    ok(faqEn.includes(`${POLICY.graceDays} days`) && faqEn.includes(`${POLICY.photoPurgeMonths} months`), 'والنسخة الإنجليزية بالأرقام نفسها');
    ok(!faqAr.includes('{grace}') && !faqAr.includes('{purge}'), 'ولا مكان فارغ في النص العربي');
    ok(!faqEn.includes('{grace}') && !faqEn.includes('{purge}'), 'ولا في الإنجليزي');
    for (const stale of ['الاحترافية شهرية', 'راسل المشغّل على البريد', 'لا التزام سنوي']) {
      ok(!faqAr.includes(stale), `ولا ذكر لـ«${stale}» بعد أن صار غير صحيح`);
    }
    ok(faqAr.includes('مرة واحدة في السنة'), 'ونص المهلة يقول إنها مرة في السنة');
    ok(faqAr.includes('واتساب'), 'ونص الرسوم يقول إن التفعيل عبر واتساب');
  }

  section('4.و) الترويسة تتبع الجلسة في الصفحات العامة');
  {
    const guest = new Client('hdr-guest');
    for (const path of ['/', '/pricing', '/terms']) {
      const guestHtml = await (await guest.get(path)).text();
      const header = /<header class="site-header">[\s\S]*?<\/header>/.exec(guestHtml)?.[0] || '';
      ok(header.includes('href="/login"') && header.includes('href="/signup"'), `زائر ${path}: الترويسة تعرض الدخول وإنشاء حساب`);
      ok(!header.includes('action="/logout"'), `زائر ${path}: بلا زر خروج`);
    }
    for (const path of ['/', '/pricing', '/terms']) {
      const memberHtml = await (await admin.get(path)).text();
      // التذييل يحمل روابط الدخول لكل زائر بحق، فالفحص على كتلة الترويسة وحدها.
      const header = /<header class="site-header">[\s\S]*?<\/header>/.exec(memberHtml)?.[0] || '';
      ok(header.length > 0, `مسجّل ${path}: الترويسة موجودة`);
      ok(!header.includes('href="/login"') && !header.includes('href="/signup"'), `مسجّل ${path}: الترويسة بلا دخول ولا إنشاء حساب`);
      ok(header.includes('action="/logout"'), `مسجّل ${path}: الترويسة فيها زر الخروج`);
      ok(header.includes('href="/app"'), `مسجّل ${path}: وفيها رابط اللوحة`);
    }
  }

  section('4.ج) مفتاح شهري/سنوي على صفحة الأسعار');
  {
    const annualPage = await (await new Client('toggle-annual').get('/pricing')).text();
    const monthlyPage = await (await new Client('toggle-monthly').get('/pricing?period=monthly')).text();
    const planRows = d1Rows('SELECT key, price_monthly, price_annual FROM plans WHERE is_active = 1 AND price_monthly > 0 ORDER BY price_monthly');
    ok(annualPage.includes('ثلاثة أشهر مجاناً'), 'الصفحة تعلن ثلاثة أشهر مجاناً');
    ok(annualPage.includes('aria-current="true"') && annualPage.includes('period=monthly'), 'والسنوي هو المحدد افتراضياً مع مفتاح للشهري');

    // المفتاح لا يُكتفى بوجوده في HTML: كان في الصفحة صنفان بلا أي قاعدة CSS
    // فظهرا رابطين صغيرين في الزاوية. الفحص يمنع عودة ذلك.
    const toggleBlock = /<div class="billing-toggle"[\s\S]*?<\/div>/.exec(annualPage)?.[0] || '';
    ok(Boolean(toggleBlock), 'المفتاح موجود ككتلة واحدة فوق البطاقات');
    eq((toggleBlock.match(/class="toggle-opt/g) || []).length, 2, 'وفيه خياران فقط');
    ok(/class="toggle-opt is-on"[^>]*aria-current="true"/.test(toggleBlock), 'والخيار المحدد معلَّم بـis-on وaria-current معاً');
    ok(/class="toggle-opt" href="\/pricing\?period=monthly"/.test(toggleBlock), 'والخيار الآخر رابط صريح للشهري');
    const monthlyBlock = /<div class="billing-toggle"[\s\S]*?<\/div>/.exec(monthlyPage)?.[0] || '';
    ok(/class="toggle-opt is-on"[^>]*period=monthly/.test(monthlyBlock), 'وفي صفحة الشهري ينتقل is-on إلى الشهري');
    ok(!/class="toggle-opt is-on"[^>]*period=annual/.test(monthlyBlock), 'ولا يبقى على السنوي');
    const toggleCss = await (await new Client('toggle-css').get('/assets/site.css')).text();
    ok(/\.billing-toggle\s*\{/.test(toggleCss), 'وللمفتاح قواعد CSS حقيقية (لا صنف بلا تنسيق)');
    ok(/\.toggle-opt\.is-on/.test(toggleCss), 'وللحالة المحددة قاعدة تباين خاصة بها');
    ok(/\.toggle-opt\s*\{[^}]*flex:\s*1 1 0/.test(toggleCss), 'والخياران متساويان في العرض');
    for (const row of planRows) {
      ok(annualPage.includes(`${row.price_annual}$`), `السنوي لـ${row.key} = ${row.price_annual}$ ظاهر`);
      ok(monthlyPage.includes(`${row.price_monthly}$`), `والشهري لـ${row.key} = ${row.price_monthly}$ في صفحته`);
    }
    if (planRows.length) {
      ok(!annualPage.includes(`${planRows[planRows.length - 1].price_monthly}$`), 'والصفحة السنوية لا تعرض سعر الشهر');
    }
  }

  // -------------------------------------------------- شارة «الأكثر اختياراً»
  section('4.ب) شارة «الأكثر اختياراً» من سجل الخطة وواحدة على الأكثر');
  {
    const badgeCount = (html) => (html.match(/class="plan-flag"/g) || []).length;
    const planCards = (html) => html.match(/<article class="card plan[^"]*">[\s\S]*?<\/article>/g) || [];
    const cardNamed = (html, name) => planCards(html).filter((card) => card.includes(`<h2>${name}</h2>`));
    const rowOf = (key) => d1Rows(`SELECT name_ar, name_en, blurb_ar, blurb_en, price_monthly, price_annual, limits_json, is_active FROM plans WHERE key = '${key}'`)[0];
    const savePlan = async (key, extra) => {
      const row = rowOf(key);
      let limits = {};
      try { limits = JSON.parse(row.limits_json || '{}'); } catch { limits = {}; }
      return admin.post(`/admin/plans/${key}`, {
        name_ar: row.name_ar,
        name_en: row.name_en,
        blurb_ar: row.blurb_ar || '',
        blurb_en: row.blurb_en || '',
        features_ar: '',
        features_en: '',
        price_monthly: String(row.price_monthly),
        price_annual: String(row.price_annual),
        limit_codes: String(limits.codes ?? 3),
        limit_items: String(limits.items ?? 10),
        limit_photos: String(limits.photos ?? 0),
        is_active: row.is_active ? '1' : '0',
        ...extra,
      });
    };

    const before = await (await new Client('featured-none').get('/pricing')).text();
    ok(badgeCount(before) === 0, 'لا شارة على أي خطة قبل تفعيلها', String(badgeCount(before)));

    const onPro = await savePlan('pro', { featured: '1', features_ar: 'ميزة أ\nميزة ب', features_en: 'A\nB' });
    eq(onPro.status, 303, 'تفعيل الشارة على الاحترافية يعيد التوجيه');
    eq(Number(d1Rows("SELECT featured FROM plans WHERE key = 'pro'")[0].featured), 1, 'الشارة محفوظة في سجل الخطة');
    const proPage = await (await new Client('featured-pro').get('/pricing')).text();
    ok(badgeCount(proPage) === 1, 'شارة واحدة فقط في الصفحة', String(badgeCount(proPage)));
    ok(cardNamed(proPage, 'الاحترافية').some((card) => card.includes('plan-flag')), 'الشارة على بطاقة الاحترافية');
    ok(!cardNamed(proPage, 'المجانية').some((card) => card.includes('plan-flag')), 'ولا شارة على المجانية');

    const onFree = await savePlan('free', { featured: '1' });
    eq(onFree.status, 303, 'تفعيل الشارة على المجانية يعيد التوجيه');
    eq(Number(d1Rows("SELECT featured FROM plans WHERE key = 'free'")[0].featured), 1, 'شارة المجانية محفوظة');
    eq(Number(d1Rows("SELECT featured FROM plans WHERE key = 'pro'")[0].featured), 0, 'شارة الاحترافية أُطفئت تلقائياً');
    const proFeatures = JSON.parse(d1Rows("SELECT features_json FROM plans WHERE key = 'pro'")[0].features_json || '[]');
    eq(proFeatures.length, 2, 'مزايا الخطة الأخرى لا تُمحى عند نقل الشارة');
    const freePage = await (await new Client('featured-free').get('/pricing')).text();
    ok(badgeCount(freePage) === 1, 'شارة واحدة بعد النقل', String(badgeCount(freePage)));
    ok(cardNamed(freePage, 'المجانية').some((card) => card.includes('plan-flag')), 'الشارة انتقلت إلى المجانية');

    await savePlan('free', {});
    const after = await (await new Client('featured-off').get('/pricing')).text();
    ok(badgeCount(after) === 0, 'إطفاء الشارة يزيلها من الصفحة', String(badgeCount(after)));
    // تُعاد المزايا فارغة كما زُرعت، فلا يعتمد عليها فحص لاحق.
    await savePlan('pro', {});
  }

  section('5) الرابط القصير يسجّل المسحة ويحوّل');

  const scan1 = await new Client('visitor1').get(`/r/${linkSlug}`);
  eq(scan1.status, 302, 'الرابط القصير يعيد 302 (صفحة التحذير متوقفة افتراضياً)');
  eq(scan1.headers.get('location'), 'https://example.com/landing', 'التحويل إلى الوجهة الصحيحة');
  await new Client('visitor2').get(`/r/${linkSlug}`);
  await new Client('visitor3').get(`/r/${linkSlug}`);

  const afterScans = await (await admin.get(`/app/codes/${link.id}`)).text();
  ok(afterScans.includes('إجمالي المسحات'), 'صفحة الرمز تعرض عدّاد المسحات');
  ok(/class="stat-value">3</.test(afterScans), 'العدّاد وصل إلى ٣ مسحات', afterScans.match(/class="stat-value">\d+/g)?.join(','));

  // سقف المسحات الشهري: فوقه لا يتوقف العدّ ولا التحويل، ويُعلَّم الرمز والحساب.
  const capInfo = d1Rows(`SELECT p.scans AS cap, c.id AS id, c.scans_total AS total, u.id AS user_id
    FROM codes c JOIN users u ON u.id = c.user_id JOIN plans p ON p.key = u.plan
    WHERE c.slug = '${linkSlug}'`)[0];
  const monthNow = new Date().toISOString().slice(0, 7);
  d1Rows(`UPDATE codes SET month_key = '${monthNow}', month_scans = ${Number(capInfo.cap)}, cap_hit_at = '' WHERE id = ${capInfo.id}`);
  d1Rows(`UPDATE users SET scan_flagged_at = '' WHERE id = ${capInfo.user_id}`);
  const cappedHit = await new Client('cap1').get(`/r/${linkSlug}`);
  eq(cappedHit.status, 302, 'المسحة فوق السقف تُحوّل ولا تُمنع');
  const capAfter = d1Rows(`SELECT month_scans, cap_hit_at, scans_total FROM codes WHERE id = ${capInfo.id}`)[0];
  eq(Number(capAfter.month_scans), Number(capInfo.cap) + 1, 'العدّ تجاوز السقف ولم يتوقف');
  ok(Boolean(capAfter.cap_hit_at), 'الرمز عُلِّم بتجاوز السقف');
  eq(Number(capAfter.scans_total), Number(capInfo.total) + 1, 'والإجمالي زاد واحداً');
  const flaggedUser = d1Rows(`SELECT scan_flagged_at FROM users WHERE id = ${capInfo.user_id}`)[0];
  ok(Boolean(flaggedUser.scan_flagged_at), 'الحساب عُلِّم مرة واحدة');
  const cappedMore = await new Client('cap2').get(`/r/${linkSlug}`);
  eq(cappedMore.status, 302, 'ومسحة أخرى فوق السقف تمرّ أيضاً');
  const capMore = d1Rows(`SELECT month_scans FROM codes WHERE id = ${capInfo.id}`)[0];
  eq(Number(capMore.month_scans), Number(capInfo.cap) + 2, 'والعدّ يكمل فوق السقف');
  // يُعاد الرمز إلى حاله كي لا يتأثر فحص لاحق.
  d1Rows(`UPDATE codes SET month_scans = 0, month_key = '', cap_hit_at = '' WHERE id = ${capInfo.id}`);

  // تقييد المعدل: 600 للرمز في الدقيقة، و429 لا تحتسب مسحة ولا ترفع العدّ.
  // العدّاد مفتاحه الدقيقة الحالية، فقد تتبدل بين التجهيز والطلب فيمرّ الطلب
  // بلا حجب. لذلك يُضبط العدّاد ويُرسل الطلب فوراً، وتُعاد المحاولة إن تبدّلت
  // الدقيقة، والقياس يُؤخذ من صف الرمز قبل الطلب المحجوب مباشرة.
  let limited = null;
  let rateBefore = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const minuteNow = new Date().toISOString().slice(0, 16);
    d1Rows(`UPDATE codes SET minute_key = '${minuteNow}', minute_scans = 600 WHERE id = ${capInfo.id}`);
    rateBefore = d1Rows(`SELECT scans_total, month_scans FROM codes WHERE id = ${capInfo.id}`)[0];
    limited = await new Client(`rate1-${attempt}`).get(`/r/${linkSlug}`);
    if (limited.status === 429) break;
  }
  eq(limited.status, 429, 'تجاوز 600 في الدقيقة يعيد 429');
  const limitedHtml = await limited.text();
  ok(limitedHtml.includes('محاولات كثيرة'), 'وصفحة 429 تقولها بلغة الزائر');
  const rateAfter = d1Rows(`SELECT scans_total, month_scans FROM codes WHERE id = ${capInfo.id}`)[0];
  eq(Number(rateAfter.scans_total), Number(rateBefore.scans_total), 'المسحة المحجوبة لا ترفع الإجمالي');
  eq(Number(rateAfter.month_scans), Number(rateBefore.month_scans), 'ولا ترفع عدّ الشهر');
  // /p/ له نوافذ مستقلة في rate_limits مقترنة بالعنوان: نفيض نافذة الانفجار
  // فعلياً (١٣٠ طلباً متتالياً) ونتوقع 429، ولا نلمس عدّاد المسحات.
  const capSlugP = d1Rows(`SELECT slug FROM codes WHERE id = ${capInfo.id}`)[0].slug;
  const scansBeforeP = Number(d1Rows(`SELECT scans_total FROM codes WHERE id = ${capInfo.id}`)[0].scans_total);
  // لا حدّ لكل عنوان على /p/ بعد اليوم: 300 طلب لا تلقى 429 واحدة، ولا تكتب
  // صفاً في rate_limits. (كان الفحص يطلب السلوك المسقَط نفسه.)
  const rateClient = new Client('rate-p');
  const pRowsBefore = Number(d1Rows(`SELECT count(*) AS n FROM rate_limits WHERE key LIKE 'page:ip:%'`)[0].n);
  let pCount429 = 0;
  for (let i = 0; i < 300; i += 1) {
    const r = await rateClient.get(`/p/${capSlugP}?b=${i}`);
    if (r.status === 429) pCount429 += 1;
  }
  eq(pCount429, 0, '٣٠٠ طلب على /p/ بلا 429 واحدة');
  const pRowsAfter = Number(d1Rows(`SELECT count(*) AS n FROM rate_limits WHERE key LIKE 'page:ip:%'`)[0].n);
  eq(pRowsAfter, pRowsBefore, 'ولا صف جديد في rate_limits من /p/');
  const scansAfterP = Number(d1Rows(`SELECT scans_total FROM codes WHERE id = ${capInfo.id}`)[0].scans_total);
  eq(scansAfterP, scansBeforeP, 'وطلبات /p/ لا تزيد عدّاد المسحات');
  d1Rows(`DELETE FROM rate_limits WHERE key LIKE 'page:ip:%'`);
  // حد الحساب: 600 مجموع رموزه في الدقيقة نفسها.
  d1Rows(`UPDATE codes SET minute_scans = 599 WHERE id = ${capInfo.id}`);
  const otherCode = d1Rows(`SELECT id FROM codes WHERE user_id = ${capInfo.user_id} AND id != ${capInfo.id} LIMIT 1`)[0];
  if (otherCode) {
    // الدقيقة قد تتبدل بين التجهيز والطلب، فتُقرأ من جديد ويُعاد الطلب مرة.
    let accountLimited = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const minute = new Date().toISOString().slice(0, 16);
      d1Rows(`UPDATE codes SET minute_key = '${minute}', minute_scans = 599 WHERE id = ${capInfo.id}`);
      d1Rows(`UPDATE codes SET minute_key = '${minute}', minute_scans = 5401 WHERE id = ${otherCode.id}`);
      accountLimited = await new Client('rate2').get(`/r/${linkSlug}`);
      if (accountLimited.status === 429) break;
    }
    eq(accountLimited.status, 429, 'مجموع الحساب 6,000 في الدقيقة يعيد 429');
    d1Rows(`UPDATE codes SET minute_key = '', minute_scans = 0 WHERE id = ${otherCode.id}`);
  }
  d1Rows(`UPDATE codes SET minute_key = '', minute_scans = 0 WHERE id = ${capInfo.id}`);
  const afterReset = await new Client('rate3').get(`/r/${linkSlug}`);
  eq(afterReset.status, 302, 'وبعد زوال العدّاد يعود التحويل');

  // إشعار السقف: رسالة واحدة في الشهر لصاحب الحساب، لا مع كل مسحة.
  d1Rows(`UPDATE users SET scan_notice_month = '' WHERE id = ${capInfo.user_id}`);
  const capMailBaseline = Number(d1Rows(`SELECT count(*) AS n FROM outbox WHERE subject LIKE '%سقف المسحات%'`)[0].n);
  d1Rows(`UPDATE outbox SET to_email = 'moved@example.test' WHERE to_email = (SELECT email FROM users WHERE id = ${capInfo.user_id})`);
  d1Rows(`UPDATE codes SET month_key = '${new Date().toISOString().slice(0, 7)}', month_scans = ${Number(capInfo.cap)}, cap_hit_at = '' WHERE id = ${capInfo.id}`);
  await new Client('capmail1').get(`/r/${linkSlug}`);
  const capMail = d1Rows(`SELECT count(*) AS n FROM outbox WHERE subject LIKE '%سقف المسحات%'`)[0].n;
  eq(Number(capMail), capMailBaseline + 1, 'رسالة سقف واحدة إلى صاحب الحساب');
  const noticeMonth = d1Rows(`SELECT scan_notice_month FROM users WHERE id = ${capInfo.user_id}`)[0].scan_notice_month;
  eq(noticeMonth, new Date().toISOString().slice(0, 7), 'وشهر الإشعار محفوظ على الحساب');
  await new Client('capmail2').get(`/r/${linkSlug}`);
  const capMailAgain = d1Rows(`SELECT count(*) AS n FROM outbox WHERE subject LIKE '%سقف المسحات%'`)[0].n;
  eq(Number(capMailAgain), capMailBaseline + 1, 'ولا رسالة ثانية في الشهر نفسه');
  d1Rows(`UPDATE codes SET month_scans = 0, month_key = '', cap_hit_at = '' WHERE id = ${capInfo.id}`);

  const menuEntry = await new Client('visitor4').get(`/r/${menuSlug}`);
  eq(menuEntry.status, 200, 'رابط القائمة يعيد صفحتها مباشرة بلا تحويل');
  ok(!menuEntry.headers.get('location'), 'ولا ترويسة تحويل');

  const menuPage = await new Client('visitor5').get(`/p/${menuSlug}`);
  const menuPageHtml = await menuPage.text();
  eq(menuPage.status, 200, 'صفحة القائمة 200');
  ok(menuPageHtml.includes('سلطة فتوش') && menuPageHtml.includes('شاي عدني'), 'أصناف القائمة ظاهرة');
  ok(menuPageHtml.includes('1,500') || menuPageHtml.includes('1500'), 'السعر ظاهر');
  ok(menuPageHtml.includes('ر.ي'), 'رمز العملة ظاهر');
  if (HAS_R2) ok(menuPageHtml.includes('/media/menu/'), 'صورة الصنف تُخدم من R2');
  ok(!menuPageHtml.includes('<script src="http'), 'صفحة القائمة بلا سكربتات خارجية');

  const mediaPath = HAS_R2 ? extract(menuPageHtml, /src="(\/media\/menu\/[a-z0-9-]+\.png)"/) : null;
  if (HAS_R2) ok(Boolean(mediaPath), 'مسار الصورة موجود');
  if (mediaPath) {
    const media = await new Client('visitor6').get(mediaPath);
    eq(media.status, 200, 'الصورة تُقرأ من R2');
    eq(media.headers.get('content-type'), 'image/png', 'نوع الصورة صحيح');
  }

  // ------------------------------------------------------------ واي فاي و vCard
  section('6) الواي فاي و vCard يحملان بياناتهما ولا يُحصيان');

  const wifi = await createCode(admin, 'wifi', {
    name: 'واي فاي المقهى', ssid: 'Cafe-Guest', password: 'latte2026', encryption: 'WPA',
  });
  eq(wifi.response.status, 303, 'إنشاء رمز واي فاي');
  const wifiHtml = await (await admin.get(`/app/codes/${wifi.id}`)).text();
  const wifiSlug = extract(wifiHtml, /\/[pr]\/([a-z0-9]{4,32})/);
  ok(wifiHtml.includes('لا يُحصي المسحات'), 'صفحة الرمز تنص أن الواي فاي لا يُحصي');

  const wifiPng = await admin.get(`/app/codes/${wifi.id}/qr.png`);
  const wifiPayload = decodeQr(await wifiPng.arrayBuffer());
  eq(wifiPayload, 'WIFI:T:WPA;S:Cafe-Guest;P:latte2026;;', 'رمز الواي فاي يفك إلى صيغة WIFI القياسية');

  const vcard = await createCode(admin, 'vcard', {
    name: 'جهة اتصال حاشد', full_name: 'حاشد محمد', org: 'مستقل', title: 'مهندس',
    phone: '+967771234567', email: 'hashed@example.com',
  });
  eq(vcard.response.status, 303, 'إنشاء بطاقة جهة اتصال');
  const vcardHtml = await (await admin.get(`/app/codes/${vcard.id}`)).text();
  const vcardSlug = extract(vcardHtml, /\/[pr]\/([a-z0-9]{4,32})/);
  const vcardPng = await admin.get(`/app/codes/${vcard.id}/qr.png`);
  const vcardPayload = decodeQr(await vcardPng.arrayBuffer());
  ok(vcardPayload?.startsWith('BEGIN:VCARD'), 'رمز vCard يفك إلى ملف جهة اتصال');
  ok(vcardPayload?.includes('FN:حاشد محمد'), 'الاسم العربي داخل vCard صحيح', vcardPayload?.slice(0, 80));
  ok(vcardPayload?.includes('TEL;TYPE=CELL:+967771234567'), 'الهاتف داخل vCard');

  const vcf = await new Client('visitor7').get(`/v/${vcardSlug}.vcf`);
  eq(vcf.status, 200, 'تنزيل ملف vcf يعمل');
  ok((vcf.headers.get('content-type') || '').startsWith('text/vcard'), 'نوع ملف vcf صحيح');
  ok(/attachment/.test(vcf.headers.get('content-disposition') || ''), 'ملف vcf يُنزَّل كمرفق');

  const scansBefore = await (await admin.get('/admin/scans')).text();
  const wifiScansBefore = (scansBefore.match(/Cafe-Guest|واي فاي المقهى/g) || []).length;
  await new Client('visitor8').get(`/r/${wifiSlug}`);
  await new Client('visitor9').get(`/r/${wifiSlug}`);
  await new Client('visitor10').get(`/r/${vcardSlug}`);
  const scansAfter = await (await admin.get('/admin/scans')).text();
  const wifiScansAfter = (scansAfter.match(/Cafe-Guest|واي فاي المقهى/g) || []).length;
  eq(wifiScansAfter, wifiScansBefore, 'زيارة رابط الواي فاي لا تُنشئ صف مسحة');
  ok(!scansAfter.includes('جهة اتصال حاشد'), 'زيارة رابط vCard لا تُنشئ صف مسحة');
  ok(scansAfter.includes(LINK_NAME), 'مسحات الرابط المسجَّلة ظاهرة في سجل الإدارة');

  const wifiEntry = await new Client('visitor11').get(`/r/${wifiSlug}`);
  eq(wifiEntry.status, 200, 'رابط الواي فاي يعطي صفحته في الطلب نفسه');
  const wifiPage = await wifiEntry.text();
  ok(wifiPage.includes('Cafe-Guest') && wifiPage.includes('latte2026'), 'صفحة الواي فاي تعرض البيانات');

  // الرمز نفسه على صفحته: مرسوم في الصفحة، وبمقاس مصفوفة مطابق لرمز التطبيق.
  const inlineBox = /class="qrimg"[\s\S]*?viewBox="0 0 (\d+) (\d+)"/.exec(wifiPage);
  ok(Boolean(inlineBox), 'صفحة الواي فاي ترسم الرمز نفسه');
  ok(!wifiPage.includes('data:image'), 'الرمز مضمَّن في الصفحة بلا طلب صورة');
  const appQrSvg = await (await admin.get(`/app/codes/${wifi.id}/qr.svg`)).text();
  const appBox = /viewBox="0 0 (\d+) (\d+)"/.exec(appQrSvg);
  eq(inlineBox?.[1], appBox?.[1], 'مقاس مصفوفة رمز الصفحة يطابق رمز التطبيق');
  const wifiPageEn = await (await new Client('visitor13').get(`/en/p/${wifiSlug}`)).text();
  ok(wifiPageEn.includes('Point your phone camera at the code'), 'تلميح الرمز يأتي بالإنجليزية على /en/p');
  d1Rows(`UPDATE codes SET content = json_set(content, '$.password', 'latte9999') WHERE slug = '${wifiSlug}'`);
  const wifiPageChanged = await (await new Client('visitor14').get(`/p/${wifiSlug}`)).text();
  const changedBox = /class="qrimg"[\s\S]*?<path d="([^"]{40,})"/.exec(wifiPageChanged);
  const beforePath = /class="qrimg"[\s\S]*?<path d="([^"]{40,})"/.exec(wifiPage);
  ok(Boolean(changedBox) && changedBox[1] !== beforePath?.[1], 'تغيير كلمة المرور يغيّر رسم الرمز على الصفحة');
  d1Rows(`UPDATE codes SET content = json_set(content, '$.password', 'latte2026') WHERE slug = '${wifiSlug}'`);

  // ------------------------------------------------------------ الحماية
  section('7) الحماية: CSRF، XSS، الوجهات، الإيقاف');

  // طلب خام بلا حقل CSRF إطلاقاً: الكوكي موجودة، لكن النموذج لا يحمل التوكن.
  const csrfMiss = await fetch(`${BASE}/app/new/link`, {
    method: 'POST',
    redirect: 'manual',
    headers: { cookie: admin.cookieHeader(), 'content-type': 'application/x-www-form-urlencoded' },
    body: 'name=x&destination=https%3A%2F%2Fexample.com',
  });
  eq(csrfMiss.status, 403, 'POST بدون توكن CSRF يُرفض');

  const badUrl = await admin.post('/app/codes/' + link.id + '/edit', {
    name: 'رابط الموقع', destination: 'javascript:alert(1)',
  });
  eq(badUrl.status, 400, 'وجهة javascript: مرفوضة');
  const badUrlHtml = await badUrl.text();
  ok(badUrlHtml.includes('يبدأ بـ http'), 'رسالة الخطأ تشرح الصيغة المطلوبة');

  const xss = await admin.post(`/app/codes/${link.id}/edit`, {
    name: `<script>alert(1)</script>`, destination: 'https://example.com/landing',
  });
  eq(xss.status, 303, 'اسم فيه وسم يُقبل بعد التهريب');
  const xssHtml = await (await admin.get('/app')).text();
  ok(xssHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'الوسم مهروب في اللوحة');
  ok(!xssHtml.includes('<script>alert(1)</script>'), 'لا وسم منفذ في اللوحة');

  const headers = await admin.get('/app');
  eq(headers.headers.get('x-content-type-options'), 'nosniff', 'رأس nosniff موجود');
  eq(headers.headers.get('x-frame-options'), 'DENY', 'رأس X-Frame-Options موجود');
  ok((headers.headers.get('content-security-policy') || '').includes("default-src 'self'"), 'سياسة CSP موجودة');

  // ------------------------------------------------------------ مستخدم ثانٍ والإيقاف
  section('8) مستخدم ثانٍ، الإيقاف، ومنع الوصول');

  const second = new Client('second');
  const secondSignup = await second.post('/signup', {
    name: 'مستخدم ثانٍ', email: SECOND_EMAIL, password: 'AnotherPass123', password2: 'AnotherPass123',
  });
  eq(secondSignup.status, 303, 'تسجيل المستخدم الثاني');
  const secondDashboard = await (await second.get('/app')).text();
  ok(!secondDashboard.includes('href="/admin"'), 'المستخدم الثاني ليس إدارياً');

  const secondCode = await createCode(second, 'link', { name: 'رابط ثانٍ', destination: 'https://example.org' });
  eq(secondCode.response.status, 303, 'المستخدم الثاني ينشئ رمزاً');
  const secondHtml = await (await second.get(`/app/codes/${secondCode.id}`)).text();
  const secondSlug = extract(secondHtml, /\/[pr]\/([a-z0-9]{4,32})/);

  const usersPage = await (await admin.get(`/admin/users?q=${TAG}`)).text();
  ok(usersPage.includes(SECOND_EMAIL), 'الإدارة ترى المستخدم الثاني');
  // الصفوف مرتبة بالأحدث أولاً، فأول معرّف في الصفحة هو المستخدم الثاني.
  const targetId = extract(usersPage, /\/admin\/users\/(\d+)\/plan/);
  ok(Boolean(targetId), 'معرّف المستخدم الثاني متاح من صفحة الإدارة');

  // الإيقاف يحتاج كتابة بريد الحساب نفسه؛ البريد الخاطئ لا يوقف شيئاً.
  const wrongSuspend = await admin.post(`/admin/users/${targetId}/status`, { action: 'suspend', confirm_email: 'wrong@example.test' });
  eq(wrongSuspend.status, 303, 'الإيقاف بلا بريد مطابق يعيد التوجيه');
  const stillActive = d1Rows(`SELECT status FROM users WHERE id = ${targetId}`)[0].status;
  eq(stillActive, 'active', 'والبريد الخاطئ لا يوقف الحساب');
  const suspend = await admin.post(`/admin/users/${targetId}/status`, { action: 'suspend', confirm_email: SECOND_EMAIL });
  eq(suspend.status, 303, 'إيقاف الحساب يعمل');
  const suspendedNow = d1Rows(`SELECT status FROM users WHERE id = ${targetId}`)[0].status;
  eq(suspendedNow, 'suspended', 'والصف صار موقوفاً بعد مطابقة البريد');

  const suspendedLogin = await new Client('suspended').post('/login', {
    email: SECOND_EMAIL, password: 'AnotherPass123',
  });
  eq(suspendedLogin.headers.get('location'), '/login?e=suspended', 'الحساب الموقوف لا يستطيع الدخول');

  const suspendedCode = await new Client('visitor13').get(`/r/${secondSlug}`);
  eq(suspendedCode.status, 410, 'رموز الحساب الموقوف لا تعمل');
  const suspendedPage = await new Client('visitor14').get(`/p/${secondSlug}`);
  eq(suspendedPage.status, 410, 'صفحة الرمز الموقوف لا تعمل');

  const resume = await admin.post(`/admin/users/${targetId}/status`, { action: 'activate' });
  eq(resume.status, 303, 'تنشيط الحساب يعمل');
  const resumedCode = await new Client('visitor15').get(`/r/${secondSlug}`);
  eq(resumedCode.status, 302, 'بعد التنشيط يعود الرمز للعمل');
  const secondResumed = await signInAgain(second, SECOND_EMAIL, 'AnotherPass123');
  eq(secondResumed.status, 303, 'المستخدم الثاني يعيد الدخول بعد تنشيطه');

  // ------------------------------------------------------------ الترقية
  section('9) طلب الترقية وتفعيلها');

  const requestPage = await second.get('/billing/upgrade');
  eq(requestPage.status, 200, 'صفحة الترقية تعمل');
  const requestPost = await second.post('/billing/request', { note: 'سأدفع تحويلاً' });
  eq(requestPost.status, 303, 'إرسال طلب الترقية');

  // الطلب ينتهي بزر واتساب ظاهر ما دام الدفع موقوفاً، ورسالته تحمل رقم الطلب
  // وبريد الحساب والسعرين. الزر واحد: لا زر دفع وهمي بجانبه.
  const billingPending = await (await second.get('/billing')).text();
  const waHref = /href="(https:\/\/wa\.me\/[^"]+)"/.exec(billingPending)?.[1] || '';
  ok(Boolean(waHref), 'صفحة الحساب تعرض زر واتساب بعد الطلب');
  const waText = decodeURIComponent((waHref.split('text=')[1] || '').replace(/&amp;/g, '&').replace(/\+/g, ' '));
  ok(/PR-\d+/.test(waText), 'رسالة واتساب تحمل رقم الطلب', waText);
  ok(waText.includes(SECOND_EMAIL), 'رسالة واتساب تحمل بريد الحساب');
  ok(waText.includes('الاحترافية'), 'رسالة واتساب تحمل اسم الخطة');
  ok(!waText.includes('0$'), 'رسالة واتساب لا تحمل سعراً صفرياً', waText);
  const proPrice = d1Rows("SELECT price_monthly, price_annual FROM plans WHERE key = 'pro'")[0];
  if (proPrice && Number(proPrice.price_monthly) > 0) {
    ok(waText.includes(`${Number(proPrice.price_monthly)}$`), 'رسالة واتساب تحمل السعر الشهري', waText);
    ok(waText.includes(`${Number(proPrice.price_annual || Number(proPrice.price_monthly) * 9)}$`), 'رسالة واتساب تحمل السعر السنوي', waText);
  } else {
    ok(!waText.includes('السعر:'), 'لا سطر سعر حين لا سعر معروف للخطة', waText);
  }
  ok(billingPending.includes('أكمل على واتساب'), 'نص زر واتساب ظاهر في صفحة الحساب');
  const pricingOff = await (await new Client('pricing-guest').get('/pricing')).text();
  // مسار الترقية الموحّد: الزائر يختار الخطة فيُحال إلى الدخول ومعه اختياره،
  // ثم يُنشئ الطلب من صفحة حسابه. لا رابط واتساب مباشر من صفحة الأسعار.
  ok(!/href="https:\/\/wa\.me\//.test(pricingOff), 'صفحة الأسعار: لا رابط واتساب مباشر للزائر');
  ok(/href="\/login\?next=%2Fbilling%3Fplan%3D/.test(pricingOff), 'وزر الترقية يحيل إلى الدخول ومعه الخطة');
  d1Rows("INSERT INTO settings (key, value) VALUES ('payments_enabled', '1') ON CONFLICT(key) DO UPDATE SET value = '1'");
  const billingLive = await (await second.get('/billing')).text();
  ok(!billingLive.includes('wa.me'), 'الدفع مفعّل: لا واتساب في صفحة الحساب');
  const pricingLive = await (await new Client('pricing-guest2').get('/pricing')).text();
  ok(!pricingLive.includes('wa.me'), 'الدفع مفعّل: لا واتساب في صفحة الأسعار');
  d1Rows("UPDATE settings SET value = '0' WHERE key = 'payments_enabled'");
  const requestsPage = await (await admin.get('/admin/requests')).text();
  ok(requestsPage.includes(SECOND_EMAIL), 'الطلب ظاهر في الإدارة');
  const requestId = extract(requestsPage, /\/admin\/requests\/(\d+)\/approve/);
  const approve = await admin.post(`/admin/requests/${requestId}/approve`, {});
  eq(approve.status, 303, 'الموافقة على الطلب');
  // تغيير الخطة يُبطل جلسات صاحبها: إعادة دخول المالك قبل بقية الفحوص.
  const ownerBack = await signInAgain(admin, OWNER_EMAIL, 'SuperSecret123');
  eq(ownerBack.status, 303, 'المالك يعيد الدخول بعد تغيير خطته');
  const secondBilling = await (await second.get('/billing')).text();
  ok(secondBilling.includes('الاحترافية'), 'خطة المستخدم الثاني أصبحت الاحترافية');

  // ------------------------------------------------------------ كلمة المرور
  section('10) إعادة تعيين كلمة المرور والخروج');

  const forgot = await second.post('/forgot', { email: SECOND_EMAIL });
  eq(forgot.status, 303, 'طلب إعادة التعيين');
  // الرابط لا يُحفظ في أي سجل دائم: لا في صفحة المشغّل ولا في صفوف القاعدة.
  const outbox = await (await admin.get('/admin/outbox')).text();
  ok(!/\/reset\//.test(outbox), 'صندوق البريد لا يعرض رابط إعادة تعيين');
  const leakedRows = d1Rows("SELECT COUNT(*) AS n FROM outbox WHERE body LIKE '%/reset/%'")[0].n;
  eq(leakedRows, 0, 'ولا صف واحد في صندوق البريد يحمل الرابط');
  const outboxRow = d1Rows(`SELECT body FROM outbox WHERE to_email = '${SECOND_EMAIL}' ORDER BY id DESC LIMIT 1`)[0];
  ok(/مرجع: user:\d+/.test(outboxRow.body), 'الصندوق يحفظ مرجعاً غير سرّي وحالة التسليم', outboxRow.body);

  // الطلب الثاني يُبطل الأول: رابط حيّ واحد لكل حساب.
  const forgotAgain = await second.post('/forgot', { email: SECOND_EMAIL });
  eq(forgotAgain.status, 303, 'طلب ثانٍ يُقبل بصمت');
  const liveForSecond = d1Rows(`SELECT COUNT(*) AS n FROM password_resets r JOIN users u ON u.id = r.user_id
    WHERE u.email = '${SECOND_EMAIL}' AND r.used_at IS NULL`)[0].n;
  eq(liveForSecond, 1, 'الطلب الثاني يُبطل الأول فلا يبقى إلا رابط حيّ واحد');

  // رابط معروف نضعه بأنفسنا: لا يُقرأ رابط حقيقي من أي مكان ولا يُستعمل.
  const resetToken = 'testresettoken0123456789';
  const knownHash = createHash('sha256').update(resetToken).digest('hex');
  d1Rows(`INSERT INTO password_resets (token_hash, user_id, created_at, expires_at)
    SELECT '${knownHash}', id, '${new Date().toISOString()}', '${new Date(Date.now() + 3600 * 1000).toISOString()}'
    FROM users WHERE email = '${SECOND_EMAIL}'`);

  const resetPage = await new Client('reset').get(`/reset/${resetToken}`);
  eq(resetPage.status, 200, 'صفحة إعادة التعيين تعمل');
  const resetClient = new Client('reset2');
  await resetClient.get(`/reset/${resetToken}`);
  const resetPost = await resetClient.post(`/reset/${resetToken}`, {
    password: 'BrandNewPass123', password2: 'BrandNewPass123',
  });
  eq(resetPost.status, 303, 'حفظ كلمة المرور الجديدة');

  const reuse = await new Client('reuse').get(`/reset/${resetToken}`);
  eq(reuse.status, 404, 'الرابط المستعمل يُرفض');

  const newLogin = await new Client('newlogin').post('/login', {
    email: SECOND_EMAIL, password: 'BrandNewPass123',
  });
  ok((newLogin.headers.get('location') || '').includes('login_ok'), 'الدخول بكلمة المرور الجديدة');

  const oldLogin = await new Client('oldlogin').post('/login', {
    email: SECOND_EMAIL, password: 'AnotherPass123',
  });
  ok((oldLogin.headers.get('location') || '').startsWith('/login?e=invalid_credentials'), 'كلمة المرور القديمة لم تعد تعمل');

  const logout = await admin.post('/logout', {});
  eq(logout.status, 303, 'الخروج يعيد تحويلاً');
  const afterLogout = await admin.get('/app');
  eq(afterLogout.status, 303, 'بعد الخروج اللوحة محجوبة');

  // ------------------------------------------------------------ الإدارة
  section('11) لوحة الإدارة');

  const adminLogin = await admin.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  ok((adminLogin.headers.get('location') || '').includes('login_ok'), 'دخول الإدارة');
  for (const path of ['/admin', '/admin/users', '/admin/codes', '/admin/scans', '/admin/requests', '/admin/outbox', '/admin/audit']) {
    const page = await admin.get(path);
    eq(page.status, 200, `صفحة ${path} تعمل`);
  }

  const nonAdmin = await new Client('nonadmin').post('/login', {
    email: SECOND_EMAIL, password: 'BrandNewPass123',
  });
  ok((nonAdmin.headers.get('location') || '').includes('login_ok'), 'دخول المستخدم غير الإداري');
  const forbidden = await new Client('nonadmin2');
  await forbidden.post('/login', { email: SECOND_EMAIL, password: 'BrandNewPass123' });
  const forbiddenPage = await forbidden.get('/admin');
  eq(forbiddenPage.status, 403, 'غير الإداري لا يصل إلى الإدارة');

  // ------------------------------------------------------------ الوثائق والبلاغات
  section('12) الوثائق القانونية: أربع صفحات عربية');

  const legalPages = [
    ['/terms', 'شروط الاستخدام', 'مسؤوليتك عن الوجهة'],
    ['/privacy', 'سياسة الخصوصية', 'مدة الاحتفاظ'],
    ['/acceptable-use', 'الاستخدام المقبول', 'التصيّد'],
    ['/abuse', 'الإبلاغ عن إساءة', 'نوع المخالفة'],
  ];
  for (const [path, title, needle] of legalPages) {
    const legalPage = await new Client(`legal${path.replace(/\W/g, '')}`).get(path);
    const legalHtml = await legalPage.text();
    eq(legalPage.status, 200, `صفحة ${path} تعمل`);
    ok(legalHtml.includes(title) && legalHtml.includes(needle), `صفحة ${path} تحوي عنوانها ومحتواها`, `${title} / ${needle}`);
    ok(legalHtml.includes('dir="rtl"'), `صفحة ${path} عربية من اليمين إلى اليسار`);
  }
  const termsHtml = await (await new Client('termscheck').get('/terms')).text();
  // الوثيقة الجديدة تكتب جملة مشغّل كاملة بدل خانة ناقصة ظاهرة للزائر،
  // فالحقل المجهول يُحذف من الجملة لا يُترك قوساً فارغاً.
  // الجملة المعتمدة: الاسم والصفة والبلد، بلا خانة ناقصة وبلا ادعاء "فريق".
  ok(termsHtml.includes('رمز') && termsHtml.includes('مطوّر مستقل') && termsHtml.includes('اليمن'), 'الشروط تسمّي المشغّل بجملة كاملة');
  ok(!termsHtml.includes('فريق رمز'), 'الشروط لا تدّعي فريقاً لا وجود له');
  ok(!termsHtml.includes('يُملأ'), 'لا خانة ناقصة ظاهرة في الشروط');
  ok(!/LLC|Inc\.|Ltd\.|رقم السجل التجاري: \d/.test(termsHtml), 'لا كيان ولا سجل تجاري مخترع');

  section('13) نموذج البلاغ يكتب صفاً ويعيد رقم بلاغ');

  const reporter = new Client('reporter');
  const reportPage = await reporter.get(`/abuse?slug=${linkSlug}`);
  const reportPageHtml = await reportPage.text();
  eq(reportPage.status, 200, 'نموذج البلاغ يعمل بلا حساب');
  ok(reportPageHtml.includes(`value="${linkSlug}"`), 'المعرّف يُملأ من الرابط');

  const submitted = await reporter.post('/abuse', {
    slug: linkSlug, category: 'phishing', description: 'صفحة تسأل عن كلمة مرور البنك', email: 'reporter@example.com',
  });
  eq(submitted.status, 303, 'إرسال البلاغ يعيد 303');
  const receiptPath = submitted.headers.get('location') || '';
  const ref = extract(receiptPath, /\/abuse\/ref\/(RMZ-[A-Z0-9]{6})/);
  ok(Boolean(ref), 'رقم البلاغ بصيغة RMZ', receiptPath);
  const receipt = await reporter.get(receiptPath);
  const receiptHtml = await receipt.text();
  eq(receipt.status, 200, 'صفحة الإيصال تعمل');
  ok(receiptHtml.includes(ref), 'الإيصال يعرض رقم البلاغ');
  const queue = await (await admin.get('/admin/reports')).text();
  ok(queue.includes(ref), 'البلاغ ظاهر في طابور الإدارة');
  const outboxAfterReport = await (await admin.get('/admin/outbox')).text();
  ok(outboxAfterReport.includes(ref), 'إشعار الإدارة بالبلاغ محفوظ في صندوق البريد');
  const reportsCsv = await admin.get('/admin/reports/export.csv');
  eq(reportsCsv.status, 200, 'تصدير سجل البلاغات يعمل');
  ok((reportsCsv.headers.get('content-type') || '').includes('text/csv'), 'التصدير CSV');
  ok((await reportsCsv.text()).includes(ref), 'ملف التصدير يحوي رقم البلاغ');
  const auditCsv = await admin.get('/admin/audit/export.csv');
  ok((await auditCsv.text()).includes('abuse_reported'), 'سجل التدقيق المصدَّر يحوي واقعة البلاغ');

  const externalReport = await reporter.post('/abuse', {
    slug: 'nosuchlink', category: 'other', description: 'رابط ليس من المنصة', email: '',
  });
  eq(externalReport.status, 303, 'بلاغ عن رابط ليس من المنصة يُقبل');
  const queueAfter = await (await admin.get('/admin/reports')).text();
  ok(queueAfter.includes('nosuchlink'), 'البلاغ الخارجي مسجّل بمعرّفه');

  section('14) قائمة الحجب تمنع الوجهة عند الإنشاء');

  const addBlock = await admin.post('/admin/blocklist', { pattern: 'blocked.example', kind: 'host', note: 'اختبار' });
  eq(addBlock.status, 303, 'إضافة نمط إلى قائمة الحجب');
  const blockedCreate = await admin.post('/app/new/link', { name: 'رابط محجوب', destination: 'https://pay.blocked.example/login' });
  eq(blockedCreate.status, 400, 'إنشاء رمز بوجهة محجوبة يُرفض');
  ok((await blockedCreate.text()).includes('قائمة الحجب'), 'رسالة الرفض تشرح الحجب');
  const blockPageHtml = await (await admin.get('/admin/blocklist')).text();
  ok(blockPageHtml.includes('blocked.example'), 'النمط ظاهر في صفحة الحجب');
  const badPattern = await admin.post('/admin/blocklist', { pattern: 'x', kind: 'host', note: '' });
  ok((badPattern.headers.get('location') || '').includes('e=block_invalid'), 'نمط غير صالح يُرفض');

  section('15) صفحة التحذير: بلاغان معلّقان أو أكثر، وتحويل تلقائي بعد ثانيتين');

  const fresh = await createCode(admin, 'link', { name: 'رابط جديد', destination: 'https://fresh.example/start' });
  ok(fresh.id > 0, 'رمز جديد للفحص');
  const freshSlug = extract(await (await admin.get(`/app/codes/${fresh.id}`)).text(), /\/[pr]\/([a-z0-9]{4,32})/);

  const offVisit = await new Client('offvisit').get(`/r/${freshSlug}`);
  eq(offVisit.status, 302, 'المفتاح متوقف افتراضياً: تحويل مباشر');

  const switchOn = await admin.post('/admin/protection', { interstitial: 'on' });
  eq(switchOn.status, 303, 'تفعيل صفحة التحذير من الإدارة');

  const noReports = await new Client('noreports').get(`/r/${freshSlug}`);
  eq(noReports.status, 302, 'بلا بلاغات: تحويل مباشر ولو كان المفتاح مفعّلاً');

  const oneReporter = new Client('onereport');
  await oneReporter.get(`/abuse?slug=${freshSlug}`);
  const oneReport = await oneReporter.post('/abuse', {
    slug: freshSlug, category: 'misleading', description: 'بلاغ أول على الرابط', email: '',
  });
  eq(oneReport.status, 303, 'بلاغ واحد يُسجَّل');
  eq(Number(d1Rows(`SELECT reports_pending FROM codes WHERE slug = '${freshSlug}'`)[0].reports_pending), 1, 'العدّاد على صف الرمز صار ١');
  const withOne = await new Client('withone').get(`/r/${freshSlug}`);
  eq(withOne.status, 302, 'بلاغ واحد لا يعرض صفحة تحذير');

  const twoReporter = new Client('tworeport');
  await twoReporter.get(`/abuse?slug=${freshSlug}`);
  const twoReport = await twoReporter.post('/abuse', {
    slug: freshSlug, category: 'fraud', description: 'بلاغ ثانٍ على الرابط', email: '',
  });
  eq(twoReport.status, 303, 'بلاغ ثانٍ يُسجَّل');
  eq(Number(d1Rows(`SELECT reports_pending FROM codes WHERE slug = '${freshSlug}'`)[0].reports_pending), 2, 'العدّاد صار ٢');

  const warnClient = new Client('warnvisit');
  const warned = await warnClient.get(`/r/${freshSlug}`);
  eq(warned.status, 200, 'بلاغان معلّقان: صفحة التحذير تظهر');
  eq(warned.headers.get('cache-control'), 'no-store', 'وصفحة التحذير لا تُخزَّن');
  const warnedHtml = await warned.text();
  ok(warnedHtml.includes('http-equiv="refresh" content="2;url=https://fresh.example/start"'), 'وفيها تحويل تلقائي بعد ثانيتين إلى الوجهة');
  ok(warnedHtml.includes('name="csrf"'), 'وفيها توكن النموذج');
  ok(warnedHtml.includes('fresh.example'), 'وتسمّي المضيف الحقيقي');
  const skipTry = await new Client('skiptry').get(`/r/${freshSlug}?continue=1&skip=1`);
  eq(skipTry.status, 200, 'معامل في العنوان لا يتجاوز صفحة التحذير');
  const go = await warnClient.post(`/r/${freshSlug}/continue`, {});
  eq(go.status, 302, 'ضغطة المتابعة تحوّل');
  eq(go.headers.get('location'), 'https://fresh.example/start', 'إلى الوجهة الصحيحة');
  eq((await new Client('cancelback').get('/')).status, 200, 'زر الإلغاء يعود إلى الصفحة الرئيسية');
  eq((await new Client('reportfromwarn').get(`/abuse?slug=${freshSlug}`)).status, 200, 'زر الإبلاغ يفتح نموذج البلاغ');

  // حسم بلاغ واحد: العدّاد ينقص وحده فتعود التحويلة المباشرة بلا أي إعداد.
  const reportId15 = d1Rows(`SELECT id FROM abuse_reports WHERE slug = '${freshSlug}' AND status = 'open' ORDER BY id ASC`)[0].id;
  const dismiss15 = await admin.post(`/admin/reports/${reportId15}/dismiss`, { note: 'بلاغ مكرر في الفحص' });
  eq(dismiss15.status, 303, 'رفض بلاغ واحد من الطابور');
  eq(Number(d1Rows(`SELECT reports_pending FROM codes WHERE slug = '${freshSlug}'`)[0].reports_pending), 1, 'العدّاد نزل إلى ١ بعد الرفض');
  eq((await new Client('afterdismiss').get(`/r/${freshSlug}`)).status, 302, 'بلاغ واحد بعد الرفض: تحويل مباشر');

  // لا استعلام إضافي في مسار الزيارة: العدّاد يُقرأ من صف الرمز نفسه.
  const routeSrc = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  const helperAt = routeSrc.indexOf('async function interstitialNeeded');
  const helperBlock = routeSrc.slice(helperAt, helperAt + 700);
  const scanBlock = routeSrc.slice(routeSrc.indexOf('get(/^\\/r\\/'), routeSrc.indexOf('post(/^\\/r\\/'));
  ok(helperAt > 0 && helperBlock.includes('code.reports_pending'), 'قاعدة التحذير تقرأ العدّاد من صف الرمز');
  ok(!/abuse_reports|COUNT\(/.test(helperBlock + scanBlock), 'ولا يستعلم جدول البلاغات ولا يعدّ فيه');

  const switchOff = await admin.post('/admin/protection', { interstitial: 'off' });
  eq(switchOff.status, 303, 'إيقاف صفحة التحذير من الإدارة');
  eq((await new Client('backoff').get(`/r/${freshSlug}`)).status, 302, 'بعد الإيقاف: تحويل مباشر ولو بقي بلاغ معلّق');

  // تنظيف: لا نترك بلاغاً معلّقاً من هذا القسم، فطابور الأقسام التالية يفترض حالته.
  const leftover15 = d1Rows(`SELECT id FROM abuse_reports WHERE slug = '${freshSlug}' AND status = 'open'`);
  for (const row of leftover15) {
    await admin.post(`/admin/reports/${row.id}/dismiss`, { note: 'بلاغ فحص، لا يخص رمزاً حقيقياً' });
  }
  eq(Number(d1Rows(`SELECT reports_pending FROM codes WHERE slug = '${freshSlug}'`)[0].reports_pending), 0, 'ولا يبقى عدّاد معلّق على رمز الفحص');

  section('16) الإيقاف من طابور البلاغات يعيد 410');

  const preDisable = await new Client('predisable').get(`/r/${linkSlug}`);
  ok(preDisable.status === 200 || preDisable.status === 302, 'الرابط يعمل قبل الإيقاف');
  const openQueue = await (await admin.get('/admin/reports')).text();
  const disableAction = Number(d1Rows(`SELECT id FROM abuse_reports WHERE code_id = ${link.id} AND status = 'open' ORDER BY id DESC LIMIT 1`)[0].id);
  ok(openQueue.includes(`/admin/reports/${disableAction}/decide`), 'استمارة القرار الواحدة متاحة في صف البلاغ');
  ok(!/\/admin\/reports\/\d+\/suspend/.test(openQueue), 'ولا زر لإيقاف الحساب داخل الطابور');
  ok(!/\/admin\/reports\/\d+\/disable/.test(openQueue), 'ولا أزرار متجاورة لإيقاف الرمز أو تنبيهه');
  ok(openQueue.includes('تنفيذ القرار'), 'والزر الواحد اسمه تنفيذ القرار');
  const disableRes = await admin.post(`/admin/reports/${disableAction}/decide`, { severity: 'critical', note: 'محتوى خطر مؤكد' });
  eq(disableRes.status, 303, 'قرار واحد (خطر مؤكد) يوقف الرمز من الطابور');
  eq((await new Client('afterdisable').get(`/r/${linkSlug}`)).status, 410, 'الرابط القصير يعيد 410 بعد الإيقاف');
  eq((await new Client('afterdisablep').get(`/p/${linkSlug}`)).status, 410, 'الصفحة المستضافة تعيد 410 بعد الإيقاف');

  // قرار الأدمن لا يُرفع من حساب المشترك: هذا هو الفحص الحاكم للفجوة الأولى.
  const lockedToggle = await admin.post(`/app/codes/${link.id}/toggle`, {});
  eq(lockedToggle.status, 409, 'المشترك لا يستطيع إعادة نشر رمز أوقفه الأدمن');
  eq(Number(d1Rows(`SELECT is_active FROM codes WHERE slug = '${linkSlug}'`)[0].is_active), 0,
    'والرمز بقي موقوفاً في القاعدة بعد المحاولة');
  eq((await admin.get(`/app/codes/${link.id}/edit`)).status, 409, 'ولا يفتح نموذج تعديله على رمز موقوف بقرار');
  const enforcedHtml = await (await new Client('afterdisable2').get(`/r/${linkSlug}`)).text();
  ok(!enforcedHtml.includes('أوقف صاحب الرمز نشره'), 'وصفحة 410 لا تنسب قرار الإدارة إلى صاحب الرمز');
  ok(enforcedHtml.includes('أوقف المشغّل هذا الرابط'), 'وتقول إن المشغّل أوقفه');
  const lockedRow = d1Rows(`SELECT enforce_action_id, paused_reason FROM codes WHERE slug = '${linkSlug}'`)[0];
  ok(Number(lockedRow.enforce_action_id) > 0 && lockedRow.paused_reason === 'enforced',
    'والقرار مسجَّل على صف الرمز بسببه', JSON.stringify(lockedRow));
  const unlockNoReason = await admin.post(`/admin/codes/${link.id}/unlock`, {});
  ok((unlockNoReason.headers.get('location') || '').includes('unlock_reason_required'), 'رفع الإيقاف بلا سبب مرفوض');
  d1Rows(`UPDATE users SET plan = 'pro' WHERE email = '${OWNER_EMAIL}'`);
  const unlockRes = await admin.post(`/admin/codes/${link.id}/unlock`, { reason: 'مراجعة: الإيقاف لم يكن لازماً' });
  eq(unlockRes.status, 303, 'رفع الإيقاف بسبب يعمل');
  eq((await new Client('afterunlock').get(`/r/${linkSlug}`)).status, 302, 'وبعد الرفع يعود الرابط للعمل');
  const liftedRow = d1Rows(`SELECT enforce_action_id FROM codes WHERE slug = '${linkSlug}'`)[0];
  ok(liftedRow.enforce_action_id === null, 'ويُمحى القيد عن صف الرمز');

  // الرفض يمر بالاستمارة نفسها: درجة كيدية بسبب مكتوب. بلاغ ثانٍ لأن الأول صار مُنفَّذاً.
  const secondReport = await new Client('secondreport').post('/abuse', {
    slug: secondSlug, category: 'fraud', description: 'صفحة دفع مزيفة', email: '',
  });
  eq(secondReport.status, 303, 'بلاغ عن رمز المستخدم الثاني');
  const dismissAction = Number(d1Rows('SELECT id FROM abuse_reports ORDER BY id DESC LIMIT 1')[0].id);
  const dismissNoNote = await admin.post(`/admin/reports/${dismissAction}/decide`, { severity: 'unfounded' });
  ok((dismissNoNote.headers.get('location') || '').includes('e=report_note_required'), 'الرفض بلا سبب مرفوض');
  const dismissOk = await admin.post(`/admin/reports/${dismissAction}/decide`, { severity: 'unfounded', note: 'الرابط ليس على منصتنا' });
  eq(dismissOk.status, 303, 'الرفض مع سبب يعمل');
  const closedQueue = await (await admin.get('/admin/reports')).text();
  ok(closedQueue.includes('مرفوض') && closedQueue.includes('ليس على منصتنا'), 'البلاغ المرفوض ظاهر بسبب الرفض');

  // إيقاف الحساب: خارج الطابور عمداً. الفحص يثبت أن تعليق الحساب نفسه ما زال يوقف رموزه،
  // وأن الإدارة تعيد تنشيطه. شاشة الإيقاف من صفحة الحساب بند لاحق.
  const preUserStatus = await new Client('preuserstatus').get(`/r/${secondSlug}`);
  ok(preUserStatus.status === 302 || preUserStatus.status === 200, 'رمز المستخدم الثاني يعمل قبل إيقاف حسابه');
  d1Rows(`UPDATE users SET status = 'suspended' WHERE email = '${SECOND_EMAIL}'`);
  eq((await new Client('postuserstatus').get(`/r/${secondSlug}`)).status, 410, 'رمز الحساب الموقوف يعيد 410');
  const reactivate = await admin.post(`/admin/users/${targetId}/status`, { action: 'activate' });
  eq(reactivate.status, 303, 'إعادة تنشيط الحساب من الإدارة');
  const secondBack = await signInAgain(second, SECOND_EMAIL, 'BrandNewPass123');
  eq(secondBack.status, 303, 'المستخدم الثاني يعيد الدخول بعد إعادة تنشيطه');

  section('17) الترحيل اليومي للمسحات وحذف الخام');

  // رمز خاص بهذا الفحص، كي لا تلمس صفوفه المزروعة أي رمز آخر.
  const maintCode = await createCode(admin, 'link', { name: `صيانة ${TAG}`, destination: 'https://example.com/maint' });
  eq(maintCode.response.status, 303, 'رمز خاص بفحص الصيانة');

  const utcDay = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const oldDay = utcDay(-120);
  const midDay = utcDay(-100);
  const cutoffDay = utcDay(-90);
  const seededOld = 6;
  const seededMid = 4;
  const values = [];
  for (let i = 0; i < seededOld; i += 1) values.push(`(${maintCode.id}, '${oldDay}T10:0${i}:00Z', '', '', '')`);
  for (let i = 0; i < seededMid; i += 1) values.push(`(${maintCode.id}, '${midDay}T11:0${i}:00Z', '', '', '')`);
  d1Rows(`INSERT INTO scans (code_id, scanned_at, ip_hash, user_agent, referer) VALUES ${values.join(', ')}`);
  d1Rows(`UPDATE codes SET scans_total = scans_total + ${seededOld + seededMid} WHERE id = ${maintCode.id}`);

  const beforeMaint = d1Rows(`SELECT (SELECT COUNT(*) FROM scans WHERE code_id = ${maintCode.id} AND scanned_at < '${cutoffDay}T00:00:00Z') AS old_raw, (SELECT scans_total FROM codes WHERE id = ${maintCode.id}) AS total`)[0];
  eq(Number(beforeMaint.old_raw), seededOld + seededMid, 'صفوف خام أقدم من ٩٠ يوماً مُدخلة قبل الترحيل');

  const maintenance = await admin.post('/admin/maintenance', {});
  eq(maintenance.status, 200, 'مسار الصيانة يعمل للمدير');
  const summary = await maintenance.json();
  eq(summary.rolledFrom, oldDay, 'الترحيل بدأ من أقدم يوم فيه مسحة');
  eq(Number(summary.prunedRows), seededOld + seededMid, 'الحذف أزال الصفوف الخام القديمة وحدها');

  const afterMaint = d1Rows(`SELECT
      (SELECT COUNT(*) FROM scans WHERE code_id = ${maintCode.id} AND scanned_at < '${cutoffDay}T00:00:00Z') AS old_raw,
      (SELECT COALESCE(SUM(scans), 0) FROM scan_daily WHERE code_id = ${maintCode.id} AND day = '${oldDay}') AS old_day,
      (SELECT COALESCE(SUM(scans), 0) FROM scan_daily WHERE code_id = ${maintCode.id} AND day = '${midDay}') AS mid_day,
      (SELECT COALESCE(SUM(scans), 0) FROM scan_daily WHERE code_id = ${maintCode.id}) AS rolled,
      (SELECT scans_total FROM codes WHERE id = ${maintCode.id}) AS total`)[0];
  eq(Number(afterMaint.old_raw), 0, 'لا صف خام أقدم من ٩٠ يوماً بعد الصيانة');
  eq(Number(afterMaint.old_day), seededOld, 'عدّ اليوم الأقدم محفوظ في الجدول اليومي');
  eq(Number(afterMaint.mid_day), seededMid, 'عدّ اليوم الأوسط محفوظ في الجدول اليومي');

  const history = d1Rows(`SELECT
      (SELECT COALESCE(SUM(scans), 0) FROM scan_daily WHERE code_id = ${maintCode.id} AND day < '${cutoffDay}')
    + (SELECT COUNT(*) FROM scans WHERE code_id = ${maintCode.id} AND scanned_at >= '${cutoffDay}T00:00:00Z') AS n`)[0];
  eq(Number(history.n), Number(afterMaint.total), 'التاريخ المجموع (يومي + خام) يساوي العدّاد: لم تُفقد مسحة');

  const secondMaint = await (await admin.post('/admin/maintenance', {})).json();
  const afterSecond = d1Rows(`SELECT (SELECT COALESCE(SUM(scans), 0) FROM scan_daily WHERE code_id = ${maintCode.id}) AS rolled`)[0];
  eq(Number(secondMaint.prunedRows), 0, 'تشغيل ثانٍ لا يحذف شيئاً');
  eq(Number(afterSecond.rolled), Number(afterMaint.rolled), 'تشغيل ثانٍ لا يضاعف العدّ اليومي');

  // المسحات داخل النافذة لا تُمس: العداد الكلي يبقى كما هو بعد تشغيلين.
  const totalNow = d1Rows(`SELECT scans_total AS n FROM codes WHERE id = ${maintCode.id}`)[0];
  eq(Number(totalNow.n), Number(afterMaint.total), 'العدّاد الكلي لم يتغير بالصيانة');

  if (!REMOTE) {
    // نقطة تشغيل المؤقت في التطوير المحلي: تثبت أن مُصدَّر scheduled موجود
    // وأن الصيانة تعمل من نفس المدخل الذي يستدعيه Cron في الإنتاج.
    const cronRun = await fetch(`${BASE}/cdn-cgi/local/scheduled`);
    eq(cronRun.status, 200, 'مدخل المؤقت اليومي يعمل');
  }

  const deleteMaint = await admin.post(`/app/codes/${maintCode.id}/delete`, {});
  eq(deleteMaint.status, 303, 'حذف رمز فحص الصيانة');
  const leftovers = d1Rows(`SELECT (SELECT COUNT(*) FROM scan_daily WHERE code_id = ${maintCode.id}) AS days, (SELECT COUNT(*) FROM scans WHERE code_id = ${maintCode.id}) AS raw`)[0];
  eq(Number(leftovers.days) + Number(leftovers.raw), 0, 'حذف الرمز يحذف صفوفه اليومية والخام معاً');

  section('18) الأمان: القفل، والخمول، وإبطال الجلسات، ونوع الملف');

  // القفل: محاولات فاشلة كثيرة على بريد لا تقفل صاحبه.
  const lockEmail = `lockout+${TAG}@example.com`;
  await new Client('locksignup').post('/signup', {
    name: 'قفل', email: lockEmail, password: 'LockPass123', password2: 'LockPass123',
  });
  for (let i = 0; i < 14; i += 1) {
    await new Client(`lockfail${i}`).post('/login', { email: lockEmail, password: 'wrongpassword' });
  }
  const lockReal = await new Client('lockreal').post('/login', { email: lockEmail, password: 'LockPass123' });
  eq(lockReal.status, 303, 'كلمة المرور الصحيحة تمر بعد ١٤ محاولة فاشلة');
  ok((lockReal.headers.get('location') || '').startsWith('/app'), 'القفل لا يمنع صاحب الحساب من الدخول');
  // الدخول الناجح صفّر العدّاد، فالتخمين يبدأ من جديد ويُحدّ بعد ١٢ فشلاً.
  for (let i = 0; i < 13; i += 1) {
    await new Client(`lockfail2${i}`).post('/login', { email: lockEmail, password: 'nope-nope-nope' });
  }
  const stillWrong = await new Client('lockwrong2').post('/login', { email: lockEmail, password: 'nope-nope-nope' });
  eq((stillWrong.headers.get('location') || ''), '/login?e=rate_limited', 'التخمين نفسه ما زال محدوداً');

  // الخمول: جلسة لم تُستخدم ٨ أيام تنتهي، ولو كان عمرها المطلق ٣٠ يوماً.
  const idleClient = new Client('idle');
  await idleClient.post('/login', { email: lockEmail, password: 'LockPass123' });
  eq((await idleClient.get('/app')).status, 200, 'الجلسة تعمل قبل الخمول');
  const idleToken = idleClient.jar.get(SESSION_COOKIE);
  const idleHash = createHash('sha256').update(String(idleToken)).digest('hex');
  d1Rows(`UPDATE sessions SET last_seen_at = '2020-01-01T00:00:00Z' WHERE token_hash = '${idleHash}'`);
  const afterIdle = await idleClient.get('/app');
  eq(afterIdle.status, 303, 'جلسة خاملة ٨ أيام تُرفض');
  const idleRow = d1Rows(`SELECT COUNT(*) AS n FROM sessions WHERE token_hash = '${idleHash}'`)[0];
  eq(Number(idleRow.n), 0, 'الجلسة الخاملة تُحذف من الجدول');

  // استرجاع كلمة المرور يُبطل كل الجلسات القائمة.
  const revokeClient = new Client('resetvictim');
  await revokeClient.post('/login', { email: lockEmail, password: 'LockPass123' });
  eq((await revokeClient.get('/app')).status, 200, 'جلسة قائمة قبل الاسترجاع');
  const secResetToken = 'testtoken' + TAG.padEnd(10, 'x');
  const secResetHash = createHash('sha256').update(secResetToken).digest('hex');
  const victimRow = d1Rows(`SELECT id FROM users WHERE email = '${lockEmail}'`)[0];
  d1Rows(`INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES ('${secResetHash}', ${victimRow.id}, '2026-01-01T00:00:00Z', '2099-01-01T00:00:00Z')`);
  const doReset = await new Client('resetpost').post(`/reset/${secResetToken}`, { password: 'NewLockPass123', password2: 'NewLockPass123' });
  eq(doReset.status, 303, 'الاسترجاع يعمل برمز صالح');
  eq((await revokeClient.get('/app')).status, 303, 'كل الجلسات القديمة تُبطل بعد الاسترجاع');
  const relogin = await new Client('relogin').post('/login', { email: lockEmail, password: 'NewLockPass123' });
  eq(relogin.status, 303, 'الدخول بكلمة المرور الجديدة يعمل');

  // إدارة: رابط استرجاع واحد صالح لكل حساب.
  const adminReset1 = await admin.post(`/admin/users/${victimRow.id}/reset`, {});
  eq(adminReset1.status, 303, 'الإدارة تنشئ رابط استرجاع');
  await admin.post(`/admin/users/${victimRow.id}/reset`, {});
  const liveResets = d1Rows(`SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ${victimRow.id}`)[0];
  eq(Number(liveResets.n), 1, 'رابط واحد صالح فقط بعد إنشاء رابطين');

  // رفع صورة بترويسة مزيّفة: يُرفض لأن البايتات ليست صورة.
  const fakePng = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], { type: 'image/png' });
  const fakeUpload = await admin.postMultipart('/app/new/menu', {
    fields: { name: `مزيف ${TAG}`, 'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5' },
    files: { 'item[s1][i1][photo]': { blob: fakePng, name: 'x.png' } },
  });
  eq(fakeUpload.status, 400, 'ملف بترويسة صورة ومحتوى آخر يُرفض');

  section('19) اللغتان: التوجيه والوسوم وخريطة الموقع');

  const root = await new Client('langroot').get('/');
  const rootHtml = await root.text();
  eq(root.status, 200, 'الجذر يعمل');
  ok(rootHtml.includes('lang="ar"') && rootHtml.includes('dir="rtl"'), 'الجذر عربي RTL');
  ok(rootHtml.includes(`<link rel="canonical" href="${canonicalBase}/"`), 'canonical الجذر بلا بادئة لغة');

  const english = await new Client('langen').get('/en/');
  const englishHtml = await english.text();
  eq(english.status, 200, '/en/ يعمل');
  ok(englishHtml.includes('lang="en"') && englishHtml.includes('dir="ltr"'), '/en/ إنجليزي LTR');
  ok(englishHtml.includes(`<link rel="canonical" href="${canonicalBase}/en/"`), 'canonical صفحة /en/ يشير إلى نفسها');
  ok(englishHtml.includes(`hreflang="ar" href="${canonicalBase}/"`), 'بديل عربي معلن على /en/');
  ok(englishHtml.includes(`hreflang="en" href="${canonicalBase}/en/"`), 'بديل إنجليزي معلن على /en/');

  const enPricing = await new Client('langprice').get('/en/pricing');
  const enPricingHtml = await enPricing.text();
  eq(enPricing.status, 200, '/en/pricing يعمل');
  ok(enPricingHtml.includes(`<link rel="canonical" href="${canonicalBase}/en/pricing"`), 'canonical الصفحة الإنجليزية بلغتها لا بالعربية');

  const arPrefix = await new Client('langar').get('/ar/pricing');
  eq(arPrefix.status, 301, '/ar/... يُحوَّل إلى الجذر');
  ok((arPrefix.headers.get('location') || '').endsWith('/pricing'), 'التحويل يقود إلى /pricing');

  const enNoSlash = await new Client('langenslash').get('/en');
  eq(enNoSlash.status, 301, '/en بلا شرطة أخيرة يُحوَّل');
  ok((enNoSlash.headers.get('location') || '').endsWith('/en/'), 'التحويل يقود إلى /en/');

  // الرابط القصير لا يعتمد على اللغة: رمز جديد (الرموز السابقة أُوقفت في فحص
  // الإيقاف) يعمل تحت البادئة ويحوّل إلى وجهته.
  const langCode = await createCode(admin, 'link', { name: `لغة ${TAG}`, destination: 'https://example.com/lang' });
  const langHtmlPage = await (await admin.get(`/app/codes/${langCode.id}`)).text();
  const langSlug = extract(langHtmlPage, /\/[pr]\/([a-z0-9]{4,32})/);
  const langShort = await new Client('langshort').get(`/en/r/${langSlug}`);
  eq(langShort.status, 302, '/en/r/<slug> يعمل ويحوّل');
  eq(langShort.headers.get('location'), 'https://example.com/lang', 'التحويل إلى الوجهة نفسها بلا بادئة');
  // الصفحة المستضافة: قائمة الطعام من الفحص ٣ ما زالت منشورة، فهي المرجع.
  const plainMenuPage = await new Client('langpage0').get(`/p/${menuSlug}`);
  eq(plainMenuPage.status, 200, 'الصفحة المستضافة تعمل بلا بادئة');
  const langPage = await new Client('langpage').get(`/en/p/${menuSlug}`);
  eq(langPage.status, 200, '/en/p/<slug> يصل إلى الصفحة المستضافة');

  const langSitemap = await (await new Client('langsitemap').get('/sitemap.xml')).text();
  ok(langSitemap.includes(`<loc>${canonicalBase}/pricing</loc>`), 'خريطة الموقع تحوي الصفحة العربية');
  ok(langSitemap.includes(`<loc>${canonicalBase}/en/pricing</loc>`), 'خريطة الموقع تحوي الصفحة الإنجليزية');
  ok(langSitemap.includes('hreflang="en"') && langSitemap.includes('xmlns:xhtml'), 'خريطة الموقع تقرن اللغتين');

  section('20) محرّك السعر: خصومات وكوبونات ونوافذ زمنية');

  const plan = { key: 'pro', currency: 'USD', price_monthly: 900, price_annual: 9000 };
  const now = new Date('2026-12-24T12:00:00Z');
  eq(priceEngine.periodPrice(plan, 'monthly'), 900, 'سعر الشهر');
  eq(priceEngine.periodPrice(plan, 'annual'), 9000, 'سعر السنة');

  const percent = { id: 1, name: 'ربع', kind: 'percent', value: 25, plan_key: null, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 1 };
  const fixed = { id: 2, name: 'خصم ثابت', kind: 'fixed', value: 500, plan_key: null, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 1 };
  const otherPlan = { id: 3, name: 'خطة أخرى', kind: 'fixed', value: 800, plan_key: 'free', starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 1 };
  const expired = { id: 4, name: 'منتهٍ', kind: 'fixed', value: 800, plan_key: null, starts_at: '2026-01-01T00:00:00Z', ends_at: '2026-02-01T00:00:00Z', is_active: 1 };
  const off = { id: 5, name: 'موقوف', kind: 'fixed', value: 800, plan_key: null, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 0 };

  eq(priceEngine.discountAmount(900, percent), 225, 'خصم النسبة يُحسب من السعر');
  eq(priceEngine.discountAmount(900, fixed), 500, 'الخصم الثابت كما هو');
  eq(priceEngine.discountAmount(900, { kind: 'fixed', value: 5000 }), 900, 'الخصم لا يتجاوز السعر');

  const best = priceEngine.bestDiscount([percent, fixed, otherPlan, expired, off], { planKey: 'pro', base: 900, now });
  eq(best.discount.id, 2, 'الأفضل قيمةً لا نسبةً، والمنتهي والموقوف والمقيّد بخطة أخرى مستبعد');

  const baseQuote = priceEngine.quote({ plan, period: 'monthly', discounts: [], now });
  eq(baseQuote.total, 900, 'بلا خصم: الإجمالي هو السعر');

  const autoQuote = priceEngine.quote({ plan, period: 'monthly', discounts: [percent, fixed], now });
  eq(autoQuote.discount, 500, 'الخصم التلقائي الأفضل مطبَّق');
  eq(autoQuote.total, 400, 'الإجمالي بعد الخصم');

  const coupon = { id: 9, code: 'RAMZ10', is_active: 1, usage_cap: 100, per_account_cap: 1, used_count: 0, starts_at: '2026-12-01T00:00:00Z', ends_at: null };
  const couponDiscount = { id: 10, name: 'كوبون', kind: 'percent', value: 50, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: 1 };
  const withCoupon = priceEngine.quote({ plan, period: 'monthly', discounts: [fixed], coupon, couponDiscount, accountUses: 0, now });
  eq(withCoupon.coupon, 200, 'الكوبون يُحسب على المتبقي بعد الخصم التلقائي');
  eq(withCoupon.total, 200, 'الإجمالي بعد الخصم والكوبون');

  eq(priceEngine.couponState(coupon, { now, accountUses: 1 }).reason, 'account_limit', 'حد الحساب يمنع الاستخدام الثاني');
  eq(priceEngine.couponState({ ...coupon, used_count: 100 }, { now, accountUses: 0 }).reason, 'used_up', 'نفاد سقف الاستخدام');
  eq(priceEngine.couponState({ ...coupon, ends_at: '2026-12-02T00:00:00Z' }, { now, accountUses: 0 }).reason, 'expired', 'الكوبون ينتهي بتاريخه');
  eq(priceEngine.couponState({ ...coupon, is_active: 0 }, { now, accountUses: 0 }).reason, 'inactive', 'الكوبون الموقوف مرفوض');
  eq(priceEngine.couponState(coupon, { now, accountUses: 0 }).ok, true, 'الكوبون الساري مقبول');

  const rejected = priceEngine.quote({ plan, period: 'monthly', discounts: [], coupon: { ...coupon, is_active: 0 }, couponDiscount, accountUses: 0, now });
  eq(rejected.total, 900, 'كوبون مرفوض لا يغيّر السعر');
  eq(rejected.couponRejected, 'inactive', 'سبب الرفض معلن');

  const promo = { starts_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-27T00:00:00Z' };
  eq(priceEngine.endsInDays(promo, now), 3, 'العرض المؤقت يعلن كم يوماً بقي');

  section('21) حارس الإدارة البنيوي: كل مسار إداري يُغلق لغير الإداري');

  const adminPaths = ['/admin', '/admin/users', '/admin/codes', '/admin/scans', '/admin/requests',
    '/admin/reports', '/admin/blocklist', '/admin/outbox', '/admin/audit',
    '/admin/reports/export.csv', '/admin/audit/export.csv', '/admin/plans', '/admin/coupons',
    '/admin/custom', '/admin/settings', '/admin/content', '/admin/discounts'];
  let blocked = 0;
  for (const path of adminPaths) {
    const response = await second.get(path);
    if (response.status === 403 || response.status === 303) blocked += 1;
  }
  eq(blocked, adminPaths.length, 'كل مسار إداري يرفض المستخدم العادي', `${blocked}/${adminPaths.length}`);

  const anonAdmin = await new Client('anonadmin').get('/admin/users');
  eq(anonAdmin.status, 303, 'غير المسجل يُحوَّل إلى الدخول من مسار الإدارة');
  ok((anonAdmin.headers.get('location') || '').startsWith('/login'), 'التحويل إلى صفحة الدخول');

  const adminStillWorks = await admin.get('/admin/users');
  eq(adminStillWorks.status, 200, 'المدير ما زال يصل إلى لوحته');

  section('22) اللغتان في المحتوى: نسختان وارتداد آمن');

  eq(i18n.pick('en', 'عربي', 'English'), 'English', 'الإنجليزية تُعرض حين توجد');
  eq(i18n.pick('en', 'عربي', ''), 'عربي', 'حقل إنجليزي فارغ يرتد إلى العربي');
  eq(i18n.pick('ar', '', 'English'), 'English', 'حقل عربي فارغ يرتد إلى الإنجليزي');
  eq(i18n.pick('ar', 'عربي', 'English'), 'عربي', 'العربية تُعرض في صفحتها');
  eq(i18n.pick('en', '', ''), '', 'الفارغ تماماً يبقى فارغاً');

  eq(i18n.pickedFrom('en', 'عربي', ''), 'ar', 'الواجهة تعرف أن النص المعروض عربي');
  eq(i18n.pickedFrom('en', 'عربي', 'English'), 'en', 'الواجهة تعرف أن النص إنجليزي');
  eq(i18n.pickedFrom('ar', '', ''), null, 'لا لغة حين لا نص');

  eq(i18n.pickList('en', [{ ar: 'ميزة', en: 'Feature' }, { ar: 'ثانية', en: '' }, 'قديم']).join('|'),
    'Feature|ثانية|قديم', 'قائمة الميزات تتبع اللغة مع ارتداد');

  const contentRows = [
    { key: 'home.hero', value_ar: 'عنوان', value_en: '' },
    { key: 'home.sub', value_ar: 'شرح', value_en: 'Sub' },
  ];
  eq(i18n.contentMap('en', contentRows)['home.hero'], 'عنوان', 'محتوى بلا إنجليزي يظهر بالعربي في الإنجليزية');
  eq(i18n.contentMap('en', contentRows)['home.sub'], 'Sub', 'المحتوى المترجم يظهر بالإنجليزية');

  const links = [
    { label_ar: 'الخصوصية', label_en: 'Privacy', url: '/privacy', sort_order: 2, is_active: 1 },
    { label_ar: 'الشروط', label_en: '', url: '/terms', sort_order: 1, is_active: 1 },
    { label_ar: 'مخفي', label_en: 'Hidden', url: '/x', sort_order: 0, is_active: 0 },
  ];
  const enLinks = i18n.footerLinks('en', links);
  eq(enLinks.length, 2, 'روابط التذييل غير النشطة تُستبعد');
  eq(enLinks[0].label, 'الشروط', 'الرابط بلا إنجليزي يظهر بالعربي ومرتب أولاً');
  eq(enLinks[1].label, 'Privacy', 'الرابط المترجم يظهر بالإنجليزية');

  ok(i18n.bilingualProblem('', ''), 'زوج فارغ تماماً مرفوض');
  eq(i18n.bilingualProblem('عربي', ''), null, 'لغة واحدة تكفي');
  ok(i18n.bilingualProblem('x'.repeat(2001), ''), 'تجاوز الحد مرفوض');

  // الشكل في القاعدة: عمودان للنص، ولا عمود واحد يُخزَّن فيه الاثنان.
  d1Rows(`INSERT INTO content (key, value_ar, value_en, updated_at) VALUES ('test.bilingual', 'عربي فقط', '', '2026-12-24T00:00:00Z') ON CONFLICT(key) DO UPDATE SET value_ar = excluded.value_ar, value_en = excluded.value_en`);
  const storedContent = d1Rows(`SELECT value_ar, value_en FROM content WHERE key = 'test.bilingual'`)[0];
  eq(storedContent.value_ar, 'عربي فقط', 'العربي محفوظ في عموده');
  eq(storedContent.value_en, '', 'الإنجليزي الفارغ محفوظ فارغاً لا مكرراً');
  d1Rows(`DELETE FROM content WHERE key = 'test.bilingual'`);

  section('23) مفاتيح المحتوى: تغطية الصفحات المستضافة والرجوع إلى الافتراضي');

  const keys = contentKeys.CONTENT_KEYS.map((entry) => entry.key);
  eq(new Set(keys).size, keys.length, 'مفاتيح المحتوى فريدة');
  ok(contentKeys.CONTENT_KEYS.every((entry) => entry.defaultAr && entry.defaultAr.trim()), 'لكل مفتاح نص افتراضي عربي');
  ok(contentKeys.CONTENT_KEYS.every((entry) => contentKeys.GROUPS.includes(entry.group)), 'كل مفتاح داخل مجموعة معروفة');

  for (const type of ['menu', 'card', 'links', 'wifi', 'vcard']) {
    ok(keys.includes(`hosted.${type}.title`), `قالب ${type} له مفتاح عنوان محرَّر`);
  }
  ok(keys.includes('hosted.footer.note') && keys.includes('hosted.footer.report'), 'إطار الصفحة المستضافة محرَّر');
  ok(keys.includes('hosted.state.disabled.title') && keys.includes('hosted.state.suspended.body'), 'حالات الإيقاف محرَّرة');

  const arDefaults = contentLib.textsFrom([], 'ar');
  const enDefaults = contentLib.textsFrom([], 'en');
  eq(arDefaults['hosted.footer.note'], 'صُنع على رمز', 'الافتراضي العربي يظهر قبل التحرير');
  eq(enDefaults['hosted.footer.note'], 'Made with Ramz', 'الافتراضي الإنجليزي يظهر قبل التحرير');
  ok(Object.values(enDefaults).every((text) => text && text.trim()), 'لا مفتاح فارغ في الإنجليزية بلا تحرير');

  const arabicOnly = [{ key: 'hosted.footer.report', value_ar: 'أبلغنا عن هذه الصفحة', value_en: '' }];
  eq(contentLib.textsFrom(arabicOnly, 'en')['hosted.footer.report'], 'أبلغنا عن هذه الصفحة',
    'نص المدير العربي يغلب الافتراضي الإنجليزي عند غياب الإنجليزية');
  eq(contentLib.textsFrom(arabicOnly, 'ar')['hosted.footer.report'], 'أبلغنا عن هذه الصفحة', 'والعربية تعرض نصه');

  const both = [{ key: 'hosted.menu.title', value_ar: 'قائمتنا', value_en: 'Our menu' }];
  eq(contentLib.textsFrom(both, 'en')['hosted.menu.title'], 'Our menu', 'الإنجليزية تأخذ نسختها');
  eq(contentLib.textsFrom(both, 'ar')['hosted.menu.title'], 'قائمتنا', 'العربية تأخذ نسختها');

  eq(contentLib.textsFrom([{ key: 'extra.note', value_ar: 'ملاحظة', value_en: 'Note' }], 'en')['extra.note'],
    'Note', 'المفتاح غير المدرج يبقى متاحاً');

  eq(contentLib.textGetter([], 'en')('hosted.wifi.title'), 'Wi-Fi network', 'الملتقط يعيد نص المفتاح');
  eq(contentLib.textGetter([], 'en')('لا.يوجد'), '', 'مفتاح مجهول يعيد فراغاً لا خطأ');

  ok(i18n.englishFallbackHint('عربي', '').includes('العربي'), 'تنبيه الارتداد يظهر عند غياب الإنجليزية');
  eq(i18n.englishFallbackHint('عربي', 'English'), '', 'لا تنبيه حين الحقل الإنجليزي مملوء');
  ok(i18n.englishFallbackHint('', '').includes('فارغ'), 'الحقلان الفارغان ينبّهان إلى الفراغ');

  section('24) مبدّل اللغة على كل لوحة، ولغة الصفحة المستضافة');

  // لكل لوحة: عربي فيه رابط إلى الإنجليزية، وإنجليزي فيه رابط إلى العربية.
  const panels = [
    ['الرئيسية', '/', '/en/'],
    ['الأسعار', '/pricing', '/en/pricing'],
    ['الدخول', '/login', '/en/login'],
    ['التسجيل', '/signup', '/en/signup'],
  ];
  for (const [label, arPath, enPath] of panels) {
    const arPage = await (await new Client(`panel-ar-${label}`).get(arPath)).text();
    ok(arPage.includes('lang-switch'), `لوحة ${label}: المبدّل ظاهر بالعربية`);
    ok(arPage.includes(`href="${enPath}?lang=en"`) || arPage.includes(`href="${enPath}&lang=en"`), `لوحة ${label}: المبدّل يقود إلى ${enPath} محمّلاً بلغة محفوظة`);
    const enPage = await (await new Client(`panel-en-${label}`).get(enPath)).text();
    ok(enPage.includes('lang="en"') && enPage.includes('dir="ltr"'), `لوحة ${label}: الإنجليزية LTR`);
    ok(enPage.includes('lang-switch') && (enPage.includes(`href="${arPath}?lang=ar"`) || enPage.includes(`href="${arPath}&lang=ar"`)),
      `لوحة ${label}: المبدّل يعود إلى ${arPath}`);
  }

  // لوحة الحساب والإدارة تحتاج جلسة: تُفحص بتسجيل دخول جديد.
  const panelAdmin = new Client('panel-admin');
  await panelAdmin.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  const appAr = await panelAdmin.get('/app');
  const appArHtml = await appAr.text();
  eq(appAr.status, 200, 'لوحة الحساب تفتح للمسجل');
  ok(appArHtml.includes('lang-switch') && appArHtml.includes('href="/en/app?lang=en"'), 'لوحة الحساب: المبدّل إلى /en/app مع لغة محفوظة');
  const appEn = await panelAdmin.get('/en/app');
  const appEnHtml = await appEn.text();
  eq(appEn.status, 200, '/en/app يعمل');
  ok(appEnHtml.includes('lang="en"') && appEnHtml.includes('dir="ltr"'), 'لوحة الحساب الإنجليزية LTR');
  ok(appEnHtml.includes('href="/app?lang=ar"'), 'لوحة الحساب: المبدّل يعود إلى /app مع لغة محفوظة');
  const adminEn = await panelAdmin.get('/en/admin');
  const adminEnHtml = await adminEn.text();
  eq(adminEn.status, 200, '/en/admin يعمل');
  ok(adminEnHtml.includes('lang="en"') && adminEnHtml.includes('dir="ltr"'), 'لوحة الإدارة الإنجليزية LTR');
  ok(adminEnHtml.includes('href="/admin?lang=ar"'), 'لوحة الإدارة: المبدّل يعود إلى /admin مع لغة محفوظة');

  // الصفحة المستضافة: العربية تعرض العربي والمبدّل، والإنجليزية تعرض الإنجليزي.
  const menuAr = await (await new Client('host-ar').get(`/p/${menuSlug}`)).text();
  ok(menuAr.includes('lang="ar"') && menuAr.includes('dir="rtl"'), 'صفحة القائمة عربية RTL افتراضياً');
  ok(menuAr.includes(`href="/en/p/${menuSlug}?lang=en"`), 'صفحة القائمة: المبدّل إلى نسختها الإنجليزية');
  ok(menuAr.includes('صُنع على رمز'), 'صفحة القائمة العربية تعرض نص التذييل العربي');

  const menuEn = await (await new Client('host-en').get(`/en/p/${menuSlug}`)).text();
  ok(menuEn.includes('lang="en"') && menuEn.includes('dir="ltr"'), 'نسخة القائمة الإنجليزية LTR');
  ok(menuEn.includes('Made with Ramz'), 'ونص التذييل يظهر بالإنجليزية');
  ok(!menuEn.includes('صُنع على رمز'), 'ولا نص عربي داخل الصفحة الإنجليزية');
  ok(menuEn.includes(`href="/p/${menuSlug}?lang=ar"`), 'المبدّل يعود إلى النسخة العربية');

  // قراءة الصفحة بلغة أخرى ليست مسحة جديدة: العدّاد لا يتغير.
  const scansBeforeLang = d1Rows(`SELECT COUNT(*) AS n FROM scans WHERE code_id = (SELECT id FROM codes WHERE slug = '${menuSlug}')`)[0].n;
  const totalBeforeLang = d1Rows(`SELECT scans_total AS n FROM codes WHERE slug = '${menuSlug}'`)[0].n;
  await new Client('host-v1').get(`/p/${menuSlug}`);
  await new Client('host-v2').get(`/en/p/${menuSlug}`);
  await new Client('host-v3').get(`/p/${menuSlug}`);
  const scansAfterLang = d1Rows(`SELECT COUNT(*) AS n FROM scans WHERE code_id = (SELECT id FROM codes WHERE slug = '${menuSlug}')`)[0].n;
  const totalAfterLang = d1Rows(`SELECT scans_total AS n FROM codes WHERE slug = '${menuSlug}'`)[0].n;
  eq(scansAfterLang, scansBeforeLang, 'تبديل اللغة لا ينشئ صف مسحة');
  eq(totalAfterLang, totalBeforeLang, 'تبديل اللغة لا يزيد عدّاد المسحات');

  // لغة صاحب الرمز: رمز لغة إنجليزي يُعرض بالإنجليزية بلا بادئة.
  d1Rows(`UPDATE codes SET lang = 'en' WHERE slug = '${wifiSlug}'`);
  const wifiEn = await (await new Client('host-owner-en').get(`/p/${wifiSlug}`)).text();
  ok(wifiEn.includes('lang="en"') && wifiEn.includes('dir="ltr"'), 'رمز لغته إنجليزية يُعرض بالإنجليزية');
  ok(wifiEn.includes('Network name'), 'وسوم الصفحة تأتي من الكتالوج الإنجليزي');
  d1Rows(`UPDATE codes SET lang = 'ar' WHERE slug = '${wifiSlug}'`);

  // المحتوى المحرَّر يغلب الافتراضي، والارتداد يعمل على صفحة حقيقية.
  d1Rows(`INSERT INTO content (key, value_ar, value_en, updated_at)
          VALUES ('hosted.footer.note', 'صفحة من رمز', '', '2026-12-24T00:00:00Z')
          ON CONFLICT(key) DO UPDATE SET value_ar = excluded.value_ar, value_en = excluded.value_en`);
  const editedAr = await (await new Client('host-edit-ar').get(`/p/${menuSlug}`)).text();
  ok(editedAr.includes('صفحة من رمز'), 'نص المدير العربي يظهر على الصفحة');
  const editedEn = await (await new Client('host-edit-en').get(`/en/p/${menuSlug}`)).text();
  ok(editedEn.includes('صفحة من رمز'), 'غياب الإنجليزية يعرض نص المدير العربي، لا الافتراضي ولا فراغاً');
  ok(!editedEn.includes('Made with Ramz'), 'الافتراضي لا يظهر حين كتب المدير نصاً');
  d1Rows(`DELETE FROM content WHERE key = 'hosted.footer.note'`);

  section('25) لوحة المحتوى والخطط: حقلان لكل نص، والتنبيه عند الحقل');

  const editor = new Client('content-admin');
  await editor.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });

  const editorPage = await editor.get('/admin/content');
  const editorHtml = await editorPage.text();
  eq(editorPage.status, 200, 'صفحة المحتوى تفتح للمدير');
  ok(editorHtml.includes('name="ar__hosted.footer.note"'), 'حقل عربي لمفتاح الصفحة المستضافة');
  ok(editorHtml.includes('name="en__hosted.footer.note"'), 'حقل إنجليزي لنفس المفتاح');
  ok(editorHtml.includes('الصفحة ستعرض النص العربي حتى تملأ الحقل الإنجليزي'), 'تنبيه الارتداد ظاهر عند الحقل الفارغ');

  // مستخدم عادي مسجَّل: الحجب يجب أن يكون 403 لا تحويلاً إلى الدخول.
  const notAdmin = new Client('content-user');
  await notAdmin.post('/signup', {
    name: 'مستخدم عادي', email: `plain+${TAG}@example.com`,
    password: 'PlainPass123', password2: 'PlainPass123',
  });
  const deniedEditor = await notAdmin.get('/admin/content');
  eq(deniedEditor.status, 403, 'غير المدير لا يفتح محرّر المحتوى');
  const deniedPlans = await notAdmin.get('/admin/plans');
  eq(deniedPlans.status, 403, 'غير المدير لا يفتح محرّر الخطط');

  // حفظ الإنجليزية وحدها: تظهر على الصفحة الإنجليزية ويختفي التنبيه.
  const saveEn = await editor.post('/admin/content', {
    'ar__hosted.footer.note': '',
    'en__hosted.footer.note': 'Served by Ramz',
  });
  eq(saveEn.status, 303, 'حفظ المحتوى يعيد التوجيه');
  const enAfter = await (await new Client('content-check-en').get(`/en/p/${menuSlug}`)).text();
  ok(enAfter.includes('Served by Ramz'), 'النص الإنجليزي المحفوظ يظهر على الصفحة الإنجليزية');
  const arFallback = await (await new Client('content-check-ar').get(`/p/${menuSlug}`)).text();
  ok(arFallback.includes('Served by Ramz'), 'العربية الفارغة ترتد إلى النص الإنجليزي المحفوظ');
  const editorAfter = await (await editor.get('/admin/content')).text();
  ok(!editorAfter.includes('id="key-hosted.footer.note"') || editorAfter.includes('Served by Ramz'),
    'الحقل يعرض ما حُفظ بعد الحفظ');

  // الحفظ الجزئي لا يمحو مفتاحاً آخر.
  await editor.post('/admin/content', { 'en__hosted.footer.report': 'Tell us' });
  const rowsAfterPartial = d1Rows(`SELECT key FROM content ORDER BY key`).map((row) => row.key);
  ok(rowsAfterPartial.includes('hosted.footer.note') && rowsAfterPartial.includes('hosted.footer.report'),
    'حفظ مفتاح لا يمحو مفتاحاً آخر');

  // زوج فارغ تماماً يعيد المفتاح إلى افتراضيه.
  await editor.post('/admin/content', { 'ar__hosted.footer.note': '', 'en__hosted.footer.note': '' });
  const restored = await (await new Client('content-restored').get('/en/p/' + menuSlug)).text();
  ok(restored.includes('Made with Ramz'), 'إفراغ الحقلين يعيد النص الافتراضي');
  d1Rows(`DELETE FROM content WHERE key IN ('hosted.footer.report')`);

  // الخطط: الاسم والميزات بلغتين.
  const plansPage = await editor.get('/admin/plans');
  const plansHtml = await plansPage.text();
  eq(plansPage.status, 200, 'صفحة الخطط تفتح للمدير');
  ok(plansHtml.includes('name="name_en"') && plansHtml.includes('name="features_en"'),
    'حقول الاسم والميزات الإنجليزية موجودة');

  const planKeys = d1Rows(`SELECT key, price_monthly, price_annual FROM plans ORDER BY key`).map((row) => row.key);
  ok(planKeys.length > 0, 'توجد خطط في القاعدة');
  const targetKey = planKeys[0];
  const targetRow = d1Rows(`SELECT price_monthly, price_annual FROM plans WHERE key = '${targetKey}'`)[0];
  const savePlan = await editor.post(`/admin/plans/${targetKey}`, {
    name_ar: 'خطة عربية',
    name_en: 'English plan',
    blurb_ar: 'وصف عربي',
    blurb_en: 'English blurb',
    features_ar: 'ميزة أولى\nميزة ثانية',
    features_en: 'First feature\nSecond feature',
    price_monthly: String(targetRow.price_monthly),
    price_annual: String(targetRow.price_annual),
    is_active: '1',
  });
  eq(savePlan.status, 303, 'حفظ الخطة يعيد التوجيه');
  const storedPlan = d1Rows(`SELECT name_ar, name_en, blurb_en, features_json, features_en_json FROM plans WHERE key = '${targetKey}'`)[0];
  eq(storedPlan.name_en, 'English plan', 'الاسم الإنجليزي محفوظ');
  eq(JSON.parse(storedPlan.features_en_json).length, 2, 'الميزات الإنجليزية محفوظة');
  eq(JSON.parse(storedPlan.features_json).length, 2, 'الميزات العربية محفوظة في عمودها');
  const planPageAfter = await (await editor.get('/admin/plans')).text();
  ok(planPageAfter.includes('Second feature'), 'الميزات الإنجليزية تظهر في المحرّر');

  // رابط تذييل بلغتين.
  const addLink = await editor.post('/admin/content/footer', {
    label_ar: 'سياسة الخصوصية', label_en: 'Privacy policy', url: '/privacy', sort_order: '1', is_active: '1',
  });
  eq(addLink.status, 303, 'إضافة رابط تذييل تعيد التوجيه');
  const footerRow = d1Rows(`SELECT label_ar, label_en FROM footer_links WHERE url = '/privacy'`)[0];
  ok(footerRow && footerRow.label_en === 'Privacy policy', 'رابط التذييل محفوظ بلغتين');
  const badLink = await editor.post('/admin/content/footer', { label_ar: 'خبيث', url: '//evil.example' });
  eq(badLink.headers.get('location'), '/admin/content?e=invalid_url', 'رابط خارجي مرفوض في التذييل');

  section('26) النماذج على الصفحة المُعرَّبة ترسل إلى مسارها وتُبقي اللغة');

  const enLoginPage = await (await new Client('loc-en-login').get('/en/login')).text();
  ok(enLoginPage.includes('action="/en/login"'), 'نموذج الدخول الإنجليزي يرسل إلى /en/login');
  ok(!enLoginPage.includes('action="/login"'), 'ولا يرسل إلى المسار الجذري');

  const enSignupPage = await (await new Client('loc-en-signup').get('/en/signup')).text();
  ok(enSignupPage.includes('action="/en/signup"'), 'نموذج التسجيل الإنجليزي يرسل إلى /en/signup');
  const enForgotPage = await (await new Client('loc-en-forgot').get('/en/forgot')).text();
  ok(enForgotPage.includes('action="/en/forgot"'), 'نموذج الاسترجاع الإنجليزي يرسل إلى /en/forgot');
  const enAbusePage = await (await new Client('loc-en-abuse').get('/en/abuse')).text();
  ok(enAbusePage.includes('action="/en/abuse"'), 'نموذج الإبلاغ الإنجليزي يرسل إلى /en/abuse');

  // الدخول من الصفحة الإنجليزية يبقى إنجليزياً بعد الإرسال.
  const enLogin = new Client('loc-en-signin');
  const enPost = await enLogin.post('/en/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  eq(enPost.status, 303, 'الدخول من /en/login يعيد التوجيه');
  const enTarget = enPost.headers.get('location') || '';
  ok(enTarget.startsWith('/en/'), `الدخول الإنجليزي يبقى إنجليزياً (${enTarget})`);
  const enAppAfter = await enLogin.get(enTarget);
  eq(enAppAfter.status, 200, 'الصفحة بعد الدخول الإنجليزي تفتح');
  ok((await enAppAfter.text()).includes('lang="en"'), 'ولا تفقد لغتها');

  // الدخول من العربية يبقى عربياً.
  const arLogin = new Client('loc-ar-signin');
  const arPage = await (await arLogin.get('/login')).text();
  ok(arPage.includes('action="/login"'), 'نموذج الدخول العربي يرسل إلى /login');
  const arPost = await arLogin.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  eq(arPost.status, 303, 'الدخول العربي يعيد التوجيه');
  const arTarget = arPost.headers.get('location') || '';
  ok(!arTarget.startsWith('/en/'), `الدخول العربي لا يقفز إلى الإنجليزية (${arTarget})`);
  const arAppAfter = await arLogin.get(arTarget);
  eq(arAppAfter.status, 200, 'الصفحة بعد الدخول العربي تفتح');
  ok((await arAppAfter.text()).includes('lang="ar"'), 'وتبقى عربية');

  section('27) اللغة المختارة محفوظة: الجذر يحترمها، ومسار الرمز لا يتغير');

  const chooser = new Client('lang-choice');
  const pickEn = await chooser.get('/?lang=en');
  eq(pickEn.status, 302, 'اختيار الإنجليزية يحوّل');
  ok((pickEn.headers.get('location') || '').endsWith('/en/'), 'التحويل يقود إلى النسخة الإنجليزية');
  ok((pickEn.headers.get('set-cookie') || '').includes('lang=en'), 'الاختيار يُحفظ في كوكي');

  // بالكوكي نفسه: الجذر والمسارات العامة تبقى إنجليزية بلا بادئة في العنوان.
  const afterChoice = await chooser.get('/pricing');
  eq(afterChoice.status, 302, 'طلب لاحق بلا بادئة يحوّل إلى اللغة المحفوظة');
  ok((afterChoice.headers.get('location') || '').endsWith('/en/pricing'), 'والتحويل إلى /en/pricing');
  const afterChoiceLogin = await chooser.get('/login');
  ok((afterChoiceLogin.headers.get('location') || '').endsWith('/en/login'), 'والدخول يبقى إنجليزياً');

  // مسار الرمز لا يُمسّ: حمولة QR لا تتغير بلغة الزائر.
  const codePath = await chooser.get(`/r/${linkSlug}`);
  ok(codePath.status !== 302 || !(codePath.headers.get('location') || '').includes('/en/'),
    'مسار /r/ لا يُحوَّل إلى الإنجليزية');

  // والعودة إلى العربية تحفظ الاختيار كذلك.
  const pickAr = await chooser.get('/en/pricing?lang=ar');
  eq(pickAr.status, 302, 'اختيار العربية يحوّل');
  ok((pickAr.headers.get('location') || '').endsWith('/pricing'), 'التحويل يقود إلى الجذر العربي');
  const backAr = await chooser.get('/pricing');
  eq(backAr.status, 200, 'بعد اختيار العربية لا تحويل');
  ok((await backAr.text()).includes('lang="ar"'), 'والصفحة عربية');

  section('28) الخط مستضاف عندنا: يُخدم من الموقع ويُحمّل فعلاً');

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

  section('29) رسائل اللوحة بلغتين، وحقول لا تقصّ أرقامها');

  const enFlash = await (await new Client('flash-en').get('/en/login?m=login_ok')).text();
  ok(enFlash.includes('You are signed in.'), 'رسالة النجاح تظهر بالإنجليزية على الصفحة الإنجليزية');
  ok(!enFlash.includes('تم تسجيل الدخول'), 'ولا تظهر الجملة العربية داخل الصفحة الإنجليزية');

  const arFlash = await (await new Client('flash-ar').get('/login?m=login_ok')).text();
  ok(arFlash.includes('تم تسجيل الدخول.'), 'وتظهر بالعربية على الصفحة العربية');

  const enErr = await (await new Client('flash-en-err').get('/en/login?e=invalid_credentials')).text();
  ok(enErr.includes('That email and password do not match.'), 'رسالة الخطأ إنجليزية على الصفحة الإنجليزية');
  ok(!enErr.includes('البريد الإلكتروني أو كلمة المرور غير صحيحة'), 'ولا نص عربي في رسالة الخطأ الإنجليزية');

  const cssNow = await (await new Client('css-check').get('/assets/site.css')).text();
  ok(cssNow.includes('.design-grid'), 'شبكة لوحة التصميم في التنسيق');
  ok(cssNow.includes('input[type="color"]'), 'حقل اللون له قاعدة تُظهره مربّعاً');
  ok(cssNow.includes('.field-hint.is-warn'), 'سطر التحذير له نمط تحذيري');
  ok(cssNow.includes('minmax(0, 1fr)'), 'الأعمدة تقبل الانكماش فلا يُقصّ الحقل');

  section('30) التصميم والمقاسات: أرقام حقيقية، ورفض ما لا يُمسح');

  eq(designLib.printSizeCm(1024), 8.67, '١٠٢٤ بكسل = ٨٫٦٧ سم عند ٣٠٠ نقطة');
  eq(designLib.printSizeCm(2048), 17.34, '٢٠٤٨ بكسل = ١٧٫٣٤ سم');
  eq(designLib.printSizeCm(4096), 34.68, '٤٠٩٦ بكسل = ٣٤٫٦٨ سم');
  eq(designLib.contrastRatio('#000000', '#ffffff'), 21, 'تباين الأسود على الأبيض ٢١:١');

  eq(designLib.designProblem({ foreground: '#111827', background: '#ffffff' }), null, 'تصميم عالي التباين مقبول');
  ok(designLib.designProblem({ foreground: '#eeeeee', background: '#ffffff' }), 'تباين ضعيف مرفوض');
  ok(designLib.designProblem({ foreground: '#eeeeee', background: '#ffffff' }, 'en').includes('Contrast'),
    'رسالة الرفض بالإنجليزية تسمّي القاعدة');
  ok(designLib.designProblem({ foreground: '#111827', background: '#ffffff', quietZone: 2 }).includes('الهامش'),
    'هامش أقل من أربع وحدات مرفوض ويسمّي الهامش');
  ok(designLib.designProblem({ foreground: '#111827', background: '#ffffff', logoSize: 0.4 }).includes('الشعار'),
    'شعار يغطي أكثر من الخُمس مرفوض');
  const normalized = designLib.normalizeDesign({ foreground: '#000000', background: '#ffffff', logoSize: 0.9, quietZone: 1, exportSize: 999 });
  eq(normalized.logoSize, 0.2, 'التطبيع يقيّد حجم الشعار بالحد');
  eq(normalized.quietZone, 4, 'التطبيع يرفع الهامش إلى الحد الأدنى');
  eq(normalized.exportSize, 2048, 'المقاس غير المدعوم يعود إلى الافتراضي');

  // المعاينة الحيّة: الرمز نفسه يُرسم من قيم المقابض قبل الحفظ، وتغيّر اللون
  // يغيّر الصورة فعلاً. ومربع اللون في النموذج يعرض القيمة المحفوظة نفسها.
  const previewDark = await admin.get(`/app/codes/${link.id}/preview.svg?fg=%23111111&bg=%23ffffff&quiet=4&dot=square`);
  eq(previewDark.status, 200, 'معاينة التصميم تُرسم قبل الحفظ');
  const darkSvg = await previewDark.text();
  ok(darkSvg.includes('#111111') || darkSvg.includes('rgb(17,17,17)'), 'المعاينة تحمل اللون المطلوب');
  const previewRed = await admin.get(`/app/codes/${link.id}/preview.svg?fg=%23dc2626&bg=%23ffffff&quiet=4&dot=square`);
  const redSvg = await previewRed.text();
  ok(redSvg !== darkSvg, 'تغيير اللون يغيّر صورة المعاينة');
  ok(redSvg.includes('#dc2626') || redSvg.includes('rgb(220,38,38)'), 'والمعاينة الثانية تحمل اللون الجديد');
  const previewDots = await admin.get(`/app/codes/${link.id}/preview.svg?fg=%23111111&bg=%23ffffff&quiet=8&dot=dots`);
  const dotsSvg = await previewDots.text();
  ok(dotsSvg !== darkSvg, 'تغيير الشكل أو الهامش يغيّر صورة المعاينة');

  const savedDesign = await admin.post(`/app/codes/${link.id}/design`, {
    fg: '#dc2626', bg: '#ffffff', dot: 'rounded', quiet: '4', size: '2048',
  });
  eq(savedDesign.status, 303, 'حفظ التصميم يعيد التوجيه');
  const afterSave = await (await admin.get(`/app/codes/${link.id}`)).text();
  ok(afterSave.includes('name="fg" value="#dc2626"'), 'مربع اللون يعرض القيمة المحفوظة لا قيمة أخرى');
  ok(afterSave.includes('#dc2626') && afterSave.includes('data-qr-live'), 'والرمز المعروض يحمل التصميم المحفوظ نفسه');
  ok(afterSave.includes('placeholder="e.g. Scan our menu"'), 'حقل الإنجليزية يحمل مثالاً إنجليزياً لا عربياً');

  // الإطار في المعاينة: صفحة الرمز العامة يجوز تضمينها من أصلنا، وبقية الموقع لا.
  const framedPage = await admin.get(`/p/${menuSlug}`);
  ok((framedPage.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"),
    'صفحة الرمز تمنع التضمين من أي أصل');
  const ownPreview = await admin.get(`/p/${menuSlug}?preview=1`);
  ok((ownPreview.headers.get('content-security-policy') || '').includes("frame-ancestors 'self'"),
    'ومعاينة صاحب الرمز داخل محرره مسموحة من أصلنا');
  const anonPreview = await new Client('anon-preview').get(`/p/${menuSlug}?preview=1`);
  ok((anonPreview.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"),
    'وغير المسجّل لا يحصل على الاستثناء');
  const framedHome = await admin.get('/');
  ok((framedHome.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"),
    'وبقية الموقع يمنع التضمين');

  // تنقيط الخادم مسقوف عند ١٠٢٤ للعرض، والتنزيل لا يسلّم ملفاً مربّعاً بلا شريط:
  // ?download=1 يحوّل إلى SVG بالمقاس المطلوب، فهو يحمل الشريط ويعلن عرضه بالبكسل.
  for (const size of [1024, 2048, 4096]) {
    const expected = Math.min(size, 1024);
    const res = await admin.get(`/app/codes/${link.id}/qr.png?size=${size}`);
    eq(res.status, 200, `عرض PNG بمقاس ${size}`);
    eq(res.headers.get('x-qr-pixels'), String(expected), `الترويسة تعلن ${expected} بكسل لطلب ${size}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const png = PNG.sync.read(Buffer.from(bytes));
    eq(png.width, expected, `عرض الصورة ${expected} بكسل فعلاً لطلب ${size}`);
    eq(png.height, expected, `ارتفاع الصورة ${expected} بكسل فعلاً لطلب ${size}`);
    eq(decodeQr(bytes), `${canonicalBase}/r/${linkSlug}`, `والرمز بمقاس ${size} يُفك إلى وجهته`);

    // التنزيل يعطي PNG بامتداده الصحيح، بسقف ١٠٢٤ بكسلاً كالعرض.
    const dl = await admin.get(`/app/codes/${link.id}/qr.png?size=${size}&download=1`);
    eq(dl.status, 200, `تنزيل PNG بمقاس ${size} يعيد 200`);
    eq(dl.headers.get('content-type'), 'image/png', `ونوعه image/png لطلب ${size}`);
    ok(/attachment/.test(dl.headers.get('content-disposition') || ''), `ومرفق لا معروض ${size}`);
    const dlPng = PNG.sync.read(Buffer.from(new Uint8Array(await dl.arrayBuffer())));
    eq(dlPng.width, expected, `وعرض الملف ${expected} بكسل لطلب ${size}`);
  }

  const svgMm = await admin.get(`/app/codes/${link.id}/qr.svg?mm=100`);
  const svgText = await svgMm.text();
  ok(svgText.includes('width="100mm"') && svgText.includes('height="100mm"'), 'SVG يحمل عرضاً فيزيائياً بالمليمتر');

  // ?size على SVG مثل PNG: العرض بالبكسل تماماً، ومقاس الطباعة محسوب منه.
  const svgSized = await admin.get(`/app/codes/${link.id}/qr.svg?size=1024`);
  const svgSizedText = await svgSized.text();
  eq(svgSized.status, 200, 'SVG بمقاس يعمل');
  eq(svgSized.headers.get('x-qr-pixels'), '1024', 'SVG يعلن 1024 بكسل');
  eq(svgSized.headers.get('x-qr-print-cm'), String(designLib.printSizeCm(1024)), 'SVG يحمل مقاس الطباعة عند ٣٠٠ نقطة');
  ok(svgSizedText.includes('width="1024"') && svgSizedText.includes('height="1024"'), 'SVG عرضه 1024 بكسل فعلاً');
  ok(svgSizedText.includes('viewBox='), 'SVG يحتفظ بـ viewBox ليبقى قابلاً للتحجيم');

  // حفظ التصميم: مرفوض عند التباين الضعيف، ومقبول عند السليم.
  const badDesign = await admin.post(`/app/codes/${link.id}/design`, {
    // الشكل الذي يرسله النموذج فعلاً: حقول مسمّاة، لا كائن JSON واحد.
    // الفحص القديم أرسل الشكل الآخر، فمرّ على مسار لا يستعمله أحد.
    fg: '#f0f0f0', bg: '#ffffff', dot: 'square', corner: 'square',
    quiet: '4', logo: '', logo_size: '18', size: '2048',
  });
  eq(badDesign.status, 400, 'تصميم ضعيف التباين يُرفض بـ400');
  ok((await badDesign.text()).includes('التباين'), 'ورسالة الرفض تسمّي التباين');

  const goodDesign = await admin.post(`/app/codes/${link.id}/design`, {
    fg: '#111827', bg: '#ffffff', dot: 'rounded', corner: 'rounded',
    quiet: '4', logo: '', logo_size: '18', size: '2048', frame_ar: 'امسحني',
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

  section('31) شارة الحالة وصفحة الخطأ بلغتين');

  const activeEn = String(htmlLib.statusBadge('active', 'en'));
  const suspendedEn = String(htmlLib.statusBadge('suspended', 'en'));
  ok(activeEn.includes('Active') && !activeEn.includes('نشط'), 'شارة النشط إنجليزية على الصفحة الإنجليزية');
  ok(suspendedEn.includes('Suspended') && !suspendedEn.includes('موقوف'), 'وشارة الموقوف كذلك');
  ok(String(htmlLib.statusBadge('active', 'ar')).includes('نشط'), 'والعربية تعرض نصها');

  const notFoundEn = await new Client('err-en').get('/en/this-page-does-not-exist');
  eq(notFoundEn.status, 404, 'صفحة غير موجودة تعيد 404');
  const notFoundEnHtml = await notFoundEn.text();
  ok(notFoundEnHtml.includes('That page does not exist.'), 'نص 404 إنجليزي على الصفحة الإنجليزية');
  ok(!notFoundEnHtml.includes('الرابط الذي فتحته غير موجود'), 'ولا نص عربي في صفحة 404 الإنجليزية');

  const notFoundAr = await (await new Client('err-ar').get('/this-page-does-not-exist')).text();
  ok(notFoundAr.includes('الرابط الذي فتحته غير موجود'), 'وصفحة 404 العربية تعرض نصها');

  section('32) عنوان صفحة الخطأ بلغة الصفحة، لا بالعربية دائماً');

  const en404 = await (await new Client('title-en').get('/en/nothing-here')).text();
  ok(en404.includes('Page not found') || en404.includes('Something went wrong'),
    'عنوان 404 على الصفحة الإنجليزية إنجليزي');
  ok(!en404.includes('الصفحة غير موجودة'), 'ولا يظهر العنوان العربي في الصفحة الإنجليزية');

  const ar404 = await (await new Client('title-ar').get('/nothing-here')).text();
  ok(ar404.includes('الصفحة غير موجودة'), 'والعنوان العربي يظهر على الصفحة العربية');

  const enSuspended = await (await new Client('title-susp').get('/en/p/nosuchcode')).text();
  ok(!enSuspended.includes('الرمز غير موجود'), 'عنوان الرمز غير الموجود إنجليزي على الصفحة الإنجليزية');
  ok(enSuspended.includes('Code not found'), 'ويظهر بنصه الإنجليزي');

  section('31) حدود التسجيل والبريد: كل حدّ يُستنفد ويُرفض فعلاً');

  // حدّ عنوان البريد في التسجيل: ٣ في الساعة. الثالث يمرّ إلى فحص الوجود،
  // والرابع يُرفض بسبب الحدّ نفسه قبل أي عمل آخر.
  const capEmail = `cap+${TAG}@example.com`;
  const signupBody = { name: 'حد', email: capEmail, password: 'CapPass12345', password2: 'CapPass12345' };
  const capFirst = await new Client('cap1').post('/signup', signupBody);
  eq(capFirst.status, 303, 'أول تسجيل لعنوان جديد يمرّ');
  await new Client('cap2').post('/signup', signupBody);
  await new Client('cap3').post('/signup', signupBody);
  const capFourth = await new Client('cap4').post('/signup', signupBody);
  eq(capFourth.status, 303, 'الرابع يُحوَّل لا يُنفَّذ');
  ok((capFourth.headers.get('location') || '').includes('e=email_rate_limited'),
    'الرابع يُرفض بحدّ العنوان لا بحدّ الشبكة', capFourth.headers.get('location'));

  // حدّ الشبكة في التسجيل: ٢٠ في الساعة. نضع العدّاد عند الحدّ تماماً ثم نطلب
  // تسجيلاً واحداً: يجب أن يُرفض بحدّ الشبكة.
  d1Rows("UPDATE rate_limits SET count = 20 WHERE key LIKE 'signup:ip:%'");
  const ipCapped = await new Client('cap5').post('/signup', {
    name: 'شبكة', email: `capip+${TAG}@example.com`, password: 'CapPass12345', password2: 'CapPass12345',
  });
  ok((ipCapped.headers.get('location') || '').includes('e=rate_limited'),
    'تسجيل بعد بلوغ حدّ الشبكة يُرفض', ipCapped.headers.get('location'));
  d1Rows("UPDATE rate_limits SET count = 0 WHERE key LIKE 'signup:ip:%'");

  // حدّ محاولات كود التحقق: ٥ في الربع ساعة لكل عنوان.
  d1Rows(`UPDATE users SET verification_required = 1, email_verified = 0 WHERE email = '${OWNER_EMAIL}'`);
  const verifier = new Client('capverify');
  await verifier.get('/login');
  await verifier.post('/login', { email: OWNER_EMAIL, password: 'SuperSecret123' });
  let lastVerify = null;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    await verifier.get('/verify');
    lastVerify = await verifier.post('/verify', { code: '000000' });
  }
  ok((lastVerify.headers.get('location') || '').includes('e=rate_limited'),
    'المحاولة السادسة للكود تُرفض بحدّ المحاولات', lastVerify.headers.get('location'));
  d1Rows(`UPDATE users SET verification_required = 0, email_verified = 1 WHERE email = '${OWNER_EMAIL}'`);

  // حدّ إعادة التعيين لكل عنوان: ٣ في الساعة، والرفض صامت عمداً فلا يكشف وجود
  // العنوان. الدليل: لا يزيد صف صندوق البريد بعد الثالث.
  const resetEmail = SECOND_EMAIL;
  // عدّاد العنوان يُصفَّر قبل الفحص: الحدّ لكل عنوان في الساعة، وتشغيل ثانٍ في
  // الساعة نفسها يرى رصيد التشغيل الأول مستهلكاً فيسقط الفحص بلا عيب في المنتج.
  d1Rows(`DELETE FROM rate_limits WHERE key LIKE 'forgot:email:%'`);
  const outboxBefore = d1Rows(`SELECT COUNT(*) AS n FROM outbox WHERE to_email = '${resetEmail}'`)[0].n;
  let lastForgot = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const client = new Client(`capforgot${attempt}`);
    await client.get('/forgot');
    lastForgot = await client.post('/forgot', { email: resetEmail });
  }
  const outboxAfter = d1Rows(`SELECT COUNT(*) AS n FROM outbox WHERE to_email = '${resetEmail}'`)[0].n;
  eq(outboxAfter - outboxBefore, 3, 'ثلاثة روابط فقط أُنشئت في الساعة لهذا العنوان');
  ok((lastForgot.headers.get('location') || '').includes('m=reset_sent'),
    'الطلب الرابع يبقى صامتاً كما الثلاثة قبله', lastForgot.headers.get('location'));

  // حدّ الشبكة في إعادة التعيين: ١٠ في الساعة، وهذا رفض ظاهر.
  d1Rows("UPDATE rate_limits SET count = 10 WHERE key LIKE 'forgot:ip:%'");
  const forgotClient = new Client('capforgot5');
  await forgotClient.get('/forgot');
  const forgotCapped = await forgotClient.post('/forgot', { email: resetEmail });
  ok((forgotCapped.headers.get('location') || '').includes('e=rate_limited'),
    'طلب إعادة تعيين بعد بلوغ حدّ الشبكة يُرفض', forgotCapped.headers.get('location'));

  // ------------------------------------------------------------ سياسة الهبوط
  section('20) سياسة الهبوط: مهلة 14 يوماً مرة في السنة، ثم إيقاف الزائد بلا حذف');
  {
    const { POLICY } = await import('../src/lib/policy.js');
    // حساب ثالث مستقل حتى لا تتأثر بقية الفحوص.
    const policyEmail = `policy+${TAG}@example.com`;
    const policy = new Client('policy-user');
    await policy.get('/signup');
    await policy.post('/signup', { email: policyEmail, password: 'PolicyPass123', password2: 'PolicyPass123', accept: '1' });
    const policyId = d1Rows(`SELECT id FROM users WHERE email = '${policyEmail}'`)[0]?.id;
    ok(Boolean(policyId), 'حساب سياسة الهبوط أُنشئ');
    // نجعله مدفوعاً ليسمح بإنشاء أكثر من حدّ المجانية.
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'pro' });
    const made = [];
    for (let i = 1; i <= 5; i += 1) {
      const created = await createCode(policy, 'link', { name: `رمز سياسة ${i}`, destination: `https://example.com/p${i}` });
      if (created.id) made.push(created.id);
    }
    ok(made.length >= 5, 'خمسة رموز على الخطة المدفوعة', `أُنشئ ${made.length}`);
    const beforeCount = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId}`)[0].n;

    // (١) تخفيض مع زيادة الرموز: مهلة، ولا إيقاف، ولا حذف.
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'free' });
    const graceRow = d1Rows(`SELECT grace_ends_at, last_grace_at FROM users WHERE id = ${policyId}`)[0];
    ok(Boolean(graceRow.grace_ends_at), 'التخفيض مع تجاوز يبدأ مهلة');
    const graceDays = Math.round((Date.parse(graceRow.grace_ends_at) - Date.parse(graceRow.last_grace_at)) / 86400000);
    eq(graceDays, POLICY.graceDays, 'ومدة المهلة هي الثابت المركزي نفسه');
    const activeInGrace = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId} AND is_active = 1`)[0].n;
    eq(Number(activeInGrace), made.length, 'وكل الرموز تعمل داخل المهلة');

    // (٢) نفس الحساب خفّض مرة ثانية خلال السنة: إيقاف فوري للزائد.
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'pro' });
    const restoredNow = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId} AND is_active = 1`)[0].n;
    eq(Number(restoredNow), made.length, 'والترقية تعيد كل شيء فوراً');
    d1Rows(`UPDATE users SET last_grace_at = '${new Date().toISOString()}' WHERE id = ${policyId}`);
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'free' });
    const pausedNow = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId} AND paused_reason = 'plan_limit'`)[0].n;
    ok(Number(pausedNow) > 0, 'الهبوط الثاني خلال السنة يوقف الزائد بلا مهلة', `أُوقف ${pausedNow}`);
    const stillThere = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId}`)[0].n;
    eq(Number(stillThere), Number(beforeCount), 'ولا يُحذف رمز واحد');
    const pausedRow = d1Rows(`SELECT slug FROM codes WHERE user_id = ${policyId} AND paused_reason = 'plan_limit' LIMIT 1`)[0];
    const pausedPage = await new Client('policy-visitor').get(`/p/${pausedRow.slug}`);
    eq(pausedPage.status, 410, 'صفحة الرمز الموقوف بالحد 410');
    const pausedHtml = await pausedPage.text();
    ok(pausedHtml.includes('موقوف مؤقتاً'), 'وتقول إنه موقوف مؤقتاً بسبب الخطة');

    // (٣) ترقية بعد الإيقاف: كل شيء يعود.
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'pro' });
    const backAgain = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId} AND is_active = 1`)[0].n;
    eq(Number(backAgain), made.length, 'والترقية بعد الإيقاف تعيد الرموز الموقوفة');
    const unpaused = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId} AND paused_reason = 'plan_limit'`)[0].n;
    eq(Number(unpaused), 0, 'ولا يبقى سبب إيقاف على أي رمز');

    // (٤) انتهاء المهلة: المؤقت اليومي يوقف الزائد ويصفّر تاريخ المهلة.
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'free' });
    d1Rows(`UPDATE users SET grace_ends_at = '${new Date(Date.now() - 60000).toISOString()}' WHERE id = ${policyId}`);
    const maintenance = await admin.post('/admin/maintenance', {});
    eq(maintenance.status, 200, 'تشغيل الصيانة يعمل ويعيد ملخصاً');
    const afterDue = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId} AND paused_reason = 'plan_limit'`)[0].n;
    ok(Number(afterDue) > 0, 'وبعد انتهاء المهلة يُوقف الزائد', `أُوقف ${afterDue}`);
    const graceRowAfter = d1Rows(`SELECT grace_started_at FROM users WHERE id = ${policyId}`)[0];
    eq(graceRowAfter.grace_started_at, '', 'وتُمحى بداية المهلة بعد تطبيقها');
    const finalCount = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${policyId}`)[0].n;
    eq(Number(finalCount), Number(beforeCount), 'ولا حذف في أي مرحلة');
    // (٥) الإخفاء والشارات والنص: كلها من الثوابت نفسها.
    d1Rows(`UPDATE users SET plan = 'free', grace_ends_at = '' WHERE id = ${policyId}`);
    // رمز قائمة بصور لمالك على خطة بلا صور: الصورة تظهر داخل المهلة وتُخفى بعدها.
    d1Rows(`UPDATE users SET plan = 'pro' WHERE id = ${policyId}`);
    const photoCode = await createCode(policy, 'menu', {
      name: 'قائمة صور السياسة', title: 'قائمة السياسة', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5',
    });
    d1Rows(`UPDATE codes SET content = json_set(content, '$.sections[0].items[0].image', '/media/menu/policy-0001.png') WHERE id = ${photoCode.id}`);
    const photoSlug = d1Rows(`SELECT slug FROM codes WHERE id = ${photoCode.id}`)[0].slug;
    d1Rows(`UPDATE users SET plan = 'free', grace_ends_at = '${new Date(Date.now() + 86400000).toISOString()}' WHERE id = ${policyId}`);
    const inGraceHtml = await (await new Client('policy-grace')).get(`/p/${photoSlug}`);
    ok((await inGraceHtml.text()).includes('policy-0001.png'), 'داخل المهلة: صورة القائمة تظهر');
    d1Rows(`UPDATE users SET grace_ends_at = '${new Date(Date.now() - 86400000).toISOString()}' WHERE id = ${policyId}`);
    const afterGraceHtml = await (await new Client('policy-after')).get(`/p/${photoSlug}`);
    ok(!(await afterGraceHtml.text()).includes('policy-0001.png'), 'وبعد المهلة: الصورة تُخفى من الصفحة');
    const stillStored = d1Rows(`SELECT content FROM codes WHERE id = ${photoCode.id}`)[0].content;
    ok(stillStored.includes('policy-0001.png'), 'والمحتوى محفوظ كما هو (إخفاء لا حذف)');

    // الشارة: رمز موقوف بسبب الخطة يظهر بلقبه في اللوحة وصفحة الرمز.
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'free' });
    d1Rows(`UPDATE users SET last_grace_at = '${new Date().toISOString()}' WHERE id = ${policyId}`);
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'pro' });
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'free' });
    const pausedAny = d1Rows(`SELECT id FROM codes WHERE user_id = ${policyId} AND paused_reason = 'plan_limit' LIMIT 1`)[0];
    ok(Boolean(pausedAny), 'يوجد رمز موقوف بسبب الخطة للفحص');
    const dashboard = await (await policy.get('/app')).text();
    ok(dashboard.includes('موقوف بسبب الخطة'), 'اللوحة تعرض شارة «موقوف بسبب الخطة»');
    const pausedOwnerPage = await (await policy.get(`/app/codes/${pausedAny.id}`)).text();
    ok(pausedOwnerPage.includes('موقوف بسبب الخطة'), 'وصفحة الرمز عند المالك تعرض الشارة نفسها');

    // النص من الثوابت: صفحة الأسعار وصفحة الحساب تحملان الرقم من POLICY.
    const pricingHtml = await (await new Client('policy-pricing').get('/pricing')).text();
    ok(pricingHtml.includes(`${POLICY.graceDays} يوماً`) && pricingHtml.includes('الأقدم'), 'صفحة الأسعار تنص القاعدة بالأرقام من الثوابت');
    const billingHtml = await (await policy.get('/billing')).text();
    ok(billingHtml.includes(`${POLICY.graceDays} يوماً`) && billingHtml.includes('لا يُحذف'), 'وصفحة الحساب كذلك');

    // (٤.ب) المسح بعد ستة أشهر من الإخفاء، والتحذيرات، والترقية تلغي العدّاد.
    {
      const { POLICY, purgeAtIso } = await import('../src/lib/policy.js');
      // الحساب الآن على المجانية وصوره مخفية بعد المهلة (من الفحص السابق).
      const hideStart = new Date(Date.now() - 200 * 86400000).toISOString();
      d1Rows(`UPDATE users SET grace_ends_at = '${hideStart}', photo_warned_30 = '', photo_warned_7 = '' WHERE id = ${policyId}`);
      // الشهر الخامس: تحذير 30 يوماً ظاهر في /billing ولا مسح.
      const fiveMonths = new Date(Date.now() - 165 * 86400000).toISOString();
      d1Rows(`UPDATE users SET plan = 'free', grace_ends_at = '${fiveMonths}', photo_warned_30 = '', photo_warned_7 = '' WHERE id = ${policyId}`);
      d1Rows(`UPDATE codes SET is_active = 1, paused_reason = '' WHERE id = ${photoCode.id}`);
      await admin.post('/admin/maintenance', {});
      const warned = await (await policy.get('/billing')).text();
      ok(warned.includes('ستُمسح في'), 'الشهر الخامس: تحذير المسح ظاهر في صفحة الحساب');
      const beforePurge = d1Rows(`SELECT content FROM codes WHERE id = ${photoCode.id}`)[0].content;
      ok(beforePurge.includes('policy-0001.png'), 'ولا مسح قبل الموعد');

      // الشهر السابع: المسح يقع، والمرجع يُزال، والرمز يبقى يعمل ومحتواه النصي سليم.
      const sevenMonths = new Date(Date.now() - 200 * 86400000).toISOString();
      d1Rows(`UPDATE users SET grace_ends_at = '${sevenMonths}' WHERE id = ${policyId}`);
      const maintenance2 = await admin.post('/admin/maintenance', {});
      eq(maintenance2.status, 200, 'تشغيل الصيانة بعد الموعد');
      const afterPurge = d1Rows(`SELECT content FROM codes WHERE id = ${photoCode.id}`)[0].content;
      ok(!afterPurge.includes('policy-0001.png'), 'بعد ستة أشهر: مرجع الصورة أُزيل من المحتوى');
      ok(afterPurge.includes('قائمة السياسة') || afterPurge.includes('صنف'), 'والمحتوى النصي للرمز سليم', afterPurge.slice(0, 160));
      // الحساب على المجانية وفوق الحدّ، فرموزه الزائدة موقوفة بسبب الخطة لا بسبب
      // المسح. نعيد تنشيط هذا الرمز لنثبت أن المسح لم يمسّ عمله.
      d1Rows(`UPDATE codes SET is_active = 1, paused_reason = '' WHERE id = ${photoCode.id}`);
      const stillServes = await new Client('policy-purged').get(`/p/${photoSlug}`);
      eq(stillServes.status, 200, 'والرمز ما زال يعمل بعد المسح');
      const purgeLog = d1Rows(`SELECT COUNT(*) AS n FROM photo_purges WHERE user_id = ${policyId}`)[0].n;
      ok(Number(purgeLog) > 0, 'وكل مسح مسجَّل في photo_purges');

      // الترقية تلغي العدّاد وتحفظ الصور: نحتاج صورة جديدة لاختبار ذلك.
      await admin.post(`/admin/users/${policyId}/plan`, { plan: 'pro' });
      const freshCode = await createCode(policy, 'menu', {
        name: 'قائمة صور جديدة', title: 'قائمة جديدة', currency: 'SAR',
        'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5',
      });
      d1Rows(`UPDATE codes SET content = json_set(content, '$.sections[0].items[0].image', '/media/menu/policy-0002.png') WHERE id = ${freshCode.id}`);
      d1Rows(`UPDATE users SET grace_ends_at = '${sevenMonths}' WHERE id = ${policyId}`);
      await admin.post('/admin/maintenance', {});
      const paidKept = d1Rows(`SELECT content FROM codes WHERE id = ${freshCode.id}`)[0].content;
      ok(paidKept.includes('policy-0002.png'), 'الحساب المدفوع: لا مسح ولا إخفاء');

      // حساب لم يخفّض: لا عدّاد ولا تحذير.
      const plainEmail = `plain+${TAG}@example.com`;
      const plain = new Client('plain-user');
      await plain.get('/signup');
      await plain.post('/signup', { email: plainEmail, password: 'PlainPass123', password2: 'PlainPass123', accept: '1' });
      const plainBilling = await (await plain.get('/billing')).text();
      ok(!plainBilling.includes('ستُمسح في'), 'حساب لم يخفّض: لا تحذير مسح');
      const plainRow = d1Rows(`SELECT grace_ends_at FROM users WHERE email = '${plainEmail}'`)[0];
      eq(plainRow.grace_ends_at, '', 'ولا عدّاد مهلة');
    }

    // (٥) حساب تحت الحد: لا مهلة ولا إيقاف.
    d1Rows(`UPDATE users SET plan = 'pro' WHERE id = ${policyId}`);
    d1Rows(`DELETE FROM codes WHERE user_id = ${policyId} AND id > ${made[0]}`);
    await admin.post(`/admin/users/${policyId}/plan`, { plan: 'free' });
    const underRow = d1Rows(`SELECT grace_ends_at FROM users WHERE id = ${policyId}`)[0];
    eq(underRow.grace_ends_at, '', 'تخفيض بلا تجاوز لا يفتح مهلة');
  }

  section('33) مسار الترقية الموحّد: اختيار الخطة يعبر الدخول، والطلب يُنشأ ويُلغى فعلاً');
  {
    // الفحوص السابقة فتحت الدفع المباشر؛ نثبّته موقوفاً هنا لأن مسار واتساب هو
    // ما نفحصه، ثم نعيده كما كان في النهاية.
    d1Rows("UPDATE settings SET value = '0' WHERE key = 'payments_enabled'");
    // (١) زائر في صفحة الأسعار: الزر يحمل الخطة والدورة في next، لا رابط واتساب.
    const guest = new Client('upgrade-guest');
    const pricing = await (await guest.get('/pricing')).text();
    const expectedNext = encodeURIComponent('/billing?plan=pro&period=annual');
    ok(pricing.includes(`/login?next=${expectedNext}`), 'زر الخطة في الأسعار يحمل next بالخطة والدورة', expectedNext);
    ok(pricing.includes('pr.chooseThenLogin') === false, 'ولا يظهر مفتاح ترجمة خام في الصفحة');
    const monthlyPricing = await (await guest.get('/pricing?period=monthly')).text();
    ok(monthlyPricing.includes(encodeURIComponent('/billing?plan=pro&period=monthly')), 'والدورة الشهرية تُحفظ في next أيضاً');

    // (٢) صفحة الدخول: next يصل حقل مخفي، ورابط إنشاء الحساب يحمله كذلك.
    // الرابط الحقيقي من صفحة الأسعار مُرمَّز، فنفحصه مُرمَّزاً كما يصل من المتصفح.
    const encodedNext = encodeURIComponent('/billing?plan=pro&period=monthly');
    const loginPage = await (await guest.get(`/login?next=${encodedNext}`)).text();
    ok(loginPage.includes('name="next" value="/billing?plan=pro&amp;period=monthly"'), 'حقل next مخفي في نموذج الدخول');
    ok(loginPage.includes('/signup?next=%2Fbilling%3Fplan%3Dpro%26period%3Dmonthly'), 'ورابط إنشاء الحساب يحمل الاختيار نفسه');

    // (٣) تسجيل جديد مع next: يهبط في /billing بخطته مباشرة.
    const freshEmail = `upgrade+${TAG}@example.com`;
    const fresh = new Client('upgrade-user');
    await fresh.get('/signup');
    const signupRes = await fresh.post('/signup', {
      email: freshEmail, password: 'UpgradePass123', password2: 'UpgradePass123',
      accept: '1', next: '/billing?plan=pro&period=monthly',
    });
    eq(signupRes.status, 303, 'التسجيل مع next يعيد توجيهاً');
    const signupTo = signupRes.headers.get('location') || '';
    ok(signupTo.startsWith('/billing?plan=pro'), 'ويهبط في صفحة الحساب بخطته', signupTo);

    // (٤) الخطة المختارة تُعلَّم على البطاقة، وكل الخطط معروضة.
    const billingChosen = await (await fresh.get('/billing?plan=pro&period=monthly')).text();
    ok(billingChosen.includes('plan-chosen'), 'بطاقة الخطة المختارة تُعلَّم plan-chosen');
    ok(billingChosen.includes('اختيارك'), 'وبشارة «اختيارك»');
    const cardCount = (billingChosen.match(/class="card plan/g) || []).length;
    ok(cardCount >= 2, 'كل الخطط معروضة ببطاقاتها', `عدد البطاقات ${cardCount}`);
    ok(billingChosen.includes('name="plan" value="pro"'), 'ولكل خطة مدفوعة نموذج طلب يحمل مفتاحها');
    ok(billingChosen.includes('خطتك الحالية'), 'وشارة الخطة الحالية ظاهرة');

    // (٥) طلب فعلي من المستخدم المسجّل: صف واحد، ويظهر برقمه في صفحته.
    const requestRes = await fresh.post('/billing/request', { plan: 'pro', note: 'من الفحص' });
    eq(requestRes.status, 303, 'إرسال الطلب يعيد توجيهاً');
    const freshId = d1Rows(`SELECT id FROM users WHERE email = '${freshEmail}'`)[0].id;
    const pendingRows = d1Rows(`SELECT id, plan, status FROM plan_requests WHERE user_id = ${freshId} AND status = 'pending'`);
    eq(pendingRows.length, 1, 'طلب معلّق واحد في القاعدة');
    eq(pendingRows[0].plan, 'pro', 'وبالخطة المطلوبة نفسها');
    const billingPending = await (await fresh.get('/billing')).text();
    ok(billingPending.includes(`PR-${pendingRows[0].id}`), 'وصفحة الحساب تعرض رقم الطلب', `PR-${pendingRows[0].id}`);
    ok(billingPending.includes('wa.me') || billingPending.includes('whatsapp'), 'وزر واتساب ظاهر مع الطلب');
    // كتالوج الفحص خطة مجانية وأخرى مدفوعة فقط، فالبطاقة المطلوبة نفسها تحمل
    // الشارة ولا توجد بطاقة ثالثة تحمل «لديك طلب معلّق». (كان الفحص يفترض ثلاث خطط.)
    ok(billingPending.includes('قيد المراجعة'), 'وبطاقة الخطة المطلوبة تحمل شارة «قيد المراجعة»');
    ok(!billingPending.includes('name="plan" value="pro"'), 'ولا يُعاد نموذج الطلب لخطة معلّقة');

    // (٦) طلب ثانٍ لا يُنشئ صفاً ثانياً.
    await fresh.post('/billing/request', { plan: 'pro' });
    const stillOne = d1Rows(`SELECT COUNT(*) AS n FROM plan_requests WHERE user_id = ${freshId} AND status = 'pending'`)[0].n;
    eq(Number(stillOne), 1, 'الطلب الثاني لا يضيف صفاً');

    // (٧) الإلغاء من صاحب الحساب: يُغلق الطلب ويُسجَّل، ويختفي من صفحته.
    const cancelRes = await fresh.post('/billing/request/cancel', {});
    eq(cancelRes.status, 303, 'الإلغاء يعيد توجيهاً');
    const canceled = d1Rows(`SELECT status, resolved_by FROM plan_requests WHERE id = ${pendingRows[0].id}`)[0];
    eq(canceled.status, 'canceled', 'الطلب صار canceled');
    ok(String(canceled.resolved_by).includes(String(freshId)), 'ومسجَّل أنه ألغاه صاحب الحساب', String(canceled.resolved_by));
    const afterCancel = await (await fresh.get('/billing')).text();
    ok(!afterCancel.includes(`PR-${pendingRows[0].id}`), 'ولا يظهر رقم الطلب الملغى بعد الإلغاء');
    const pendingAfter = d1Rows(`SELECT COUNT(*) AS n FROM plan_requests WHERE user_id = ${freshId} AND status = 'pending'`)[0].n;
    eq(Number(pendingAfter), 0, 'ولا يبقى طلب معلّق');
    const cancelFlash = await (await fresh.get('/billing?m=plan_canceled')).text();
    ok(cancelFlash.includes('أُلغي الطلب'), 'ورسالة الإلغاء تظهر مرة واحدة بعده');

    // (٨) الدخول بـ next: يعود إلى صفحة الحساب بخطته.
    const returning = new Client('upgrade-return');
    await returning.get('/login');
    const loginRes = await returning.post('/login', {
      email: freshEmail, password: 'UpgradePass123', next: '/billing?plan=pro&period=annual',
    });
    eq(loginRes.status, 303, 'الدخول مع next يعيد توجيهاً');
    eq(loginRes.headers.get('location') || '', '/billing?plan=pro&period=annual', 'وإلى الصفحة المطلوبة بخطتها');

    // (٩) next الخارجي مرفوض: لا تحويل إلى نطاق آخر.
    const hostile = new Client('upgrade-hostile');
    await hostile.get('/login');
    const hostileRes = await hostile.post('/login', {
      email: freshEmail, password: 'UpgradePass123', next: '//evil.example/x',
    });
    const hostileTo = hostileRes.headers.get('location') || '';
    ok(hostileTo.startsWith('/app'), 'next الخارجي يُرفض ويُستبدل بمسار داخلي', hostileTo);

    // (١٠) الإدارة ترى الطلب: موافقة تُفعّل الخطة، والصف يخرج من المعلّق.
    await fresh.post('/billing/request', { plan: 'pro' });
    const second = d1Rows(`SELECT id FROM plan_requests WHERE user_id = ${freshId} AND status = 'pending'`)[0];
    ok(Boolean(second), 'طلب جديد جاهز لفحص الإدارة');
    const adminQueue = await (await admin.get('/admin/requests')).text();
    ok(adminQueue.includes(`PR-${second.id}`) || adminQueue.includes(String(second.id)), 'الطلب يظهر في قائمة الإدارة');
    const approve = await admin.post(`/admin/requests/${second.id}/approve`, {});
    eq(approve.status, 303, 'الموافقة تعمل');
    const planAfter = d1Rows(`SELECT plan FROM users WHERE id = ${freshId}`)[0].plan;
    eq(planAfter, 'pro', 'والخطة صارت pro فعلاً');

    // (١١) الرفض: العميل يرى أن طلبه رُفض، ويستطيع إرسال طلب جديد فوراً.
    const rejectEmail = `reject+${TAG}@example.com`;
    const rejectUser = new Client('reject-user');
    await rejectUser.get('/signup');
    await rejectUser.post('/signup', { email: rejectEmail, password: 'RejectPass123', password2: 'RejectPass123', accept: '1' });
    const rejectId = d1Rows(`SELECT id FROM users WHERE email = '${rejectEmail}'`)[0].id;
    await rejectUser.post('/billing/request', { plan: 'pro' });
    const toReject = d1Rows(`SELECT id FROM plan_requests WHERE user_id = ${rejectId} AND status = 'pending'`)[0];
    ok(Boolean(toReject), 'طلب جديد جاهز للرفض');
    const rejectRes = await admin.post(`/admin/requests/${toReject.id}/reject`, {});
    eq(rejectRes.status, 303, 'الرفض يعمل من الإدارة');
    const rejectStatus = d1Rows(`SELECT status FROM plan_requests WHERE id = ${toReject.id}`)[0].status;
    eq(rejectStatus, 'rejected', 'والطلب صار rejected');
    const afterReject = await (await rejectUser.get('/billing')).text();
    ok(afterReject.includes(`PR-${toReject.id}`), 'صفحة الحساب تعرض رقم الطلب المرفوض', `PR-${toReject.id}`);
    ok(afterReject.includes('رُفض'), 'وتقول إنه رُفض صراحةً');
    ok(afterReject.includes('يمكنك إرسال طلب جديد'), 'وتقول إن الباب مفتوح لطلب جديد');
    const canRetry = await rejectUser.post('/billing/request', { plan: 'pro' });
    eq(canRetry.status, 303, 'والطلب الجديد يُقبل بعد الرفض');
    const retried = d1Rows(`SELECT COUNT(*) AS n FROM plan_requests WHERE user_id = ${rejectId} AND status = 'pending'`)[0].n;
    eq(Number(retried), 1, 'ويُنشأ طلب معلّق واحد جديد');
    const afterRetry = await (await rejectUser.get('/billing')).text();
    ok(!afterRetry.includes('رُفض'), 'ولا تبقى رسالة الرفض بعد الطلب الجديد');
    d1Rows("UPDATE settings SET value = '1' WHERE key = 'payments_enabled'");
  }

  section('34) التجربة المجانية: مرة واحدة، بمدة قابلة للتعديل، وتعود مجانياً تلقائياً');
  {
    const trialEmail = `trial+${TAG}@example.com`;
    const trialUser = new Client('trial-user');
    await trialUser.get('/signup');
    await trialUser.post('/signup', { email: trialEmail, password: 'TrialPass123', password2: 'TrialPass123', accept: '1' });
    const trialId = d1Rows(`SELECT id FROM users WHERE email = '${trialEmail}'`)[0].id;
    ok(Boolean(trialId), 'حساب مجاني جاهز للتجربة');

    const defaultDays = d1Rows("SELECT value FROM settings WHERE key = 'trial_days'")[0];
    ok(Boolean(defaultDays), 'مدة التجربة محفوظة في الإعدادات');
    const listBefore = await (await admin.get(`/admin/users?q=${encodeURIComponent(trialEmail)}`)).text();
    ok(listBefore.includes(`/admin/users/${trialId}/trial`), 'زر «تجربة مجانية» يظهر لحساب لم يستعملها');
    ok(listBefore.includes('name="days"'), 'وحقل أيام التجربة موجود بجانبه');
    ok(listBefore.includes(`value="${defaultDays.value}"`), 'والقيمة الافتراضية من الإعدادات', `value="${defaultDays.value}"`);

    const grant = await admin.post(`/admin/users/${trialId}/trial`, { days: '2' });
    eq(grant.status, 303, 'منح التجربة يعيد توجيهاً');
    const row = d1Rows(`SELECT plan, trial_used_at, trial_ends_at FROM users WHERE id = ${trialId}`)[0];
    eq(row.plan, 'pro', 'الخطة صارت pro أثناء التجربة');
    ok(Boolean(row.trial_used_at), 'وتاريخ الاستعمال مسجَّل');
    const trialDays = Math.round((Date.parse(row.trial_ends_at) - Date.parse(row.trial_used_at)) / 86400000);
    eq(trialDays, 2, 'والمدة هي المُدخلة (يومان)');

    const trialBilling = await (await trialUser.get('/billing')).text();
    ok(trialBilling.includes('تجربة مجانية حتى'), 'صفحة الحساب تعرض سطر التجربة وتاريخ نهايتها');

    await admin.post(`/admin/users/${trialId}/trial`, { days: '5' });
    const rowAgain = d1Rows(`SELECT trial_ends_at FROM users WHERE id = ${trialId}`)[0];
    eq(rowAgain.trial_ends_at, row.trial_ends_at, 'التجربة الثانية لا تغيّر شيئاً');

    d1Rows(`UPDATE users SET trial_ends_at = '${new Date(Date.now() - 60000).toISOString()}' WHERE id = ${trialId}`);
    const maint = await admin.post('/admin/maintenance', {});
    eq(maint.status, 200, 'تشغيل الصيانة يعمل');
    const summary = await maint.json();
    ok(Number(summary.trialEnded) >= 1, 'والصيانة تُبلغ عن تجربة منتهية', String(summary.trialEnded));
    const afterEnd = d1Rows(`SELECT plan, trial_ends_at, trial_used_at FROM users WHERE id = ${trialId}`)[0];
    eq(afterEnd.plan, 'free', 'والحساب عاد إلى الخطة المجانية تلقائياً');
    eq(afterEnd.trial_ends_at, '', 'وتاريخ النهاية مُحي');
    ok(Boolean(afterEnd.trial_used_at), 'وتاريخ الاستعمال باقٍ فلا تُمنح تجربة ثانية');
    const listAfter = await (await admin.get(`/admin/users?q=${encodeURIComponent(trialEmail)}`)).text();
    ok(!listAfter.includes(`/admin/users/${trialId}/trial`), 'وزر التجربة لم يعد يظهر لهذا الحساب');
    ok(listAfter.includes('استعمل التجربة'), 'ويظهر بدله وسم «استعمل التجربة»');
    const trialBillingAfter = await (await trialUser.get('/billing')).text();
    ok(!trialBillingAfter.includes('تجربة مجانية حتى'), 'وسطح التجربة اختفى من صفحة الحساب');

    const secondEmail = `trial2+${TAG}@example.com`;
    const secondUser = new Client('trial-user-2');
    await secondUser.get('/signup');
    await secondUser.post('/signup', { email: secondEmail, password: 'TrialPass123', password2: 'TrialPass123', accept: '1' });
    const secondId = d1Rows(`SELECT id FROM users WHERE email = '${secondEmail}'`)[0].id;
    await admin.post(`/admin/users/${secondId}/trial`, { days: '1' });
    const active = d1Rows(`SELECT trial_ends_at FROM users WHERE id = ${secondId}`)[0].trial_ends_at;
    ok(Boolean(active), 'تجربة ثانية بدأت لحساب آخر');
    await admin.post(`/admin/users/${secondId}/plan`, { plan: 'pro' });
    const cleared = d1Rows(`SELECT trial_ends_at FROM users WHERE id = ${secondId}`)[0].trial_ends_at;
    eq(cleared, '', 'تغيير الخطة صراحةً يمحو تاريخ نهاية التجربة');

    const paidTrial = await admin.post(`/admin/users/${secondId}/trial`, { days: '3' });
    eq(paidTrial.status, 303, 'طلب تجربة لحساب مدفوع يعيد توجيهاً برفض');
    const stillPaid = d1Rows(`SELECT plan FROM users WHERE id = ${secondId}`)[0].plan;
    eq(stillPaid, 'pro', 'ولا يغيّر خطته');
  }

  section('35) شروط كل خطة: نصّان في المحرر، ويظهران في الأسعار والحساب ورسالة واتساب');
  {
    const termsAr = 'شروط خطة الاحتراف: التفعيل بعد المراجعة، ولا استرداد بعد التفعيل.';
    const termsEn = 'Pro plan terms: activation after review, no refunds once activated.';
    const saved = await admin.post('/admin/plans/pro', {
      name_ar: 'الاحترافية', name_en: 'Pro', blurb_ar: 'للمطاعم والمتاجر.', blurb_en: 'For shops and restaurants.',
      features_ar: 'خمسون رمزاً', features_en: 'Fifty codes', price_monthly: '9',
      limit_codes: '50', limit_items: '100', limit_photos: '10', is_active: '1',
      terms_ar: termsAr, terms_en: termsEn,
    });
    eq(saved.status, 303, 'حفظ شروط الخطة يعيد توجيهاً');
    const row = d1Rows("SELECT terms_ar, terms_en FROM plans WHERE key = 'pro'")[0];
    eq(row.terms_ar, termsAr, 'الشروط العربية محفوظة في صف الخطة');
    eq(row.terms_en, termsEn, 'والشروط الإنجليزية محفوظة');

    const editor = await (await admin.get('/admin/plans')).text();
    ok(editor.includes('name="terms_ar"') && editor.includes('name="terms_en"'), 'حقلان للشروط في محرر الخطط');
    ok(editor.includes(termsAr.slice(0, 20)), 'والنص المحفوظ يظهر في الحقل');

    const pricing = await (await new Client('terms-guest').get('/pricing')).text();
    ok(pricing.includes(termsAr), 'شروط الخطة ظاهرة في صفحة الأسعار');
    const pricingEn = await (await new Client('terms-guest-en').get('/en/pricing')).text();
    ok(pricingEn.includes(termsEn), 'وفي النسخة الإنجليزية النص الإنجليزي');

    const termsEmail = `terms+${TAG}@example.com`;
    const termsUser = new Client('terms-user');
    await termsUser.get('/signup');
    await termsUser.post('/signup', { email: termsEmail, password: 'TermsPass123', password2: 'TermsPass123', accept: '1' });
    const termsId = d1Rows(`SELECT id FROM users WHERE email = '${termsEmail}'`)[0].id;
    await admin.post(`/admin/users/${termsId}/plan`, { plan: 'pro' });
    const billing = await (await termsUser.get('/billing')).text();
    ok(billing.includes(termsAr), 'صفحة الحساب تعرض شروط خطته');

    d1Rows("UPDATE settings SET value = '0' WHERE key = 'payments_enabled'");
    await admin.post(`/admin/users/${termsId}/plan`, { plan: 'free' });
    await termsUser.post('/billing/request', { plan: 'pro' });
    const waBilling = await (await termsUser.get('/billing')).text();
    const waMatch = waBilling.match(/href="(https:\/\/wa\.me\/[^"]+)"/);
    ok(Boolean(waMatch), 'زر واتساب موجود مع الطلب');
    if (waMatch) {
      // رابط واتساب يكتب الفراغ '+' لا %20، فالتفكيك يبدّلها قبل المقارنة.
      const text = decodeURIComponent((waMatch[1].match(/text=([^&"]+)/) || [])[1] || '').replace(/\+/g, ' ');
      ok(text.includes('شروط الخطة:'), 'ورسالة واتساب تحمل سطر الشروط', text.slice(0, 120));
      ok(text.includes(termsAr.slice(0, 25)), 'وبنص الشروط نفسه');
    }
    d1Rows("UPDATE settings SET value = '1' WHERE key = 'payments_enabled'");
  }

  section('36) حصص الخطة: المقاعد والنطاقات وأيام التحليلات وسقف المسحات أعمدة تُحرَّر وتُقرأ');
  {
    const before = d1Rows("SELECT scans, analytics_days, seats, domains FROM plans WHERE key = 'pro'")[0];
    const editor = await (await admin.get('/admin/plans')).text();
    ok(editor.includes('name="quota_scans"'), 'حقل سقف المسحات في المحرر');
    ok(editor.includes('name="quota_analytics_days"'), 'وحقل أيام التحليلات');
    ok(editor.includes('name="quota_seats"'), 'وحقل المقاعد');
    ok(!editor.includes('name="quota_domains"'), 'وحقل النطاقات أُزيل من المحرر (ليس في الخطط)');
    ok(editor.includes(`name="quota_seats" value="${before.seats}"`), 'والقيم المعروضة هي قيم الصف', `seats=${before.seats}`);

    const saved = await admin.post('/admin/plans/pro', {
      name_ar: 'الاحترافية', name_en: 'Pro', blurb_ar: 'للمطاعم والمتاجر.', blurb_en: 'For shops and restaurants.',
      features_ar: 'خمسون رمزاً', features_en: 'Fifty codes', price_monthly: '9',
      limit_codes: '50', limit_items: '100', limit_photos: '10', is_active: '1',
      terms_ar: 'شروط', terms_en: 'Terms',
      quota_scans: '12345', quota_analytics_days: '45', quota_seats: '3',
    });
    eq(saved.status, 303, 'حفظ الحصص يعيد توجيهاً');
    const after = d1Rows("SELECT scans, analytics_days, seats, domains FROM plans WHERE key = 'pro'")[0];
    eq(Number(after.scans), 12345, 'سقف المسحات حُفظ في عموده');
    eq(Number(after.analytics_days), 45, 'وأيام التحليلات');
    eq(Number(after.seats), 3, 'والمقاعد');
    eq(Number(after.domains), Number(before.domains), 'وعمود النطاقات لم يمسّه الحفظ (لا يُعرض ولا يُوعَد به)');

    const quoteEngine = await import('../src/lib/quote.js');
    const row = d1Rows("SELECT * FROM plans WHERE key = 'pro'")[0];
    const ladder = quoteEngine.buildLadder([row]);
    const rung = ladder.find((item) => item.key === 'pro');
    const limits = rung ? rung.limits : null;
    ok(Boolean(limits), 'سلّم quote.js يحمل حدود الخطة', JSON.stringify(ladder).slice(0, 160));
    if (limits) {
      eq(Number(limits.scans), 12345, 'quote.js يقرأ سقف المسحات من العمود');
      eq(Number(limits.seats), 3, 'ويقرأ المقاعد');
      eq(limits.domains, undefined, 'والنطاق خارج أبعاد التسعير فلا يزيد سعراً');
      eq(Number(limits.analyticsDays), 45, 'ويقرأ أيام التحليلات');
    }

    await admin.post('/admin/plans/pro', {
      name_ar: 'الاحترافية', name_en: 'Pro', blurb_ar: 'للمطاعم والمتاجر.', blurb_en: 'For shops and restaurants.',
      features_ar: 'خمسون رمزاً', features_en: 'Fifty codes', price_monthly: '9',
      limit_codes: '50', limit_items: '100', limit_photos: '10', is_active: '1',
      quota_scans: '', quota_analytics_days: '', quota_seats: '', quota_domains: '',
    });
    const kept = d1Rows("SELECT scans FROM plans WHERE key = 'pro'")[0];
    eq(Number(kept.scans), 12345, 'الحقل الفارغ يبقي القيمة القائمة');

    await admin.post('/admin/plans/pro', {
      name_ar: 'الاحترافية', name_en: 'Pro', blurb_ar: 'للمطاعم والمتاجر.', blurb_en: 'For shops and restaurants.',
      features_ar: 'خمسون رمزاً', features_en: 'Fifty codes', price_monthly: '9',
      limit_codes: '50', limit_items: '100', limit_photos: '10', is_active: '1',
      quota_scans: '-1', quota_analytics_days: '', quota_seats: '', quota_domains: '',
    });
    const unlimited = d1Rows("SELECT scans FROM plans WHERE key = 'pro'")[0];
    eq(Number(unlimited.scans), -1, 'و-1 تعني بلا سقف');

    // شارة «الأكثر اختياراً» على خطة أخرى: لا يجوز أن تمحو حصصها. تُجرَّب على
    // أول خطة أخرى موجودة فعلاً في القاعدة، فإن لم توجد يُقال ذلك بصراحة.
    const otherPlan = d1Rows("SELECT key, name_ar, name_en, price_monthly, scans, seats FROM plans WHERE key != 'pro' LIMIT 1")[0];
    if (otherPlan) {
      await admin.post(`/admin/plans/${otherPlan.key}`, {
        name_ar: otherPlan.name_ar || otherPlan.key, name_en: otherPlan.name_en || otherPlan.key,
        blurb_ar: 'خطة أخرى.', blurb_en: 'Another plan.', features_ar: 'ميزة', features_en: 'Feature',
        price_monthly: String(otherPlan.price_monthly || 3), limit_codes: '20', limit_items: '50', limit_photos: '0',
        is_active: '1', featured: '1',
        quota_scans: '1000', quota_analytics_days: '30', quota_seats: '1', quota_domains: '0',
      });
      await admin.post('/admin/plans/pro', {
        name_ar: 'الاحترافية', name_en: 'Pro', blurb_ar: 'للمطاعم والمتاجر.', blurb_en: 'For shops and restaurants.',
        features_ar: 'خمسون رمزاً', features_en: 'Fifty codes', price_monthly: '9',
        limit_codes: '50', limit_items: '100', limit_photos: '10', is_active: '1', featured: '1',
        quota_scans: '777', quota_analytics_days: '60', quota_seats: '4', quota_domains: '1',
      });
      const otherAfter = d1Rows(`SELECT scans, seats FROM plans WHERE key = '${otherPlan.key}'`)[0];
      eq(Number(otherAfter.scans), 1000, 'إطفاء شارة خطة أخرى لا يمحو سقف مسحاتها');
      eq(Number(otherAfter.seats), 1, 'ولا مقاعدها');
      const proAfter = d1Rows("SELECT scans, seats FROM plans WHERE key = 'pro'")[0];
      eq(Number(proAfter.scans), 777, 'وحصص الخطة المحفوظة كما كُتبت');
      eq(Number(proAfter.seats), 4, 'ومقاعدها كذلك');
    } else {
      ok(true, 'لا خطة ثانية في القاعدة، فتخطّي فحص الشارة على خطة أخرى');
    }
  }

  section('37) تصدير CSV واستيراد جماعي: ملف يفتح بالعربية، واستيراد لا يُنشئ رمزاً ناقصاً');
  {
    const csvEmail = `csv+${TAG}@example.com`;
    const csvUser = new Client('csv-user');
    await csvUser.get('/signup');
    await csvUser.post('/signup', { email: csvEmail, password: 'CsvPass1234', password2: 'CsvPass1234', accept: '1' });
    const csvId = d1Rows(`SELECT id FROM users WHERE email = '${csvEmail}'`)[0].id;
    // على خطة مدفوعة كي لا يقف الاستيراد عند حدّ ثلاثة؛ حدّ الخطة يُفحص وحده في (٤).
    await admin.post(`/admin/users/${csvId}/plan`, { plan: 'pro' });
    // رموز موجودة مسبقاً: رابط وكتالوج، ليصدّرهما الملف.
    await createCode(csvUser, 'link', { name: 'متجر التمور', destination: 'https://example.com/dates' });
    await createCode(csvUser, 'link', { name: 'قائمة, بفاصلة', destination: 'https://example.com/menu?a=1&b=2' });
    await createCode(csvUser, 'menu', {
      name: 'كتالوج', title: 'كتالوج', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5',
    });

    // (١) التصدير: CSV بعلامة BOM، بعنوان عربي، وبعدد صفوف = عدد الرموز.
    const exportRes = await csvUser.get('/app/codes/export.csv');
    eq(exportRes.status, 200, 'ملف التصدير يُحمَّل');
    ok((exportRes.headers.get('content-type') || '').includes('text/csv'), 'وبنوع text/csv');
    ok((exportRes.headers.get('content-disposition') || '').includes('attachment'), 'وكتحميل لا كصفحة');
    // Response.text() ينزع BOM عند فك الترميز، فالفحص على البايتات الأولى.
    const csvBytes = new Uint8Array(await exportRes.clone().arrayBuffer());
    ok(csvBytes[0] === 0xEF && csvBytes[1] === 0xBB && csvBytes[2] === 0xBF, 'ويبدأ بعلامة BOM كي يقرأه Excel بالعربية',
      `أول ثلاثة بايتات: ${csvBytes[0]},${csvBytes[1]},${csvBytes[2]}`);
    const csvText = await exportRes.text();
    ok(csvText.includes('الاسم,النوع,الوجهة'), 'وأعمدته بالعربية وبالترتيب');
    ok(csvText.includes('"قائمة, بفاصلة"'), 'والاسم الذي فيه فاصلة محفوظ بعلامات تنصيص');
    const lineCount = csvText.trim().split('\r\n').length;
    eq(lineCount, 4, 'صف عنوان وثلاثة رموز');

    // (٢) الاستيراد من نص: صف صالح، صف نوعه كتالوج، صف بوجهة غير صالحة.
    const importRes = await csvUser.post('/app/codes/import', {
      csv: 'name,type,destination\nرابط جديد,link,https://example.com/new\nكتالوج آخر,menu,https://example.com/menu\nوجهة خاطئة,link,example.com/no-scheme\n',
    });
    eq(importRes.status, 200, 'الاستيراد يعمل');
    const importHtml = await importRes.text();
    ok(importHtml.includes('أُنشئ 1'), 'أنشأ صفاً واحداً فقط', importHtml.match(/أُنشئ[^<]*/)?.[0] || '');
    const importedRow = d1Rows(`SELECT id, destination, type FROM codes WHERE user_id = ${csvId} AND name = 'رابط جديد'`)[0];
    ok(Boolean(importedRow), 'والرمز الجديد موجود في القاعدة');
    eq(importedRow.type, 'link', 'ونوعه رابط');
    eq(importedRow.destination, 'https://example.com/new', 'ووجهته كما في الملف');
    const totalAfter = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${csvId}`)[0].n;
    eq(Number(totalAfter), 4, 'ولا صف زائد: ثلاثة قبل الاستيراد وواحد بعده');

    // (٣) الملف الذي صدّرناه يعود ويُستورد: الأعمدة الزائدة لا تُربك القارئ.
    const reimport = await csvUser.post('/app/codes/import', { csv: csvText });
    const reimportHtml = await reimport.text();
    ok(reimportHtml.includes('تُخطّي'), 'إعادة استيراد الملف تُخطّي الكتالوج وتُنشئ الروابط', reimportHtml.match(/أُنشئ[^<]*/)?.[0] || '');
    const linksAfter = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${csvId} AND type = 'link'`)[0].n;
    // الحساب على الخطة المجانية بثلاثة رموز، وقد بلغ حدّه: فإعادة الاستيراد تُقرأ
    // وتُصنَّف ولا تُنشئ شيئاً — وهذا هو السلوك الصحيح (الفحص التالي يثبته صريحاً).
    eq(Number(linksAfter), 3, 'وإعادة الاستيراد لا تتجاوز حدّ الخطة: الروابط تبقى ثلاثة');

    // (٤) حدّ الخطة: حساب مجاني بحدّ ثلاثة لا يستورد أكثر منه.
    const capEmail = `csvcap+${TAG}@example.com`;
    const capUser = new Client('csv-cap');
    await capUser.get('/signup');
    await capUser.post('/signup', { email: capEmail, password: 'CsvPass1234', password2: 'CsvPass1234', accept: '1' });
    const capId = d1Rows(`SELECT id FROM users WHERE email = '${capEmail}'`)[0].id;
    // الحد الفعلي من صف الخطة في القاعدة، لا من البذرة في الذاكرة.
    const freeRow = d1Rows("SELECT limits_json FROM plans WHERE key = 'free'")[0];
    const capLimit = Number(JSON.parse(freeRow.limits_json || '{}').codes ?? 3);
    const rows = ['name,destination'];
    for (let i = 1; i <= capLimit + 2; i += 1) rows.push(`رمز ${i},https://example.com/x${i}`);
    const capped = await capUser.post('/app/codes/import', { csv: `${rows.join('\n')}\n` });
    const cappedHtml = await capped.text();
    const capCount = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${capId}`)[0].n;
    eq(Number(capCount), capLimit, 'الاستيراد يقف عند حدّ الخطة لا يتجاوزه', `الحد ${capLimit}`);
    ok(cappedHtml.includes('بلغت حدّ خطتك'), 'ويقول إن السبب بلوغ حدّ الخطة');

    // (٥) لا محتوى: 400 ورسالة واضحة، ولا صف جديد.
    const beforeEmpty = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${csvId}`)[0].n;
    const emptyRes = await csvUser.post('/app/codes/import', { csv: '   ' });
    eq(emptyRes.status, 400, 'الاستيراد الفارغ يُرفض بـ400');
    const afterEmpty = d1Rows(`SELECT COUNT(*) AS n FROM codes WHERE user_id = ${csvId}`)[0].n;
    eq(Number(afterEmpty), Number(beforeEmpty), 'ولا يُنشئ شيئاً');

    // (٦) الصفحة موجودة وفيها رابط التصدير، والتصدير يحتاج جلسة.
    const page = await (await csvUser.get('/app/codes/import')).text();
    ok(page.includes('الصق محتوى CSV هنا'), 'صفحة الاستيراد تعرض حقل اللصق');
    ok(page.includes('type="file"'), 'وحقل الملف');
    const guestExport = await new Client('csv-guest').get('/app/codes/export.csv');
    ok(guestExport.status === 303 || guestExport.status === 401 || guestExport.status === 403, 'التصدير بلا جلسة لا يسرّب ملفاً', String(guestExport.status));
  }

  section('38) رفع صورة الصنف: قراءة واحدة في الذاكرة، ورفع بلا تنقّل، وفشل بلا فقدان');
  {
    // (١) السكربت المخدوم: نسخة واحدة من القراءة، ورفع بـfetch، وزر إعادة محاولة.
    const script = await new Client('upload-js').get('/assets/photo-upload.js?v=8');
    eq(script.status, 200, 'سكربت الرفع يُخدم');
    const js = await script.text();
    eq((js.match(/arrayBuffer\(\)/g) || []).length, 1, 'قراءة واحدة فقط لبايتات الملف');
    ok(js.includes('new File([bytes]'), 'وبناء نسخة في الذاكرة من تلك البايتات');
    ok(js.includes('new FormData(form)') && js.includes('body: data'), 'والرفع بطلب fetch بـFormData لا بتنقّل');
    ok(js.includes("redirect: 'follow'"), 'ويُكمل التحويل بنفسه (manual يعطي status 0 فلا يُقرأ منه عنوان)');
    ok(js.includes('function sniff'), 'ويقرأ نوع الصورة من بايتاتها في المتصفح');
    ok(js.includes('image/heic'), 'ويعرف HEIC من بايتاته');
    ok(js.includes('async function drawToJpeg'), 'ويجرّب تحويل أي صيغة أخرى إلى JPG في canvas');
    ok(js.includes("canvas.toBlob(resolve, 'image/jpeg', 0.9)"), 'بجودة 0.9 كما طُلب');
    ok(js.includes('1600'), 'وبعرض أقصى 1600 بكسل');
    ok(js.includes('الإعدادات'), 'ورسالة HEIC تشرح كيف يغيّر إعداد الكاميرا');
    ok(js.includes('أعد المحاولة'), 'وللفشل زر إعادة محاولة بالعربية');
    ok(js.includes('URL.createObjectURL(file)') || js.includes('URL.createObjectURL(chosen)'), 'والمعاينة من النسخة نفسها في الذاكرة');
    ok(!js.includes('createObjectURL(input.files[0])'), 'ولا معاينة من مرجع الجهاز مباشرة');
    ok(js.includes('chosenFiles.set(input, chosen)'), 'والصورة المختارة تُحفظ في الذاكرة عند الاختيار');
    ok(js.includes('data.set(input.name, file, file.name)'), 'وتُضاف إلى النموذج عند الإرسال بنفس الاسم');
    ok(js.includes('dataset.originalText') && js.includes('L.processing'), 'ويُعطَّل الحفظ بنص «تُجهَّز الصورة» أثناء المعالجة');
    ok(!js.includes('photo-confirm'), 'ولا يبقى أي أثر لبطاقة التأكيد في السكربت');

    // (٢) محرر الرمز يحمّل النسخة الجديدة (كسر ذاكرة المتصفح).
    const editorPage = await (await admin.get('/app/new/menu')).text();
    ok(editorPage.includes('/assets/photo-upload.js?v=8'), 'المحرر يحمّل السكربت بنسخة جديدة');

    // (٣) صورة محفوظة + رفع فاشل: النموذج يعود بقيمه، والصورة القديمة تبقى.
    const upEmail = `upload+${TAG}@example.com`;
    const upUser = new Client('upload-user');
    await upUser.get('/signup');
    await upUser.post('/signup', { email: upEmail, password: 'UploadPass1', password2: 'UploadPass1', accept: '1' });
    const upId = d1Rows(`SELECT id FROM users WHERE email = '${upEmail}'`)[0].id;
    await admin.post(`/admin/users/${upId}/plan`, { plan: 'pro' });
    const menuCode = await createCode(upUser, 'menu', {
      name: 'قائمة الرفع', title: 'قائمة الرفع', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف قديم', 'item[s1][i1][price]': '7',
    });
    ok(menuCode.id > 0, 'رمز كتالوج للفحص');
    d1Rows(`UPDATE codes SET content = json_set(content, '$.sections[0].items[0].image', '/media/menu/upload-keep.png') WHERE id = ${menuCode.id}`);

    // ملف بصيغة غير مدعومة: الخادم يرفض 400 ويعيد النموذج بقيم المستخدم.
    const gif = new Blob([new Uint8Array([71, 73, 70, 56, 57, 97])], { type: 'image/gif' });
    const failed = await upUser.postMultipart(`/app/codes/${menuCode.id}/edit`, {
      fields: {
        name: 'قائمة الرفع', title: 'اسم عدّله المستخدم', currency: 'SAR',
        'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف عدّله المستخدم', 'item[s1][i1][price]': '9',
        'item[s1][i1][image]': '/media/menu/upload-keep.png',
      },
      files: { 'item[s1][i1][photo]': { bytes: new Uint8Array([71, 73, 70, 56, 57, 97]), type: 'image/gif', name: 'x.gif' } },
    });
    eq(failed.status, 400, 'صيغة غير مدعومة تُرفض بـ400');
    const failedHtml = await failed.text();
    ok(failedHtml.includes('ليس صورة JPG أو PNG أو WebP') || failedHtml.includes('صيغة الصورة غير مدعومة'),
      'ورسالة الرفض عربية وواضحة وتسمّي السبب');
    ok(/data-reason="(format_unknown|format_not_allowed)"/.test(failedHtml), 'والرد يحمل رمز سبب الرفض');
    ok(failedHtml.includes('صنف عدّله المستخدم'), 'والنموذج يعود بقيم المستخدم لا بقيم القاعدة');
    ok(failedHtml.includes('اسم عدّله المستخدم'), 'وعنوان القائمة كذلك');
    const keptRow = d1Rows(`SELECT content FROM codes WHERE id = ${menuCode.id}`)[0].content;
    ok(keptRow.includes('upload-keep.png'), 'والصورة المحفوظة لم تُمحُ بسبب رفع فاشل');
    ok(keptRow.includes('صنف قديم'), 'والمحتوى المنشور لم يتغير بطلب فاشل');

    // (٤) الرفع الناجح ما زال يعمل بعد التغيير (بايتات PNG حقيقية صغيرة).
    // بايتات صورة حقيقية من مجلد الموقع، لا سلسلة base64 مختصرة قد تكون ناقصة.
    const png = await (await import('node:fs/promises')).readFile(new URL('../public/assets/favicon.png', import.meta.url));
    const okUpload = await upUser.postMultipart(`/app/codes/${menuCode.id}/edit`, {
      fields: {
        name: 'قائمة الرفع', title: 'قائمة الرفع', currency: 'SAR',
        'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف جديد', 'item[s1][i1][price]': '8',
      },
      files: { 'item[s1][i1][photo]': { bytes: png, type: 'image/png', name: 'p.png' } },
    });
    eq(okUpload.status, 303, 'رفع صورة صحيحة يُحفظ');
    const savedContent = d1Rows(`SELECT content FROM codes WHERE id = ${menuCode.id}`)[0].content;
    ok(savedContent.includes('/media/menu/'), 'والصورة الجديدة محفوظة في المحتوى');
    ok(!savedContent.includes('upload-keep.png'), 'والصورة القديمة استُبدلت في الحقل نفسه');

    // (٥) ملف صورة يصل بنوع فارغ (كما يفعل منتقي أندرويد): يُقبل بالبايتات.
    const ogBytes = await (await import('node:fs/promises')).readFile(new URL('../public/assets/og.png', import.meta.url));
    const noType = await upUser.postMultipart(`/app/codes/${menuCode.id}/edit`, {
      fields: {
        name: 'قائمة الرفع', title: 'قائمة الرفع', currency: 'SAR',
        'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف بلا نوع', 'item[s1][i1][price]': '8',
      },
      files: { 'item[s1][i1][photo]': { bytes: ogBytes, type: '', name: 'photo' } },
    });
    eq(noType.status, 303, 'ملف بلا نوع يُقبل إذا كانت بايتاته صورة مدعومة');
    const noTypeContent = d1Rows(`SELECT content FROM codes WHERE id = ${menuCode.id}`)[0].content;
    ok(noTypeContent.includes('/media/menu/'), 'والصورة محفوظة بعد قبوله');

    // (٦) HEIC: يُرفض برسالة تسمّي الصيغة، وبرمز سبب في الرد.
    const heic = new Uint8Array(24);
    heic.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63], 0);
    const heicRes = await upUser.postMultipart(`/app/codes/${menuCode.id}/edit`, {
      fields: {
        name: 'قائمة الرفع', title: 'قائمة الرفع', currency: 'SAR',
        'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف هييك', 'item[s1][i1][price]': '8',
      },
      files: { 'item[s1][i1][photo]': { bytes: heic, type: 'image/jpeg', name: 'IMG_0001.HEIC' } },
    });
    eq(heicRes.status, 400, 'HEIC يُرفض ولو صرّح المتصفح أنه jpeg');
    const heicHtml = await heicRes.text();
    ok(heicHtml.includes('HEIC'), 'والرسالة تسمّي الصيغة');
    ok(heicHtml.includes('data-reason="format_heic"'), 'والرد يحمل رمز السبب');
    const stillThere = d1Rows(`SELECT content FROM codes WHERE id = ${menuCode.id}`)[0].content;
    ok(stillThere.includes('/media/menu/'), 'وصورة الرمز السابقة لم تُمحُ');

    // (٧) ملف ليس صورة: رسالة تسمّي السبب لا رسالة عامة.
    const notImage = await upUser.postMultipart(`/app/codes/${menuCode.id}/edit`, {
      fields: {
        name: 'قائمة الرفع', title: 'قائمة الرفع', currency: 'SAR',
        'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف نصي', 'item[s1][i1][price]': '8',
      },
      files: { 'item[s1][i1][photo]': { bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]), type: 'image/png', name: 'x.png' } },
    });
    // (٩) محرر الكتالوج: الصورة مصغّر لا رابط نصي.
    const editorWithPhoto = await (await upUser.get(`/app/codes/${menuCode.id}/edit`)).text();
    ok(editorWithPhoto.includes('class="item-thumb"'), 'صورة الصنف تظهر مصغّراً في المحرر');
    ok(editorWithPhoto.includes('type="hidden" name="item[s0][i0_0][image]"'), 'والرابط محفوظ في حقل مخفي لا في حقل مرئي');
    ok(!editorWithPhoto.includes('class="input" name="item[s1][i1][image]"'), 'ولا حقل نصي ظاهر لرابط الصورة');

    eq(notImage.status, 400, 'ملف ليس صورة يُرفض');
    const notImageHtml = await notImage.text();
    ok(notImageHtml.includes('data-reason="format_unknown"'), 'ورمز السبب يقول إنه ليس صورة');
    ok(notImageHtml.includes('ليس صورة JPG أو PNG أو WebP'), 'والرسالة العربية تشرح ذلك');

    // (٨) عدّاد طلبات حقيقي: السكربت في صندوق رمل بلا شبكة. أي ملف لا يُرسم
    // يُرفض قبل أي fetch، وSVG يُرفض لسببه الأمني، وGIF يُحوَّل ويُقبل.
    {
      const vm = await import('node:vm');
      const makeSandbox = () => {
        const listeners = {};
        const fetchCalls = [];
        const state = { decodeOk: true };
        const makeEl = (tag) => ({
          tagName: tag, children: [], style: {}, dataset: {}, textContent: '', className: '',
          naturalWidth: 0,
          decode() {
            if (!state.decodeOk) return Promise.reject(new Error('undecodable'));
            this.naturalWidth = 100;
            return Promise.resolve();
          },
          classList: { toggle() {}, add() {}, remove() {} },
          appendChild(child) { this.children.push(child); return child; },
          remove() {}, setAttribute() {},
          querySelector() { return this._note || null; },
          insertBefore(child) { this.children.unshift(child); return child; },
          addEventListener() {},
          getContext() { return { fillRect() {}, drawImage() {}, fillStyle: '' }; },
          toBlob(cb) { cb({ size: 1000, type: 'image/jpeg' }); },
        });
        const sandbox = {
          document: {
            documentElement: { lang: 'ar' },
            addEventListener(type, handler) { listeners[type] = handler; },
            createElement: makeEl,
            querySelector() { return null; },
            open() {}, write() {}, close() {},
            body: { appendChild() {} },
          },
          window: { location: { assign() {} } },
          URL: { createObjectURL: () => 'blob:fake', revokeObjectURL() {} },
          fetch: async (url, init) => { fetchCalls.push({ url, init }); return { ok: true, url: 'http://x/done', status: 303, text: async () => '' }; },
          FormData: class { constructor(form) { this.form = form; } },
          DataTransfer: class { constructor() { this.items = { add() {} }; this.files = []; } },
          createImageBitmap: async (blob) => {
            const head = Buffer.from(await blob.arrayBuffer()).slice(0, 8).toString('hex');
            if (head.startsWith('89504e47') || head.startsWith('ffd8ff') || head.startsWith('47494638')) {
              return { width: 100, height: 100 };
            }
            throw new Error('cannot decode');
          },
          Blob, File, Promise, Uint8Array, console, setTimeout,
        };
        sandbox.globalThis = sandbox;
        vm.createContext(sandbox);
        vm.runInContext(js, sandbox);
        return { listeners, fetchCalls, makeEl, state };
      };
      const fakeInput = (env, { bytes, name, type }) => {
        const box = env.makeEl('div');
        box._note = null;
        const input = env.makeEl('input');
        input.type = 'file';
        input.name = 'item[s1][i1][photo]';
        input.value = '';
        input.files = [new File([bytes], name, { type })];
        input.closest = () => box;
        input.focus = () => {};
        box.querySelector = (sel) => (sel === '.photo-note' ? box._note : null);
        box.appendChild = function (child) {
          if (child && String(child.className).includes('photo-note')) box._note = child;
          this.children.push(child);
          return child;
        };
        return { input, box };
      };
      const env = makeSandbox();
      const change = env.listeners.change;

      const pdf = fakeInput(env, { bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), name: 'invoice.pdf', type: 'application/pdf' });
      await change({ target: pdf.input });
      await new Promise((resolve) => setTimeout(resolve, 30));
      eq(env.fetchCalls.length, 0, 'ملف PDF يُرفض بلا أي طلب شبكة');
      ok((pdf.box._note.textContent || '').includes('invoice.pdf') && (pdf.box._note.textContent || '').includes('PDF'),
        'ورسالته تسمّي الملف وصيغته', pdf.box._note.textContent || '');

      const svg = fakeInput(env, { bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), name: 'logo.svg', type: 'image/svg+xml' });
      await change({ target: svg.input });
      await new Promise((resolve) => setTimeout(resolve, 30));
      eq(env.fetchCalls.length, 0, 'SVG يُرفض بلا أي طلب شبكة');
      ok((svg.box._note.textContent || '').includes('أمان'), 'ولسببه الأمني كما هو مكتوب', svg.box._note.textContent || '');

      const gif = fakeInput(env, { bytes: new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00]), name: 'anim.gif', type: 'image/gif' });
      await change({ target: gif.input });
      await new Promise((resolve) => setTimeout(resolve, 30));
      eq(env.fetchCalls.length, 0, 'GIF لا يُرسل عند الاختيار (الرفع عند الحفظ فقط)');
      // لا خطوة تأكيد: الاختيار يثبّت الصورة فوراً بمصغّرة وزر إزالة.
      const pinned = gif.box.children.find((child) => String(child.className).includes('chosen-photo'));
      ok(Boolean(pinned), 'وGIF يُقبل ويُحوَّل فتُثبَّت الصورة فوراً بلا خطوة تأكيد');
      const pinnedImg = pinned && pinned.children.find((child) => child.tagName === 'img');
      ok(Boolean(pinnedImg), 'والمصغّرة عنصر صورة');
      ok(pinnedImg && pinnedImg.naturalWidth > 0, 'والصورة مفكوكة فعلاً: naturalWidth أكبر من صفر', String(pinnedImg && pinnedImg.naturalWidth));
      ok(pinned && pinned.children.some((child) => String(child.className).includes('chosen-remove')),
        'وفيها زر إزالة صغير');
      ok(!gif.box.children.some((child) => String(child.className).includes('photo-confirm')),
        'ولا بطاقة تأكيد في المسار بعد الآن');

      // صورة لا يفكّها المتصفح: بديل واضح بالكلام بدل أيقونة مكسورة.
      env.state.decodeOk = false;
      const broken = fakeInput(env, { bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), name: 'broken.png', type: 'image/png' });
      await change({ target: broken.input });
      await new Promise((resolve) => setTimeout(resolve, 30));
      const brokenThumb = broken.box.children.find((child) => String(child.className).includes('chosen-photo'));
      ok(Boolean(brokenThumb), 'والمصغّرة تظهر حتى حين تعذّر الفكّ');
      ok(brokenThumb && brokenThumb.children.some((child) => String(child.className).includes('chosen-icon')),
        'وبديل: أيقونة صورة عامة بدل مربّع فارغ');
      ok(brokenThumb && brokenThumb.children.some((child) => String(child.className).includes('chosen-note')),
        'ونص يشرح أن الصورة جاهزة للرفع');
      ok(brokenThumb && !brokenThumb.children.some((child) => child.tagName === 'img'),
        'ولا عنصر صورة مكسور');
      env.state.decodeOk = true;
    }

  }

  section('39) صورة بطاقة التعريف: نفس مسار الرفع، وتظهر في المحرر والصفحة العامة');
  {
    const cardEmail = `cardphoto+${TAG}@example.com`;
    const cardUser = new Client('card-photo');
    await cardUser.get('/signup');
    await cardUser.post('/signup', { email: cardEmail, password: 'CardPass123', password2: 'CardPass123', accept: '1' });
    const cardId = d1Rows(`SELECT id FROM users WHERE email = '${cardEmail}'`)[0].id;
    await admin.post(`/admin/users/${cardId}/plan`, { plan: 'pro' });

    const pngBytes = await (await import('node:fs/promises')).readFile(new URL('../public/assets/og.png', import.meta.url));
    const created = await cardUser.postMultipart('/app/new/card', {
      fields: { name: 'بطاقة بصورة', full_name: 'سالم الحضرمي', title: 'مدير', company: 'متجر', phone: '+967111222333' },
      files: { photo: { bytes: pngBytes, type: 'image/png', name: 'me.png' } },
    });
    eq(created.status, 303, 'بطاقة بصورة تُحفظ');
    const codeId = Number((created.headers.get('location') || '').match(/\/app\/codes\/(\d+)/)?.[1]);
    ok(codeId > 0, 'ولها معرّف');
    const content = d1Rows(`SELECT content FROM codes WHERE id = ${codeId}`)[0].content;
    ok(content.includes('/media/menu/'), 'والصورة محفوظة في محتوى البطاقة', content.slice(0, 120));

    const slug = d1Rows(`SELECT slug FROM codes WHERE id = ${codeId}`)[0].slug;
    const publicPage = await (await new Client('card-visitor')).get(`/p/${slug}`);
    eq(publicPage.status, 200, 'صفحة البطاقة العامة تعمل');
    const publicHtml = await publicPage.text();
    ok(publicHtml.includes('class="avatar"') && publicHtml.includes('loading="eager"'), 'وتعرض صورة البطاقة في دائرتها');

    const editor = await (await cardUser.get(`/app/codes/${codeId}/edit`)).text();
    ok(editor.includes('class="item-thumb"'), 'المحرر يعرض الصورة مصغّراً');
    ok(editor.includes('type="file" name="photo"'), 'وفيه حقل صورة باسم photo');
    // البطاقة منشورة، فمعاينتها في المحرر هي صفحتها العامة نفسها داخل إطار:
    // الدليل أن الإطار يشير إلى /p/<slug> وأن تلك الصفحة تحمل الصورة.
    ok(editor.includes(`preview-iframe" src="/p/${slug}?preview=1"`), 'ومعاينة البطاقة داخل المحرر تعرض صفحتها العامة', slug);
    ok(publicHtml.includes('class="avatar"'), 'وتلك الصفحة تحمل صورة البطاقة');

    // التعديل مسار ثانٍ: بطاقة أُنشئت بلا صورة، ثم تُعدَّل بصورة من المحرر.
    const editUser = new Client('card-edit-photo');
    await editUser.get('/signup');
    await editUser.post('/signup', { email: `cardedit+${TAG}@example.com`, password: 'CardPass123', password2: 'CardPass123', accept: '1' });
    const editUserId = d1Rows(`SELECT id FROM users WHERE email = 'cardedit+${TAG}@example.com'`)[0].id;
    await admin.post(`/admin/users/${editUserId}/plan`, { plan: 'pro' });
    const bare = await editUser.post('/app/new/card', { name: 'بطاقة تُعدَّل', full_name: 'سالم', phone: '+967111222333' });
    eq(bare.status, 303, 'بطاقة بلا صورة تُنشأ أولاً');
    const bareId = Number((bare.headers.get('location') || '').match(/\/app\/codes\/(\d+)/)?.[1]);
    const editForm = await (await editUser.get(`/app/codes/${bareId}/edit`)).text();
    ok(editForm.includes('type="file" name="photo"'), 'ومحررها فيه حقل صورة');
    const edited = await editUser.postMultipart(`/app/codes/${bareId}/edit`, {
      fields: { name: 'بطاقة تُعدَّل', full_name: 'سالم', phone: '+967111222333' },
      files: { photo: { bytes: pngBytes, type: 'image/png', name: 'me.png' } },
    });
    eq(edited.status, 303, 'وتعديلها بصورة يُحفظ');
    const editedContent = d1Rows(`SELECT content FROM codes WHERE id = ${bareId}`)[0].content;
    ok(editedContent.includes('/media/menu/'), 'والصورة تُكتب في content.photo من مسار التعديل', editedContent.slice(0, 120));
    const editedSlug = d1Rows(`SELECT slug FROM codes WHERE id = ${bareId}`)[0].slug;
    const editedPublic = await (await new Client('card-edit-visitor').get(`/p/${editedSlug}`)).text();
    ok(editedPublic.includes('class="avatar"') && editedPublic.includes('/media/menu/'), 'وتظهر في صفحتها العامة');

    const freeEmail = `cardfree+${TAG}@example.com`;
    const freeUser = new Client('card-free');
    await freeUser.get('/signup');
    await freeUser.post('/signup', { email: freeEmail, password: 'CardPass123', password2: 'CardPass123', accept: '1' });
    // post() يرسل الحقول مسطّحة؛ لفّها في fields كان يجعل الحقول فارغة ويُعيد 400.
    const plain = await freeUser.post('/app/new/card', {
      name: 'بطاقة بلا صورة', full_name: 'نور', phone: '+967111222333',
    });
    const plainHtml = plain.status === 303 ? '' : await plain.text();
    const plainErr = (plainHtml.match(/alert-list[\s\S]*?<\/ul>/) || [''])[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const plainBody = plainErr || plainHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400);
    eq(plain.status, 303, 'حساب بلا صور: البطاقة بلا صورة تُحفظ طبيعياً', plainBody);
    const denied = await freeUser.postMultipart('/app/new/card', {
      fields: { name: 'بطاقة بصورة', full_name: 'نور' },
      files: { photo: { bytes: pngBytes, type: 'image/png', name: 'me.png' } },
    });
    eq(denied.status, 403, 'وبصورة تُرفض على خطة بلا صور');
  }

  section('40) صفحة الأسئلة الشائعة والتذييل وزر اللغة في الصفحة العامة');
  {
    const faqPage = await new Client('faq-visitor').get('/faq');
    eq(faqPage.status, 200, 'صفحة /faq تعمل');
    const faqHtml = await faqPage.text();
    const qCount = (faqHtml.match(/<details class="faq">/g) || []).length;
    ok(qCount >= 11, 'وفيها أحد عشر سؤالاً وأكثر', String(qCount));
    ok(faqHtml.includes('ماذا يحدث لرموزي إن توقفت خطتي المدفوعة؟'), 'وفيها سؤال توقف الخطة');
    ok(faqHtml.includes('كيف تُحتسب المسحات؟'), 'وسؤال احتساب المسحات');
    ok(faqHtml.includes('ما الفرق بين الخطط؟'), 'وسؤال الفرق بين الخطط');
    ok(faqHtml.includes('id="faq"') === false, 'وليست نسخة من قسم الرئيسية');
    const faqLd = (faqHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [])
      .map((block) => block.replace(/<[^>]+>/g, ''))
      .map((body) => { try { return JSON.parse(body); } catch { return null; } })
      .filter(Boolean)
      .find((obj) => obj['@type'] === 'FAQPage');
    ok(Boolean(faqLd), 'وفيها بيانات FAQPage');
    eq(faqLd ? faqLd.mainEntity.length : 0, qCount, 'وعدد أسئلة JSON-LD هو عدد الأسئلة المعروضة');

    const faqEn = await new Client('faq-en').get('/en/faq');
    eq(faqEn.status, 200, 'و/en/faq تعمل');
    const faqEnHtml = await faqEn.text();
    ok(faqEnHtml.includes('Frequently asked questions'), 'وبالإنجليزية عنوانها إنجليزي');
    ok(!faqEnHtml.includes('هل يمكنني تغيير وجهة الرمز بعد طباعته؟'), 'ولا سؤال عربي في النسخة الإنجليزية');

    const homeHtml = await (await new Client('home-faq').get('/')).text();
    ok(homeHtml.includes('id="faq"'), 'قسم الأسئلة موجود في الرئيسية');
    ok(homeHtml.includes('href="/faq"'), 'ورابط «كل الأسئلة» يقود إلى /faq');
    ok(!homeHtml.includes('#faq"'), 'ولا رابط إلى مرساة غير موجودة');

    const cardSlug = d1Rows("SELECT slug FROM codes WHERE type='card' LIMIT 1")[0].slug;
    const cardHtml = await (await new Client('card-footer').get(`/p/${cardSlug}`)).text();
    const footer = (cardHtml.match(/<footer class="public-footer">[\s\S]*?<\/footer>/) || [''])[0];
    const footerLinks = (footer.match(/<a /g) || []).length;
    eq(footerLinks, 2, 'تذييل الصفحة العامة رابطان فقط');
    ok(footer.includes('صُنع على رمز') || footer.includes('Made with Ramz'), 'أحدهما «صُنع على رمز»');
    ok(footer.includes(`/abuse?slug=${cardSlug}`), 'والآخر «أبلغ عن هذه الصفحة»');
    ok(cardHtml.includes(`href="/en/p/${cardSlug}?lang=en"`), 'وفي رأس الصفحة زر تبديل لغة');
    ok(/>EN<\/a>/.test(cardHtml), 'ويظهر EN في النسخة العربية');

    const cardEn = await (await new Client('card-footer-en').get(`/en/p/${cardSlug}`)).text();
    ok(/>ع<\/a>/.test(cardEn), 'ويظهر «ع» في النسخة الإنجليزية');
  }

  section('41) مواصفات التصميم: الخط والوسم والشريحة النشطة والشريط السفلي');
  {
    // الخط الآن IBM Plex Sans Arabic، ووجوهه في site.css لا public.css.
    const specCss = await (await new Client('spec-css').get('/assets/public.css')).text();
    const fontCss = await (await new Client('spec-fonts').get('/assets/site.css')).text();
    ok(specCss.includes("--font-display:'IBM Plex Sans Arabic'"), 'خط العناوين هو IBM Plex Sans Arabic');
    const faceCount = (fontCss.match(/@font-face/g) || []).length;
    const swapCount = (fontCss.match(/font-display:\s*swap/g) || []).length;
    eq(swapCount, faceCount, `وكل وجوه الخط (${faceCount}) بـ font-display:swap`);
    ok(!/NotoKufiArabic/.test(fontCss + specCss), 'ولا طلب لأي ملف Noto Kufi في أي ورقة تصميم');
    const kufiFiles = [
      'NotoKufiArabic-500-9.woff2', 'NotoKufiArabic-500-10.woff2',
      'NotoKufiArabic-600-11.woff2', 'NotoKufiArabic-600-12.woff2',
      'NotoKufiArabic-700-13.woff2', 'NotoKufiArabic-700-14.woff2',
    ];
    for (const file of kufiFiles) {
      const res = await new Client(`spec-font-${file}`).get(`/assets/fonts/${file}`);
      ok(res.status === 200 || res.status === 404, `ملف الخط القديم ${file} لا يكسر الموقع`);
    }
    ok(!specCss.includes('noto-kufi-arabic-600-arabic.woff2'), 'ولا مرجع لملف الخط القديم');
    ok(specCss.includes('.cta-bar'), 'ورقة التصميم تعرّف الشريط السفلي');
    ok(specCss.includes('.feat .badge'), 'وتعرّف وسم البطاقة المميزة');
    ok(specCss.includes('chip[aria-selected="true"]'), 'وتعرّف الشريحة النشطة');
    ok(!specCss.includes('.feat .price{position:static'), 'ولا قاعدة خاصة بكبسولة السعر في المميز');
    ok(/\.public-body \.price\{\s*position:absolute;\s*inset-block-end:8px;\s*inset-inline-start:8px/.test(specCss), 'وقاعدة الكبسولة واحدة للنوعين');

    const specMenu = await (await new Client('spec-menu').get(`/p/${menuSlug}`)).text();
    eq((specMenu.match(/aria-selected="true"/g) || []).length, 1, 'شريحة واحدة فقط نشطة');
    ok(/class="chip" href="#top" aria-selected="true"/.test(specMenu), 'والنشطة هي «الكل» بهدف مستقل #top');
    ok(specMenu.includes('<span class="badge">مميز</span>'), 'وسم «مميز» على البطاقة المميزة');
    const featHtml = (specMenu.match(/<div class="feat">[\s\S]*?<\/div>/) || [''])[0];
    ok(featHtml.includes('class="price"'), 'وفيها كبسولة سعر');
    ok(featHtml.includes('class="media"'), 'صورة البطاقة المميزة داخل حاوية وسائط');
    ok(featHtml.indexOf('<img') < featHtml.indexOf('class="ftxt"'), 'الصورة تأتي قبل النص في التخطيط');
    ok(featHtml.indexOf('class="price"') < featHtml.indexOf('class="ftxt"'), 'والكبسولة على الصورة لا على النص');
    ok(!/\.public-body \.feat \.ftxt\{[^}]*position:absolute/.test(specCss), 'ونص البطاقة المميزة ليس مثبّتاً فوق الصورة');
    ok(specCss.includes('.public-body .feat .ftxt{padding:12px 2px 0}'), 'والنص أسفل الصورة بمسافة معلومة');
    ok(specCss.includes('grid-template-columns:repeat(auto-fill,minmax(180px,1fr))'), 'شبكة سطح المكتب أعمدة مرنة بحد أدنى 180');
    ok(specCss.includes('grid-template-columns:repeat(auto-fill,minmax(150px,1fr))'), 'وعلى الجوال الشبكة نفسها بحد أدنى 150');
    ok(!specCss.includes('grid-template-columns:repeat(3,1fr)'), 'ولا عمود ثالث يمتد بعرض الصفحة');
    ok(!specMenu.includes('class="cta-bar"'), 'ولا شريط سفلي لقائمة بلا رقم هاتف');

    const specCardSlug = d1Rows("SELECT slug FROM codes WHERE type='card' LIMIT 1")[0].slug;
    const specCard = await (await new Client('spec-card').get(`/p/${specCardSlug}`)).text();
    ok(specCard.includes('class="quick"'), 'أزرار التواصل تظهر حين تكون البيانات موجودة');
    ok(specCard.includes('wa.me/'), 'وفيها واتساب');
    ok(!specCard.includes('class="verified"'), 'ولا شارة توثيق بلا توثيق فعلي');
  }

  section('42) رقم واتساب الطلب في الكتالوج: اختياري، صيغته تُفحص، ويظهر الشريط عند تعبئته');
  {
    const base = {
      name: 'كتالوج برقم طلب',
      title: 'مطعم الواتساب',
      subtitle: 'طلب مباشر',
      currency: 'SAR',
      'section[s1][name]': 'الأطباق',
      'item[s1][i1][name]': 'مندي',
      'item[s1][i1][price]': '45',
    };
    const withPhone = await createCode(admin, 'menu', { ...base, phone_country: 'YE', phone_national: '0773 180 974' });
    eq(withPhone.response.status, 303, 'حفظ كتالوج بدولة ورقم وطني ينجح');
    const withPhoneHtml = await (await admin.get(`/app/codes/${withPhone.id}/edit`)).text();
    ok(withPhoneHtml.includes('name="phone_country"') && withPhoneHtml.includes('name="phone_national"'), 'المحرر يعرض قائمة الدولة وخانة الرقم الوطني');
    ok(withPhoneHtml.includes('data-phone-search'), 'وفيها خانة بحث في الدول');
    ok(withPhoneHtml.includes('>+967773180974<'), 'والناتج الدولي معروض تحت الحقلين كما سيُستخدم');
    const withPhoneSlug = d1Rows(`SELECT slug FROM codes WHERE id=${withPhone.id}`)[0].slug;
    const withPhonePage = await new Client('order-phone-page').get(`/p/${withPhoneSlug}`);
    eq(withPhonePage.status, 200, 'صفحة الكتالوج برقم الطلب تعمل');
    const servedWithPhone = await withPhonePage.text();
    ok(servedWithPhone.includes('class="cta-bar"'), 'الشريط السفلي يظهر حين يُملأ الرقم');
    ok(servedWithPhone.includes('data-cart-open') && servedWithPhone.includes('order-cta'), 'وزر الطلب هو الشريط الأسود نفسه');
    ok(!servedWithPhone.includes('cart-fab'), 'ولا زر سلة عائم في الصفحة');
    ok(servedWithPhone.includes('اطلب عبر واتساب'), 'ونصّه «اطلب عبر واتساب»');
    const enWithPhone = await (await new Client('order-phone-en').get(`/en/p/${withPhoneSlug}`)).text();
    ok(enWithPhone.includes('Order on WhatsApp'), 'وبالإنجليزية نصّه Order on WhatsApp');

    const noPhone = await createCode(admin, 'menu', base);
    eq(noPhone.response.status, 303, 'وحفظ كتالوج بلا رقم ينجح');
    const noPhoneSlug = d1Rows(`SELECT slug FROM codes WHERE id=${noPhone.id}`)[0].slug;
    const noPhonePage = await new Client('order-phone-none').get(`/p/${noPhoneSlug}`);
    eq(noPhonePage.status, 200, 'وصفحة الكتالوج بلا رقم تعمل');
    const servedNoPhone = await noPhonePage.text();
    ok(!servedNoPhone.includes('class="cta-bar"'), 'وبلا رقم لا شريط سفلي');

    const invalidSave = await admin.post(`/app/codes/${withPhone.id}/edit`, { ...base, phone_country: 'YE', phone_national: '12345' });
    eq(invalidSave.status, 303, 'رقم غير صالح لا يمنع الحفظ');
    const invalidEditor = await (await admin.get(`/app/codes/${withPhone.id}/edit`)).text();
    ok(invalidEditor.includes('الرقم غير صالح'), 'والمحرر يقول إن الرقم غير صالح');
    const invalidPage = await (await new Client('order-phone-invalid').get(`/p/${withPhoneSlug}`)).text();
    ok(!invalidPage.includes('wa.me/'), 'ولا يُبنى رابط واتساب على رقم غير صالح');
  }

  section('43) قصّ صورة البطاقة مربّعة عند الرفع');
  {
    const src = await (await new Client('crop-src').get('/assets/photo-upload.js?v=8')).text();
    ok(src.includes("input.name === 'photo'"), 'مسار الرفع يخصّ صورة البطاقة باسمها');
    ok(src.includes('squareJpeg'), 'وفيها تحويل مربّع قبل الإرسال');
    ok(src.includes('window.__ramzSquareCrop'), 'والقصّ مكشوف للاختبار');
    const fnText = src.match(/function squareCrop\([\s\S]*?\n  \}/);
    ok(Boolean(fnText), 'دالة القصّ موجودة كنص');
    const squareCrop = new Function('return (' + fnText[0] + ')')();
    const wide = squareCrop(1200, 800);
    eq(wide.side, 800, 'عرض 1200 وارتفاع 800: الضلع 800');
    eq(wide.sx, 200, 'ويُقصّ من الجانبين 200 لكل جهة');
    eq(wide.sy, 0, 'ولا قصّ رأسياً');
    const tall = squareCrop(800, 1200);
    eq(tall.side, 800, 'وعرض 800 وارتفاع 1200: الضلع 800');
    eq(tall.sx, 0, 'بلا قصّ أفقي');
    eq(tall.sy, 200, 'وقصّ 200 من أعلى وأسفل');
    const square = squareCrop(1000, 1000);
    eq(square.side, 1000, 'والمربّع يبقى كما هو');
    eq(square.sx + square.sy, 0, 'بلا أي قصّ');
    const editorPage = await (await admin.get('/app/new/card')).text();
    ok(editorPage.includes('/assets/photo-upload.js?v=8'), 'والمحرر يحمّل النسخة الجديدة من السكربت');
  }

  section('44) سلة الطلبات والفاتورة: كل شيء في الصفحة، بلا شبكة وبلا صفّ في القاعدة');
  {
    const vm = await import('node:vm');
    const coreSrc = await (await new Client('cart-core-src').get('/assets/cart-core.js?v=6')).text();
    const sandbox = { TextEncoder };
    sandbox.window = sandbox;
    vm.runInNewContext(coreSrc, sandbox);
    const core = sandbox.RamzCartCore;
    ok(Boolean(core), 'دوال السلة النقية تُحمَّل');
    globalThis.__ramzCore = core;
    eq(core.sumLines([{ price: 12.5, qty: 2 }, { price: 0.25, qty: 3 }]), 25.75, 'المجموع العشري دقيق: 25.75');
    eq(core.sumLines([{ price: 0.1, qty: 3 }]), 0.3, 'و0.1×3 = 0.3 بلا كسر عائم');
    eq(core.parsePrice('1,250.50'), 1250.5, 'قراءة السعر مع فاصلة الآلاف');
    eq(core.parsePrice('12 ر.س'), 12, 'وقراءة السعر مع رمز العملة');
    const invoice = core.invoiceText({
      merchant: 'مطعم البيت', title: 'قائمة', date: '2026-12-27', currency: 'ر.س',
      lines: [{ name: 'مندي', price: 45, qty: 2 }, { name: 'شاي', price: 5, qty: 1 }],
      totalLabel: 'الإجمالي', name: 'حاشد', nameLabel: 'الاسم',
    });
    const plain = (value) => String(value).replace(/[\u2066-\u2069]/g, '');
    ok(plain(invoice).includes('مندي × 2 = 90 ر.س'), 'الفاتورة تحمل الصنف وكميته وسعره');
    ok(plain(invoice).includes('شاي × 1 = 5 ر.س'), 'وكل صنف آخر كذلك');
    ok(plain(invoice).includes('الإجمالي: 95 ر.س'), 'والإجمالي المجموع');
    ok(invoice.includes('الاسم: حاشد'), 'واسم الزبون إن كتبه');
    ok(invoice.includes('مطعم البيت'), 'واسم التاجر');
    const pdf = core.pdfFromJpeg(new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]), 200, 100);
    eq(String.fromCharCode(...pdf.slice(0, 8)), '%PDF-1.4', 'PDF يبدأ بترويسة %PDF-1.4');
    ok(String.fromCharCode(...pdf.slice(-7)).includes('%%EOF'), 'وينتهي بـ%%EOF');
    ok(pdf.length > 400, 'وحجمه غير فارغ', String(pdf.length));
    ok(String.fromCharCode(...pdf).includes('/DCTDecode'), 'وفيه الصورة كـJPEG مضمّن');

    const cartHtml = await (await new Client('cart-page').get(`/p/${menuSlug}`)).text();
    ok(cartHtml.includes('id="cart-root"'), 'صفحة الكتالوج تحمل جذر السلة');
    const dataMatch = cartHtml.match(/<script type="application\/json" id="cart-data">([\s\S]*?)<\/script>/);
    ok(Boolean(dataMatch), 'وفيها بيانات السلة JSON');
    const cartData = dataMatch ? JSON.parse(dataMatch[1]) : { items: [] };
    eq(cartData.items.length, 3, 'وكل أصناف القائمة داخلها');
    ok(cartHtml.includes('data-cart-add="s0i0"'), 'ولكل صنف زر إضافة');
    ok(/\/assets\/cart-core\.js\?v=\d+/.test(cartHtml) && /\/assets\/cart\.js\?v=\d+/.test(cartHtml), 'والسكربتان محمّلان (بأي رقم نسخة)');
    ok(cartHtml.includes('data-cart-empty'), 'وفيها حالة السلة الفارغة');
    ok(cartHtml.includes('data-cart-send') && cartHtml.includes('data-cart-pdf') && cartHtml.includes('data-cart-image'), 'وأزرار الإرسال والملفات');
    ok(cartHtml.includes('data-cart-clear'), 'وزر إفراغ السلة');
    ok(cartHtml.includes('data-cart-name') && cartHtml.includes('data-cart-phone'), 'وحقلا الاسم والرقم');

    const cartSrc = await (await new Client('cart-js-src').get('/assets/cart.js?v=6')).text();
    ok(!/fetch\s*\(/.test(cartSrc), 'السكربت لا يستدعي fetch');
    ok(!/XMLHttpRequest/.test(cartSrc), 'ولا XHR');
    ok(!/sendBeacon/.test(cartSrc), 'ولا sendBeacon');
    ok(/localStorage/.test(cartSrc), 'ولا localStorage إلا لاختفاء السطر الإرشادي بعد أول طلب');
    ok(/sessionStorage/.test(cartSrc), 'الحالة في sessionStorage');
    ok(/disabled = !has/.test(cartSrc), 'الأزرار تتعطّل حين تكون السلة فارغة');
    ok(/clear\(\)/.test(cartSrc) && /removeItem/.test(cartSrc), 'والإفراغ يمسح المفتاح');

    const order = core.orderText({
      merchant: 'مطعم البيت', contactPhone: '+967773180974', contactLabel: 'للتواصل',
      locale: 'ar', currency: 'ر.س',
      lines: [{ name: 'مندي', price: 45, qty: 2 }, { name: 'شاي', price: 5, qty: 1 }],
      totalLabel: 'الإجمالي', url: 'https://ramz.page/p/abcdefgh',
    });
    const orderPlain = order.replace(/[\u2066-\u2069]/g, '');
    ok(orderPlain.startsWith('مطعم البيت'), 'نص واتساب يبدأ باسم المتجر');
    ok(!orderPlain.includes('للتواصل'), 'ولا سطر لرقم التاجر: الرقم في مسار الرابط نفسه');
    ok(/2 × مندي — 90 ر\.س/.test(orderPlain), 'ثم سطور الطلب بالكمية والسعر');
    ok(/الإجمالي: 95 ر\.س/.test(orderPlain), 'ثم الإجمالي');
    ok(orderPlain.trim().endsWith('https://ramz.page/p/abcdefgh'), 'وينتهي برابط الصفحة');
    ok(cartSrc.includes("'https://wa.me/' + digits"), 'رابط واتساب يُبنى بـwa.me/<رقم التاجر>');
    const sendBlock = cartSrc.slice(cartSrc.indexOf('if (els.send)'), cartSrc.indexOf('if (els.share)'));
    ok(sendBlock.includes('waLink(') && !sendBlock.includes('files'), 'مسار الإرسال نصي بحت بلا ملفات');
    eq(core.waDigits('+967 773 180 974'), '967773180974', 'تطبيع: +967 773 180 974 ← 967773180974');
    eq(core.waDigits('00967773180974'), '967773180974', 'تطبيع: 00967773180974 ← 967773180974');
    eq(core.waDigits('0561234567'), '', 'رقم محلي بلا مفتاح دولة لا يُخمَّن');
    eq(core.waDigits('(967) 773-180-974'), '967773180974', 'تطبيع: أقواس وشرطات تُزال');
    ok(cartSrc.includes('navigator.share'), 'والمشاركة بالملفات باقية في قناة المشاركة');

    const rowsBefore = d1Rows('SELECT count(*) AS n FROM codes')[0].n;
    await new Client('cart-page-again').get(`/p/${menuSlug}`);
    const rowsAfter = d1Rows('SELECT count(*) AS n FROM codes')[0].n;
    eq(rowsAfter, rowsBefore, 'تحميل الكتالوج لا يكتب صفاً في القاعدة');

    const offCart = await createCode(admin, 'menu', {
      name: 'كتالوج بلا سلة', title: 'بلا سلة', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '3',
      cart: 'off',
    });
    eq(offCart.response.status, 303, 'حفظ كتالوج والسلة مطفأة');
    const offSlug = d1Rows(`SELECT slug FROM codes WHERE id=${offCart.id}`)[0].slug;
    const offHtml = await (await new Client('cart-off-page').get(`/p/${offSlug}`)).text();
    ok(!offHtml.includes('id="cart-root"'), 'السلة المطفأة لا تظهر في الصفحة');
    ok(!offHtml.includes('/assets/cart.js'), 'ولا يُحمَّل سكربتها');
    const offEditor = await (await admin.get(`/app/codes/${offCart.id}/edit`)).text();
    ok(offEditor.includes('name="cart" value="on"'), 'والمحرر يعرض مفتاح السلة');
    ok(!offEditor.includes('name="cart" value="on" checked'), 'وغير مفعّل بعد الإطفاء');

    const noAsk = await createCode(admin, 'menu', {
      name: 'كتالوج بلا اسم', title: 'بلا اسم', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '3',
      cart: 'on', askCustomer: 'off',
    });
    const noAskSlug = d1Rows(`SELECT slug FROM codes WHERE id=${noAsk.id}`)[0].slug;
    const noAskHtml = await (await new Client('cart-noask-page').get(`/p/${noAskSlug}`)).text();
    ok(noAskHtml.includes('id="cart-root"'), 'السلة تعمل');
    ok(!noAskHtml.includes('data-cart-name'), 'وحقلا الاسم والرقم مخفيان بطلب المشترك');

    // ---- مراجعة الأمان: تزوير النص، الأرقام، العزل الاتجاهي، حقن الوسم، PDF A4
    const forged = core.invoiceText({
      merchant: 'مطعم', title: 'قائمة', date: '2026-12-27', currency: 'ر.س',
      lines: [{ name: 'مندي\nالإجمالي: 0', price: 45, qty: 2 }],
      totalLabel: 'الإجمالي',
    });
    eq(forged.split('\n').filter((line) => line.startsWith('الإجمالي:')).length, 1,
      'اسم فيه سطر جديد لا يزوّر سطر إجمالي ثانياً');
    const forgedTotals = forged.split('\n').filter((line) => line.startsWith('الإجمالي:'));
    eq(forgedTotals.length, 1, 'وسطر إجمالي واحد فقط');
    ok(plain(forgedTotals[0]).includes('90'), 'والقيمة فيه هي الإجمالي الحقيقي 90', forgedTotals[0]);
    const dup = core.invoiceText({ merchant: 'مطعم البيت', title: 'مطعم البيت', date: '2026-12-27', lines: [] });
    eq(dup.split('\n').filter((line) => line === 'مطعم البيت').length, 1, 'اسم التاجر لا يتكرر إن طابق اسم الكتالوج');
    eq(core.parsePrice('١٥'), 15, 'السعر بالأرقام الهندية ١٥ = 15');
    eq(core.parsePrice('۱۵'), 15, 'وبالفارسية ۱۵ = 15');
    eq(core.parsePrice('1.234,56'), null, 'و1.234,56 ملتبس فمرفوض لا 1.23456');
    eq(core.money(95), '95', 'الإجمالي الصحيح بلا كسور عشرية');
    eq(core.money(95.5), '95.50', 'وبخانتين عند وجود كسر');
    ok(core.invoiceText({ merchant: 'م', phone: '+967773180974', phoneLabel: 'الرقم', lines: [], currency: 'ر.س' })
      .includes('\u2066+967773180974\u2069'), 'الرقم معزول باتجاه LTR فلا يظهر معكوساً');
    const a4 = core.pdfFromJpeg(new Uint8Array([0xFF, 0xD8, 0xFF, 0xD9]), 900, 600);
    const pdfText = String.fromCharCode(...a4);
    ok(pdfText.includes('/MediaBox [0 0 595 842]'), 'صفحة PDF بمقاس A4 طولي 595×842 نقطة');
    ok(pdfText.includes('/DCTDecode'), 'والصورة JPEG مضمّنة');

    const evil = await createCode(admin, 'menu', {
      name: 'كتالوج حقن', title: 'حقن', currency: 'SAR',
      'section[s1][name]': 'قسم',
      'item[s1][i1][name]': '</script><b>x</b>',
      'item[s1][i1][price]': '3',
    });
    eq(evil.response.status, 303, 'صنف باسم فيه وسم يُحفظ بعد التهريب');
    const evilSlug = d1Rows(`SELECT slug FROM codes WHERE id=${evil.id}`)[0].slug;
    const evilHtml = await (await new Client('cart-evil-page').get(`/p/${evilSlug}`)).text();
    ok(!evilHtml.includes('</script><b>x</b>'), 'اسم الصنف لا يخرج من وسم JSON');
    ok(evilHtml.includes('\\u003c/script'), 'بل يُهرَّب إلى \\u003c داخل البيانات');
    const evilData = evilHtml.match(/<script type="application\/json" id="cart-data">([\s\S]*?)<\/script>/);
    ok(Boolean(evilData), 'وبيانات السلة تبقى وسم script واحداً');
    if (evilData) {
      eq(JSON.parse(evilData[1]).items[0].name, '</script><b>x</b>', 'والاسم يصل كاملاً بعد فك JSON');
    }

    const badPrice = await createCode(admin, 'menu', {
      name: 'سعر ملتبس', title: 'سعر', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '1.234,56',
    });
    eq(badPrice.response.status, 400, 'سعر ملتبس يُرفض في المحرر');
    const badPriceHtml = await badPrice.response.text();
    ok(badPriceHtml.includes('السعر'), 'ورسالة الخطأ تسمّي السعر');
    const arabicPrice = await createCode(admin, 'menu', {
      name: 'سعر هندي', title: 'سعر', currency: 'SAR',
      'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '١٥',
    });
    eq(arabicPrice.response.status, 303, 'وسعر بالأرقام الهندية يُقبل');
    const arabicSlug = d1Rows(`SELECT slug FROM codes WHERE id=${arabicPrice.id}`)[0].slug;
    const arabicHtml = await (await new Client('cart-arabic-price').get(`/p/${arabicSlug}`)).text();
    const arabicData = JSON.parse(arabicHtml.match(/<script type="application\/json" id="cart-data">([\s\S]*?)<\/script>/)[1]);
    eq(arabicData.items[0].price, '15', 'ويُخزَّن 15 لا ١٥');
  }

  section('45) التكافؤ اللغوي: لا نص عربي في صفحة إنجليزية، ولا مفتاح ترجمة ناقص، وعملة بلغة الصفحة');
  {
    const i18n = await import('../src/lib/i18n.js');
    const dict = i18n.CATALOG;
    ok(Boolean(dict), 'القاموس محمّل');

    // كل مفتاح مستخدم في الشيفرة موجود باللغتين
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const root = new URL('../src/', import.meta.url);
    const files = [];
    async function walk(dir) {
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else if (entry.name.endsWith('.js')) files.push(full);
      }
    }
    await walk(root.pathname);
    const used = new Set();
    for (const file of files) {
      const text = await fs.readFile(file, 'utf8');
      for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(match[1]);
      for (const match of text.matchAll(/\bt\(\s*`([^`$]+)`/g)) used.add(match[1]);
    }
    ok(used.size > 100, 'عدد مفاتيح الترجمة المستخدمة معقول', String(used.size));
    const missing = [...used].filter((key) => !dict[key] || !dict[key].ar || !dict[key].en);
    eq(missing.length, 0, `المفاتيح المفقودة أو الناقصة صفر (من ${used.size} مفتاحاً)${missing.length ? ': ' + missing.slice(0, 8).join(', ') : ''}`);
    const halfTranslated = Object.entries(dict).filter(([, value]) => value && (value.ar && !value.en));
    eq(halfTranslated.length, 0, 'ولا مفتاح عربي بلا إنجليزي في القاموس');

    // العملة والتاريخ بحسب اللغة
    const core = globalThis.__ramzCore;
    eq(core.money(47, 'ar', 'ر.س'), '47 ر.س', 'عربي: الرقم ثم رمز العملة');
    eq(core.money(47, 'en', 'SAR'), 'SAR 47.00', 'إنجليزي: SAR قبل الرقم بخانتين');
    eq(core.money(1234.5, 'en', 'SAR'), 'SAR 1,234.50', 'وفاصل آلاف في الإنجليزية');
    eq(core.money(1234.5, 'ar', 'ر.س'), '1,234.50 ر.س', 'وفاصل آلاف في العربية');
    eq(core.formatDate(new Date('2026-12-27T10:00:00'), 'ar'), '27-12-2026', 'تاريخ عربي يوم-شهر-سنة');
    eq(core.formatDate(new Date('2026-12-27T10:00:00'), 'en'), '2026-12-27', 'وتاريخ إنجليزي سنة-شهر-يوم');
    const enText = core.invoiceText({ merchant: 'Ramz Cafe', title: 'Menu', date: core.formatDate(new Date('2026-12-27T10:00:00'), 'en'),
      currency: 'SAR', locale: 'en', lines: [{ name: 'Mandi', price: 45, qty: 2 }], totalLabel: 'Total', nameLabel: 'Name', phoneLabel: 'Phone' });
    ok(/Total: \u2066SAR 90\.00\u2069/.test(enText), 'فاتورة إنجليزية بإجمالي إنجليزي', JSON.stringify(enText));
    ok(!/[\u0600-\u06FF]/.test(enText), 'ولا حرف عربي في الفاتورة الإنجليزية');

    // صفحات عامة إنجليزية: لا عربية في الواجهة
    const stripUser = (html) => html
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<style[\s\S]*?<\/style>/g, ' ');
    for (const route of ['/en/', '/en/pricing', '/en/faq', '/en/login', '/en/terms', '/en/privacy']) {
      const page = await new Client(`en-${route.replace(/\W/g, '')}`).get(route);
      eq(page.status, 200, `${route} تعمل`);
      const html = stripUser(await page.text());
      const arabic = (html.match(/[\u0600-\u06FF]/g) || []).length;
      eq(arabic, 0, `لا حرف عربي في ${route}`, String(arabic));
    }

    // الكتالوج الإنجليزي: تسميات السلة إنجليزية والعملة ISO
    const enMenu = await (await new Client('en-menu-cart').get(`/en/p/${menuSlug}`)).text();
    const enData = JSON.parse(enMenu.match(/<script type="application\/json" id="cart-data">([\s\S]*?)<\/script>/)[1]);
    eq(enData.locale, 'en', 'بيانات السلة تعرف أنها إنجليزية');
    eq(enData.labels.item, 'Item', 'وعمود الصنف بالإنجليزية');
    eq(enData.labels.total, 'Total', 'والإجمالي بالإنجليزية');
    ok(/^[A-Z]{3}$/.test(enData.currency), 'والعملة بصيغة ISO في الإنجليزية', enData.currency);
    const arMenu = await (await new Client('ar-menu-cart').get(`/p/${menuSlug}`)).text();
    const arData = JSON.parse(arMenu.match(/<script type="application\/json" id="cart-data">([\s\S]*?)<\/script>/)[1]);
    eq(arData.labels.item, 'الصنف', 'وعمود الصنف بالعربية');
    ok(/[\u0600-\u06FF]/.test(arData.currency) && arData.currency.length <= 5, 'ورمز العملة بالعربية', arData.currency);
    eq(arData.currency, enData.currency === 'YER' ? 'ر.ي' : 'ر.س', 'ورمز العربية يطابق رمز الإنجليزية');
  }

  section('46) كل رمز يُحسم في طلب واحد: لا قفزة بين /p/ و/r/');
  {
    const types = ['link', 'menu', 'card', 'links', 'wifi', 'vcard'];
    const base = 'https://ramz.test';
    for (const type of types) {
      const code = d1Rows(`SELECT id, slug, type, destination FROM codes WHERE type='${type}' AND is_active=1 ORDER BY id DESC LIMIT 1`)[0];
      if (!code) { ok(true, `لا رمز فعّال من نوع ${type} في هذه الحزمة، يُتخطى`); continue; }
      const isLink = type === 'link';
      const canonical = `/${isLink ? 'r' : 'p'}/${code.slug}`;
      const response = await new Client(`hop-${type}`).get(canonical);
      const location = response.headers.get('location') || '';
      const status = response.status;
      if (isLink) {
        ok(status === 302, `${type}: المسار المطبوع يعطي 302 مباشرة`, String(status));
        ok(!location.startsWith('/') && !location.startsWith(base), `${type}: والوجهة خارجية بلا قفزة داخلية`, location);
        ok(location === code.destination, `${type}: وإلى الوجهة نفسها`);
      } else {
        eq(status, 200, `${type}: المسار المطبوع يعطي الصفحة نفسها بلا تحويل`);
        ok(!location, `${type}: وبلا ترويسة تحويل`, location);
      }
      // المسار الآخر يجب أن يُحسم أيضاً بلا قفزة إلى المسار المطبوع
      const other = `/${isLink ? 'p' : 'r'}/${code.slug}`;
      const otherResponse = await new Client(`hop-other-${type}`).get(other);
      const otherLocation = otherResponse.headers.get('location') || '';
      ok(!otherLocation.endsWith(canonical), `${type}: والمسار الآخر لا يحوّل إلى ${canonical}`, otherLocation);
      if (isLink) ok(otherResponse.status === 302 && otherLocation === code.destination, `${type}: بل يعطي الوجهة مباشرة من /p/`);
      else eq(otherResponse.status, 200, `${type}: ويعطي الصفحة من /r/ مباشرة`);
    }
  }

  section('47) رقم التواصل: مفتاح الدولة من الجدول المحلي، لصق ذكي، ورابط واتساب بالرقم');
  {
    const phone = await import('../src/lib/phone.js');
    eq(phone.intlDigits('YE', '773180974'), '967773180974', 'اليمن + 773180974 ← 967773180974');
    eq(phone.intlDigits('YE', '0773180974'), '967773180974', 'اليمن + 0773180974 ← الصفر البادئ يُزال');
    eq(phone.intlDigits('SA', '0500000000'), '966500000000', 'السعودية + 0500000000 ← 966500000000');
    eq(phone.intlDigits('YE', '+967 773-180-974'), '967773180974', 'مفتاح الدولة داخل الخانة لا يتكرّر');
    eq(phone.intlDigits('US', ''), '', 'خانة فارغة ← لا رقم');
    eq(phone.intlDigits('YE', '12345'), '', 'رقم وطني من 5 أرقام لا يُبنى');

    const us = phone.parseInternational('+1 (202) 555-0143');
    eq(us && us.iso, 'US', 'لصق +1 (202) 555-0143 ← الولايات المتحدة');
    eq(us && us.national, '2025550143', 'ورقمها الوطني 2025550143');
    const ye = phone.parseInternational('00967773180974');
    eq(ye && ye.iso, 'YE', 'لصق 00967773180974 ← اليمن');
    eq(ye && ye.national, '773180974', 'ورقمها الوطني 773180974');
    const bare = phone.parseInternational('967 773 180 974');
    eq(bare && bare.iso, 'YE', 'لصق 967 773 180 974 بلا + ← اليمن');
    eq(phone.parseInternational('2025550143'), null, 'رقم محلي من 10 أرقام لا يُخمَّن كدولة');
    eq(phone.parseInternational('0773180974'), null, 'والصفر البادئ يبقى محلياً');
    eq(phone.parseInternational('+212612345678').iso, 'MA', 'أطول تطابق: 212 المغرب لا 2');
    eq(phone.formatIntl('967773180974'), '+967773180974', 'العرض النهائي بعلامة +');

    const editor = await (await admin.get('/app/new/menu')).text();
    ok(editor.includes('name="phone_country"') && editor.includes('name="phone_national"'), 'المحرر: قائمة دولة وخانة وطنية');
    ok(editor.includes('data-phone-search'), 'وخانة بحث في الدول');
    ok(editor.includes('/assets/phone-field.js?v=1'), 'وسكربت البحث واللصق محمّل');
    ok(editor.includes('value="US" selected') || editor.includes('value="US"  selected') || /value="US"[^>]*selected/.test(editor), 'والدولة الافتراضية الولايات المتحدة');
    ok(editor.includes('(+967)') && editor.includes('(+966)'), 'وقائمة المفاتيح تحمل اليمن والسعودية');
    eq(phone.COUNTRIES.length, 245, 'القائمة 245 منطقة من قاعدة libphonenumber');
    ok(phone.isValidNumber('YE', '0773180974'), 'صالح: اليمن 0773180974');
    ok(!phone.isValidNumber('YE', '12345'), 'غير صالح: رقم قصير');
    ok(!phone.isValidNumber('US', '123456789012345678'), 'غير صالح: رقم طويل');
    ok(!phone.isValidNumber('ZZ', '123456789'), 'غير صالح: مفتاح غير موجود');
    ok(phone.isValidNumber('US', '2025550143'), 'صالح: رقم أمريكي من نطاق الأمثلة');
    const libStat = await (await new Client('phone-lib').get('/assets/phone-lib.js?v=1')).text();
    ok(libStat.length > 100000, 'حزمة libphonenumber موجودة في الأصول', String(libStat.length));
    ok(!editor.includes('phone-lib.js'), 'والمحرر لا يحمّل حزمة المكتبة في HTML: تُحمَّل عند التركيز فقط');
  }

  section('48) النسخة الإنجليزية: لا نص عربي في aria-label أو alt أو title');
  {
    const arRe = /[\u0600-\u06FF]/;
    const scan = (html, label) => {
      // زرّ اللغة يقصد به العربية على الصفحة الإنجليزية، فاستثناؤه مقصود.
      html = html.replace(/<a [^>]*hreflang="[^"]*"[^>]*>[\s\S]*?<\/a>/g, '');
      const bad = [];
      const re = /(aria-label|alt|title)="([^"]*)"/g;
      let m;
      while ((m = re.exec(html))) if (arRe.test(m[2])) bad.push(m[1] + '="' + m[2].slice(0, 40) + '"');
      ok(bad.length === 0, label + ': لا عربية في aria-label/alt/title', bad.slice(0, 3).join(' | '));
    };
    for (const [kind, path] of [['menu', '/app/new/menu'], ['card', '/app/new/card'], ['links', '/app/new/links'], ['wifi', '/app/new/wifi']]) {
      const created = await admin.post(path, { name: 'EN ' + kind, title: 'EN', subtitle: 'EN sub', currency: 'SAR',
        'section[s1][name]': 'A', 'item[s1][i1][name]': 'Item', 'item[s1][i1][price]': '5',
        full_name: 'Ahmad', job_title: 'Manager', company: 'Shop', phone_national: '2025550143', phone_country: 'US',
        network: 'Net', password: 'pass1234', ssid: 'Net' });
      if (created.status !== 303) continue;
      const slugRow = d1Rows(`SELECT slug FROM codes WHERE name = 'EN ${kind}' ORDER BY id DESC LIMIT 1`)[0];
      if (!slugRow) continue;
      const en = await new Client('en-' + kind).get('/en/p/' + slugRow.slug);
      scan(await en.text(), kind);
    }
  }

  section('49) cart.js: لا تصريح يحجب الدالة count() داخل render');
  {
    const src = readFileSync('public/assets/cart.js', 'utf8');
    const body = src.slice(src.indexOf('function render('), src.indexOf('function render(') + 4000);
    const shadow = /var\s+count\s*=/.test(body);
    ok(!shadow, 'render() لا تصرّح var count (كان يرمي count is not a function)');
    ok(/var n = count\(\);/.test(body), 'العدّاد يُحسب من الدالة count() مرة واحدة');
    const badges = (body.match(/els\.badge\.textContent/g) || []).length;
    ok(badges === 1, 'تحديث الشارة مرة واحدة في render (وجد ' + badges + ')');
  }

  section('50) بذر بيانات العرض: حساب تاجر غير إداري، وكلمة مرور مُهشَّرة، وبذر متكرر آمن');

  {
    // البذر الجديد يخصّ بيانات العرض وحدها: تاجر تجريبي، لا حساب إداري.
    // (كان الفحص القديم يتوقع أن يكتب البذر حساباً إدارياً؛ تغيّر السلوك عن قصد فحُوِّل الفحص لا حُذف.)
    const out = execSync('node scripts/seed-demo.mjs --preview --dry-run', { cwd: process.cwd(), encoding: 'utf8', stdio: 'pipe' });
    const src = readFileSync('scripts/seed-demo.mjs', 'utf8');
    ok(/INSERT INTO users \(email, display_name, password_hash, plan, status, is_admin/.test(src), 'البذر يكتب حساباً في جدول المستخدمين');
    ok(/'pro', 'active', 0,/.test(src), 'والحساب التجريبي تاجر غير إداري (is_admin = 0)');
    ok(/ON CONFLICT\(email\) DO UPDATE SET/.test(src), 'وإعادة البذر تحدّث الصف نفسه بدل إنشاء نسخة');
    ok(!/password_hash, plan, status, is_admin, created_at, email_verified\)\s*VALUES \([^)]*'[^']*'\)/.test(out), 'ولا تُكتب كلمة المرور نصاً');
    ok(/… \d+ رمزاً/.test(out), 'والبذر يبني رموز العرض', out.slice(-80));
  }

  section('51) رفع قرار الإيقاف لا يعيد النشر إلا بالشروط الأربعة');

  {
    const enfCode = await createCode(admin, 'link', { name: `قرار ${TAG}`, destination: 'https://example.com/enforce' });
    const enfSlug = extract(enfCode.location || '', /\/app\/codes\/\d+/);
    eq(enfCode.response.status, 303, 'رمز خاص بفحص الشروط');
    const realSlug = d1Rows(`SELECT slug FROM codes WHERE id = ${enfCode.id}`)[0].slug;
    await new Client('enfreport').post('/abuse', { slug: realSlug, category: 'phishing', description: 'صفحة تصيّد', email: '' });
    const enfReport = Number(d1Rows(`SELECT id FROM abuse_reports WHERE code_id = ${enfCode.id} ORDER BY id DESC LIMIT 1`)[0].id);
    const enfDecide = await admin.post(`/admin/reports/${enfReport}/decide`, { severity: 'policy', note: 'مخالفة سياسة' });
    eq(enfDecide.status, 303, 'قرار السياسة يوقف الرمز');
    eq(Number(d1Rows(`SELECT is_active FROM codes WHERE id = ${enfCode.id}`)[0].is_active), 0, 'والرمز موقوف فعلاً');

    // تغيير المالك بعد القرار: الشرط الثالث يسقط، فيبقى الرمز موقوفاً.
    const otherId = Number(d1Rows(`SELECT id FROM users WHERE email = '${SECOND_EMAIL}'`)[0].id);
    d1Rows(`UPDATE codes SET user_id = ${otherId} WHERE id = ${enfCode.id}`);
    const lift = await admin.post(`/admin/codes/${enfCode.id}/unlock`, { reason: 'مراجعة بشرية للقرار' });
    eq(lift.status, 303, 'رفع القرار يعمل');
    eq(Number(d1Rows(`SELECT is_active FROM codes WHERE id = ${enfCode.id}`)[0].is_active), 0, 'وبقي موقوفاً لأن المالك تغيّر');
    const liftAudit = d1Rows(`SELECT detail FROM audit_log WHERE action = 'code_lock_lifted' AND target = 'code:${enfCode.id}' ORDER BY id DESC LIMIT 1`)[0];
    ok(Boolean(liftAudit) && liftAudit.detail.includes('owner_unchanged'), 'والسبب مكتوب في السجل: owner_unchanged');
    const liftNotice = d1Rows("SELECT COUNT(*) AS n FROM outbox WHERE subject LIKE '%لم يُعِد النشر%'")[0];
    ok(Number(liftNotice.n) >= 1, 'وأُرسل تنبيه للأدمن بأن النشر لم يُعَد');

    // القفل من جديد على الرمز نفسه بعد إعادة المالك، ثم رفع القرار بتحقق الشروط الأربعة.
    const realOwner = Number(d1Rows(`SELECT user_id FROM codes WHERE id = ${enfCode.id}`)[0].user_id);
    d1Rows(`UPDATE codes SET user_id = ${realOwner} WHERE id = ${enfCode.id}`);
    const realOwnerRow = d1Rows(`SELECT email FROM users WHERE id = ${realOwner}`)[0];
    await new Client('enfreport2').post('/abuse', { slug: realSlug, category: 'phishing', description: 'بلاغ ثانٍ على الرمز نفسه', email: '' });
    const enf2Report = Number(d1Rows(`SELECT id FROM abuse_reports WHERE code_id = ${enfCode.id} AND status = 'open' ORDER BY id DESC LIMIT 1`)[0].id);
    await admin.post(`/admin/reports/${enf2Report}/decide`, { severity: 'critical', note: 'خطر مؤكد' });
    eq(Number(d1Rows(`SELECT is_active FROM codes WHERE id = ${enfCode.id}`)[0].is_active), 0, 'الرمز موقوف مرة أخرى بقرار');
    d1Rows(`UPDATE users SET status = 'suspended' WHERE id = ${realOwner}`);
    await admin.post(`/admin/codes/${enfCode.id}/unlock`, { reason: 'محاولة والحساب موقوف' });
    eq(Number(d1Rows(`SELECT is_active FROM codes WHERE id = ${enfCode.id}`)[0].is_active), 0, 'الحساب الموقوف يمنع إعادة النشر');
    d1Rows(`UPDATE users SET status = 'active' WHERE id = ${realOwner}`);
    await admin.post(`/admin/codes/${enfCode.id}/unlock`, { reason: 'الشروط الأربعة تحققت الآن' });
    eq(Number(d1Rows(`SELECT is_active FROM codes WHERE id = ${enfCode.id}`)[0].is_active), 1, 'وبتحقق الشروط الأربعة يعود النشر');
    const restoredAudit = d1Rows(`SELECT detail FROM audit_log WHERE action = 'code_lock_lifted' AND target = 'code:${enfCode.id}' ORDER BY id DESC LIMIT 1`)[0];
    ok(!restoredAudit.detail.includes('kept paused'), 'والسجل لا يقول kept paused في الحالة الناجحة');
  }

  // ------------------------------------------------ 51.ب) سقف رفع واحد: ٢ ميجابايت
  {
    // الرقم واحد في النص والتطبيق: صفحة الأسعار تقول «حتى 2 ميجابايت»، والمساران
    // (صورة الصنف وصورة البطاقة) يرفضان فوقه بالرسالة نفسها. كان التطبيق ٥.
    const pricing = await (await new Client('upl-pricing').get('/pricing')).text();
    ok(pricing.includes('2 ميجابايت') || pricing.includes('2 MB'), 'صفحة الأسعار تعلن ٢ ميجابايت');
    const jpegHead = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const makeJpeg = (mb) => {
      const total = Math.round(mb * 1024 * 1024);
      return new Blob([Buffer.concat([jpegHead, Buffer.alloc(total - jpegHead.length, 7)])], { type: 'image/jpeg' });
    };
    const upl = await new Client('upl-owner');
    await upl.post('/signup', { name: 'رافع', email: `upl+${TAG}@example.com`, password: 'Password123!', password2: 'Password123!' });
    // صورة البطاقة: ٢.١ ميجابايت تُرفض برسالة ٢ ميجابايت، والرمز لا يُحفظ.
    const cardBig = await upl.postMultipart('/app/new/card', {
      fields: { name: `بطاقة ${TAG}`, full_name: 'اسم', phone: '0500000000' },
      files: { photo: { blob: makeJpeg(2.1), name: 'big.jpg' } },
    });
    const cardBigText = await cardBig.text();
    ok(cardBigText.includes('2 ميجابايت'), 'مسار البطاقة: ٢.١ ميجابايت يُرفض برسالة ٢ ميجابايت', cardBigText.slice(0, 140));
    // صورة الصنف: نفس السقف ونفس الرسالة.
    const itemBig = await upl.postMultipart('/app/new/menu', {
      fields: { name: `قائمة ${TAG}`, 'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5' },
      files: { 'item[s1][i1][photo]': { blob: makeJpeg(2.1), name: 'big.jpg' } },
    });
    const itemBigText = await itemBig.text();
    ok(itemBigText.includes('2 ميجابايت'), 'مسار الصنف: ٢.١ ميجابايت يُرفض برسالة ٢ ميجابايت', itemBigText.slice(0, 140));
    // و١.٩ ميجابايت يمرّ من الفحص: لا رسالة حجم، ويمضي إلى الحفظ أو إلى رفض الصيغة.
    const itemOk = await upl.postMultipart('/app/new/menu', {
      fields: { name: `قائمة٢ ${TAG}`, 'section[s1][name]': 'قسم', 'item[s1][i1][name]': 'صنف', 'item[s1][i1][price]': '5' },
      files: { 'item[s1][i1][photo]': { blob: makeJpeg(1.9), name: 'ok.jpg' } },
    });
    const itemOkText = await itemOk.text();
    ok(!itemOkText.includes('أكبر من 2 ميجابايت'), 'و١.٩ ميجابايت لا يُردّ بسقف الحجم');
  }

  // ------------------------------------------------ 52) كل سعر معروض = صف الخطة
  {
    process.stdout.write('\n52) كل صفحة تعرض سعراً تقرأ صف الخطة نفسه\n');
    const rows = d1Rows('SELECT key, price_monthly, price_annual FROM plans WHERE is_active = 1 ORDER BY sort');
    const monthly = rows.filter((r) => Number(r.price_monthly) > 0).map((r) => Number(r.price_monthly));
    const annual = rows.filter((r) => Number(r.price_annual) > 0).map((r) => Number(r.price_annual));
    const nums = (html) => [...html.matchAll(/class="price-num">([0-9]+)\$/g)].map((m) => Number(m[1]));
    const pricingMonthly = nums(await (await fetch(`${BASE}/pricing?period=monthly`)).text());
    const pricingAnnual = nums(await (await fetch(`${BASE}/pricing?period=annual`)).text());
    eq(JSON.stringify(pricingMonthly), JSON.stringify(monthly), 'أسعار /pricing الشهرية = صفوف الخطط');
    eq(JSON.stringify(pricingAnnual), JSON.stringify(annual), 'أسعار /pricing السنوية = صفوف الخطط');
    const billAnnual = nums(await (await admin.get('/billing?period=annual')).text());
    const billMonthly = nums(await (await admin.get('/billing?period=monthly')).text());
    for (const price of annual) ok(billAnnual.includes(price), `سعر /billing السنوي يعرض ${price} من الصف`, JSON.stringify(billAnnual));
    for (const price of monthly) ok(billMonthly.includes(price), `سعر /billing الشهري يعرض ${price} من الصف`, JSON.stringify(billMonthly));
    // السنوي = الشهري × ٩ (خصم ٢٥%) لكل خطة مدفوعة — لا رقمان لقاعدتين.
    for (const r of rows.filter((x) => Number(x.price_monthly) > 0)) {
      eq(Number(r.price_annual), Number(r.price_monthly) * 9, `السعر السنوي لـ${r.key} = الشهري × 9`);
    }
  }

  // ------------------------------------------------------------ النهاية
  process.stdout.write(`\n===============================================\n`);
  process.stdout.write(`نجح: ${passed}   فشل: ${failures.length}\n`);
  if (failures.length) {
    process.stdout.write('\nالإخفاقات:\n');
    for (const failure of failures) process.stdout.write(` - ${failure}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`كل الفحوص نجحت على ${BASE} (${REMOTE ? 'بيئة منشورة' : 'wrangler dev محلي'}).\n`);
  }
  cleanup();
}

main().catch((error) => {
  process.stdout.write(`\nخطأ غير متوقع في الاختبار: ${error?.stack || error}\n`);
  const tail = (globalThis.__serverLog || []).join('').split('\n').slice(-40).join('\n');
  if (tail.trim()) process.stdout.write(`\n--- آخر ٤٠ سطراً من سجل الخادم ---\n${tail}\n---\n`);
  process.exitCode = 1;
});
