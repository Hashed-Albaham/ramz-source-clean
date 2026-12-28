// اختبار شامل يعمل على وقت التشغيل الحقيقي: wrangler dev مع D1 و KV و R2 محلياً.
//
// التشغيل: npm test
// يشغّل الخادم المحلي بنفسه، يطبّق الترحيلات، ثم يمر على كل مسار ويقارن الناتج.
// لا يعتمد على أي mock: الطلبات HTTP حقيقية، والبيانات تُكتب في D1 المحلي فعلاً.

import { spawn, execSync } from 'node:child_process';
import { rmSync, readFileSync, writeFileSync } from 'node:fs';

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
import { PNG } from 'pngjs';
import { createHash } from 'node:crypto';

const PORT = Number(process.env.TEST_PORT || 8791);
// TEST_BASE يشغّل نفس الفحوص على عنوان منشور بدل الخادم المحلي.
const REMOTE = process.env.TEST_BASE ? process.env.TEST_BASE.replace(/\/$/, '') : null;
const BASE = REMOTE || `http://127.0.0.1:${PORT}`;
const ROOT = new URL('..', import.meta.url).pathname;

// بصمة لكل تشغيل: كل بريد وكل اسم رمز يحملها، فالتشغيل لا يصطدم بتشغيل سابق
// ولا ببيانات حقيقية، والفحوص تقرأ ما أنشأته هي فقط.
const TAG = process.env.TEST_TAG || Date.now().toString(36);
const PUBLIC = process.env.TEST_PUBLIC_BASE || 'https://ramz.page';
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

function eq(actual, expected, label) {
  ok(actual === expected, label, actual === expected ? '' : `توقّع ${JSON.stringify(expected)} وحصل ${JSON.stringify(actual)}`);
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
    const init = { method, redirect: 'manual', headers: { cookie: this.cookieHeader(), ...headers } };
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
    const response = await fetch(BASE + path, init);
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

// ---------------------------------------------------------------- التشغيل

function startServer() {
  // حالة D1 المحلية تبقى بين التشغيلات، فنبدأ من قاعدة نظيفة في كل اختبار.
  rmSync(`${ROOT}.wrangler/state`, { recursive: true, force: true });
  // الإشراف يُمنح بالبريد المعلن، فالاختبار يعلن بريد حساب الإدارة الذي يستخدمه.
  writeFileSync(`${ROOT}.dev.vars`, `ADMIN_EMAIL=${OWNER_EMAIL}\n`);
  process.stdout.write('تطبيق ترحيلات D1 المحلية...\n');
  execSync('npx wrangler d1 migrations apply DB --local', { cwd: ROOT, stdio: 'pipe' });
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
  return { child, log };
}

async function waitForServer(log, timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${BASE}/healthz`, { redirect: 'manual' });
      // التطوير المحلي على http يُحوَّل إلى https بقاعدة أمنية مقصودة (301)،
      // فجاهزية الخادم تُقاس بوجود رد لا بكونه 200.
      if (response.ok || response.status === 301) return true;
    } catch {
      // لم يجهز بعد
    }
    await sleep(700);
  }
  process.stdout.write(`\n--- سجل wrangler ---\n${log.join('')}\n---\n`);
  return false;
}

// تنفيذ SQL على القاعدة التي يخدمها الخادم المحلي، وإرجاع الصفوف.
function d1Rows(sql) {
  const parts = ['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json'];
  // سطر واحد: السطر الجديد يمر عبر الصدفة كـ \n حرفياً فيكسر SQL.
  parts.push('--command', sql.replace(/\s+/g, ' ').trim());
  const out = execSync(parts.map((part) => JSON.stringify(part)).join(' '), {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: process.env,
  });
  const start = out.indexOf('[');
  if (start === -1) throw new Error(`d1 output not JSON: ${out.slice(0, 200)}`);
  return JSON.parse(out.slice(start))[0]?.results ?? [];
}

async function main() {
  let cleanup = () => {};
  if (REMOTE) {
    process.stdout.write(`تشغيل الفحوص على عنوان منشور: ${BASE}\n`);
    const probe = await fetch(`${BASE}/healthz`, { redirect: 'manual' }).catch(() => null);
    if (!probe || !(probe.ok || probe.status === 301)) {
      process.stdout.write('✗ العنوان المنشور لا يستجيب.\n');
      process.exitCode = 1;
      return;
    }
  } else {
    const { child, log } = startServer();
    cleanup = () => { try { child.kill('SIGTERM'); } catch { /* */ } };
    process.on('exit', cleanup);

    const ready = await waitForServer(log);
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
  ok(homeHtml.includes('menu-section') === false, 'الصفحة الرئيسية لا تحوي قائمة مطعم');
  ok(homeHtml.includes('قائمة أصناف') && homeHtml.includes('شبكة واي فاي'), 'أسماء الأنواع مكتوبة في HTML خام');
  ok(!homeHtml.includes('<script src="http'), 'لا سكربتات خارجية');

  const robots = await (await admin.get('/robots.txt')).text();
  ok(robots.includes('Sitemap:') && robots.includes('Disallow: /admin'), 'robots.txt يحوي Sitemap ومنع الإدارة');

  const sitemap = await (await admin.get('/sitemap.xml')).text();
  ok(sitemap.includes('<urlset') && sitemap.includes('/pricing'), 'sitemap.xml يحوي الصفحات العامة');

  const llms = await (await admin.get('/llms.txt')).text();
  ok(llms.includes('# رمز') && llms.includes('/pricing'), 'llms.txt يحوي التعريف والصفحات');

  const health = await (await admin.get('/healthz')).json();
  ok(health.ok === true, 'healthz يعمل');

  const demo = await admin.get('/qr-demo.png');
  const demoQr = decodeQr(await demo.arrayBuffer());
  // الرمز الظاهر في الصفحة الرئيسية يقود إلى بطاقة العرض المنشورة إن وُجدت في
  // هذه البيئة، وإلى الصفحة الرئيسية إن لم توجد: لا رابط ميت في الحالتين.
  ok([`${PUBLIC}/r/demomenu`, `${PUBLIC}/`].includes(demoQr),
    'رمز الصفحة الرئيسية يفك إلى بطاقة العرض أو إلى الصفحة الرئيسية', demoQr);

  const pricing = await admin.get('/pricing');
  ok((await pricing.text()).includes('مقارنة تفصيلية'), 'صفحة الأسعار تعمل');

  // ------------------------------------------------------------ التسجيل والدخول
  section('2) التسجيل والدخول والجلسة');

  const signup = await admin.post('/signup', {
    name: 'حاشد', email: OWNER_EMAIL, password: 'SuperSecret123', password2: 'SuperSecret123',
  });
  eq(signup.status, 303, 'التسجيل يعيد 303');
  ok((signup.headers.get('location') || '').startsWith('/app'), 'التسجيل يقود إلى لوحة التحكم');
  // الكوكي صار __Host-sid بقرار أمني (بادئة __Host تمنع التزوير عبر نطاق فرعي)،
  // والفحص يقبل الاسمين بدل أن يفرض الاسم القديم.
  ok(admin.jar.has('__Host-sid') || admin.jar.has('sid'), 'كوكي الجلسة أُنشئ');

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
  eq(denied.headers.get('location'), '/login?e=invalid_credentials', 'غير المسجل يُحوَّل إلى الدخول');

  // ------------------------------------------------------------ إنشاء الرموز
  section('3) إنشاء الأنواع الستة');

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
  const linkSlug = extract(linkHtml, /\/r\/([a-z0-9]{4,32})/);
  ok(Boolean(linkSlug), 'الرابط القصير ظاهر في الصفحة');

  const linkPng = await admin.get(`/app/codes/${link.id}/qr.png?download=1`);
  // التنزيل يحوّل إلى SVG بالمقاس المطلوب: ملف PNG المربّع بلا شريط لا يُسلَّم.
  eq(linkPng.status, 303, 'تنزيل PNG يحوّل إلى ملف صحيح');
  const downloadTarget = linkPng.headers.get('location') || '';
  ok(downloadTarget.includes('/qr.svg?size='), 'إلى SVG بالمقاس', downloadTarget);
  const downloadFile = await admin.get(downloadTarget);
  eq(downloadFile.status, 200, 'وملف التنزيل يصل');
  ok(/attachment/.test(downloadFile.headers.get('content-disposition') || ''), 'ويُسلَّم كمرفق');
  const downloadText = await downloadFile.text();
  ok(downloadText.startsWith('<?xml'), 'ملف SVG صحيح التوقيع');
  const downloadSize = (downloadTarget.match(/size=(\d+)/) || [])[1];
  ok(downloadText.includes(`width="${downloadSize}"`), `وبعرض ${downloadSize} بكسل فعلاً`);

  const linkSvg = await admin.get(`/app/codes/${link.id}/qr.svg`);
  ok((await linkSvg.text()).startsWith('<?xml'), 'تنزيل SVG يعيد ملف SVG');

  // قائمة طعام مع صورة مرفوعة إلى R2
  const photoBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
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
  const menuSlug = extract(menuHtml, /\/r\/([a-z0-9]{4,32})/);
  const menuPreview = await (await new Client('menu-preview').get(`/p/${menuSlug}`)).text();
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
  const upgraded = await (await admin.get('/app')).text();
  ok(upgraded.includes('/ 100'), 'حد الرموز أصبح ١٠٠');

  // ------------------------------------------------------------ المسحات
  section('5) الرابط القصير يسجّل المسحة ويحوّل');

  const scan1 = await new Client('visitor1').get(`/r/${linkSlug}`);
  eq(scan1.status, 302, 'الرابط القصير يعيد 302 (صفحة التحذير متوقفة افتراضياً)');
  eq(scan1.headers.get('location'), 'https://example.com/landing', 'التحويل إلى الوجهة الصحيحة');
  await new Client('visitor2').get(`/r/${linkSlug}`);
  await new Client('visitor3').get(`/r/${linkSlug}`);

  const afterScans = await (await admin.get(`/app/codes/${link.id}`)).text();
  ok(afterScans.includes('إجمالي المسحات'), 'صفحة الرمز تعرض عدّاد المسحات');
  ok(/class="stat-value">3</.test(afterScans), 'العدّاد وصل إلى ٣ مسحات', afterScans.match(/class="stat-value">\d+/g)?.join(','));

  const menuEntry = await new Client('visitor4').get(`/r/${menuSlug}`);
  eq(menuEntry.status, 302, 'رابط القائمة يعيد 302 إلى صفحتها');
  eq(menuEntry.headers.get('location'), `/p/${menuSlug}`, 'التحويل إلى صفحة القائمة المستضافة');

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
  const wifiSlug = extract(wifiHtml, /\/r\/([a-z0-9]{4,32})/);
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
  const vcardSlug = extract(vcardHtml, /\/r\/([a-z0-9]{4,32})/);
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
  eq(wifiEntry.status, 302, 'رابط الواي فاي يحوّل إلى صفحته');
  const wifiPage = await (await new Client('visitor12').get(`/p/${wifiSlug}`)).text();
  ok(wifiPage.includes('Cafe-Guest') && wifiPage.includes('latte2026'), 'صفحة الواي فاي تعرض البيانات');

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
  const secondSlug = extract(secondHtml, /\/r\/([a-z0-9]{4,32})/);

  const usersPage = await (await admin.get(`/admin/users?q=${TAG}`)).text();
  ok(usersPage.includes(SECOND_EMAIL), 'الإدارة ترى المستخدم الثاني');
  // الصفوف مرتبة بالأحدث أولاً، فأول معرّف في الصفحة هو المستخدم الثاني.
  const targetId = extract(usersPage, /\/admin\/users\/(\d+)\/plan/);
  ok(Boolean(targetId), 'معرّف المستخدم الثاني متاح من صفحة الإدارة');

  const suspend = await admin.post(`/admin/users/${targetId}/status`, { action: 'suspend' });
  eq(suspend.status, 303, 'إيقاف الحساب يعمل');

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

  // ------------------------------------------------------------ الترقية
  section('9) طلب الترقية وتفعيلها');

  const requestPage = await second.get('/billing/upgrade');
  eq(requestPage.status, 200, 'صفحة الترقية تعمل');
  const requestPost = await second.post('/billing/request', { note: 'سأدفع تحويلاً' });
  eq(requestPost.status, 303, 'إرسال طلب الترقية');
  const requestsPage = await (await admin.get('/admin/requests')).text();
  ok(requestsPage.includes(SECOND_EMAIL), 'الطلب ظاهر في الإدارة');
  const requestId = extract(requestsPage, /\/admin\/requests\/(\d+)\/approve/);
  const approve = await admin.post(`/admin/requests/${requestId}/approve`, {});
  eq(approve.status, 303, 'الموافقة على الطلب');
  const secondBilling = await (await second.get('/billing')).text();
  ok(secondBilling.includes('الاحترافية'), 'خطة المستخدم الثاني أصبحت الاحترافية');

  // ------------------------------------------------------------ كلمة المرور
  section('10) إعادة تعيين كلمة المرور والخروج');

  const forgot = await second.post('/forgot', { email: SECOND_EMAIL });
  eq(forgot.status, 303, 'طلب إعادة التعيين');
  // الرابط لا يُحفظ في أي سجل دائم بعد اليوم: لا صفحة المشغّل ولا صفوف القاعدة.
  const outbox = await (await admin.get('/admin/outbox')).text();
  ok(!/\/reset\//.test(outbox), 'صندوق البريد لا يعرض رابط إعادة تعيين');
  const leakedRows = d1Rows("SELECT COUNT(*) AS n FROM outbox WHERE body LIKE '%/reset/%'")[0].n;
  eq(leakedRows, 0, 'ولا صف واحد في صندوق البريد يحمل الرابط');
  // رابط معروف نضعه بأنفسنا: لا يُقرأ رابط حقيقي من أي مكان.
  const resetToken = 'upstreamresettoken0123456789';
  const knownResetHash = createHash('sha256').update(resetToken).digest('hex');
  d1Rows(`INSERT INTO password_resets (token_hash, user_id, created_at, expires_at)
    SELECT '${knownResetHash}', id, '${new Date().toISOString()}', '${new Date(Date.now() + 3600 * 1000).toISOString()}'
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
  ok(!termsHtml.includes('class="placeholder"') && !termsHtml.includes('يُملأ'), 'لا خانة ناقصة ظاهرة في الشروط');
  ok(!/LLC|Inc\.|Ltd\.|رقم السجل التجاري: \d/.test(termsHtml), 'لا كيان ولا سجل تجاري مخترع');
  ok(termsHtml.includes('abuse@ramz.page'), 'بريد البلاغات الظاهر هو العنوان الحقيقي');
  const enTerms = await (await new Client('enlegal').get('/en/terms')).text();
  ok(enTerms.includes('Terms of use') && enTerms.includes('dir="ltr"'), 'الشروط تُعرض بالإنجليزية على /en/');
  const enPrivacy = await (await new Client('enlegal2').get('/en/privacy')).text();
  ok(enPrivacy.includes('Signing in with Google'), 'سياسة الخصوصية الإنجليزية تشرح الدخول بجوجل');
  ok(enPrivacy.includes('This policy explains what Ramz collects'), 'نص سياسة الخصوصية الإنجليزي مكتوب بالإنجليزية');

  // المشغّل كما أعطاه صاحب الخدمة: الاسم والصفة والبلد، بلا اسم شخصي ولا سجل تجاري.
  // الحكم: صياغة المشغّل المعتمدة في شجرتنا هي المرجع، والفحص يقيس المعنى لا حرف الجملة.
  ok(termsHtml.includes('رمز') && termsHtml.includes('مطوّر مستقل') && termsHtml.includes('اليمن'), 'جملة المشغّل العربية كاملة في الشروط');
  ok(enTerms.includes('Ramz') && enTerms.includes('independent developer') && enTerms.includes('Yemen'), 'جملة المشغّل الإنجليزية كاملة في الشروط');
  ok(!termsHtml.includes('hashed') && !enTerms.includes('Hashed'), 'لا اسم شخصي في الوثائق');
  ok(!/Cloudflare|D1|\bR2\b/.test(termsHtml) && !/Cloudflare|D1|\bR2\b/.test(enTerms), 'لا أسماء منتجات في صفحة الشروط');
  ok(enTerms.includes('third-party infrastructure and hosting providers'), 'الإفصاح عن المزوّدين بصيغة الفئات لا أسماء المنتجات');
  const enPrivacyProcessors = await (await new Client('enproc').get('/en/privacy')).text();
  ok(enPrivacyProcessors.includes('The hosting and network provider') && enPrivacyProcessors.includes('The database provider'), 'الخصوصية تسمّي فئات المعالجين وما يعالجه كل منها');
  ok(!/Cloudflare|D1|\bR2\b/.test(enPrivacyProcessors), 'لا أسماء منتجات في سياسة الخصوصية');

  // مبدّل اللغة يظهر على اللوحات المكتملة وحدها، واللوحة غير المكتملة تُخدم بالعربية.
  const bilingualShell = await (await new Client('switcher').get('/terms')).text();
  ok(bilingualShell.includes('class="lang-switch"'), 'مبدّل اللغة ظاهر على لوحة مكتملة');
  // لوحة الدخول صارت مكتملة باللغتين، فالمثال على لوحة لم تكتمل بعد: /account.
  const enLogin = await new Client('enlogin').get('/en/login');
  eq(enLogin.status, 200, 'صفحة الدخول تُخدم بالإنجليزية على /en/login');
  const enLoginHtml = await enLogin.text();
  ok(enLoginHtml.includes('Sign in') && enLoginHtml.includes('dir="ltr"'), 'نص صفحة الدخول إنجليزي');
  ok(enLoginHtml.includes('class="lang-switch"'), 'مبدّل اللغة على صفحة الدخول الإنجليزية');
  const arLogin = await (await new Client('arlogin').get('/login')).text();
  ok(arLogin.includes('تسجيل الدخول') && arLogin.includes('dir="rtl"'), 'صفحة الدخول عربية على الجذر');
  ok(!arLogin.includes('Sign in'), 'لا نص إنجليزي في صفحة الدخول العربية');

  // لوحة الإدارة صارت مكتملة باللغتين، فالحكم الجديد: تُخدم بالإنجليزية على
  // /en/admin وبالعربية على /admin، والزائر غير المسجّل يُحوَّل إلى دخول باللغة
  // التي طلبها لا إلى العربية.
  const arAdmin = await admin.get('/admin');
  const arAdminHtml = await arAdmin.text();
  eq(arAdmin.status, 200, 'لوحة الإدارة العربية تُخدم على /admin');
  ok(arAdminHtml.includes('lang="ar"') && arAdminHtml.includes('dir="rtl"'), 'لوحة الإدارة العربية بالعربية');
  const enAdmin = await admin.get('/en/admin');
  const enAdminHtml = await enAdmin.text();
  eq(enAdmin.status, 200, 'لوحة الإدارة الإنجليزية تُخدم على /en/admin');
  ok(enAdminHtml.includes('lang="en"') && enAdminHtml.includes('dir="ltr"'), 'لوحة الإدارة الإنجليزية بالإنجليزية');
  ok(enAdminHtml.includes('class="lang-switch"'), 'مبدّل اللغة على لوحة مكتملة باللغتين');
  const anonAr = await new Client('anonadmin').get('/admin');
  eq(anonAr.status, 303, 'زائر غير مسجّل على /admin يُحوَّل');
  eq(new URL(anonAr.headers.get('location') || '/x', 'http://x').pathname, '/login', 'التحويل إلى دخول عربي من /admin');
  const anonEn = await new Client('anonadmin2').get('/en/admin');
  eq(anonEn.status, 303, 'زائر غير مسجّل على /en/admin يُحوَّل');
  eq(new URL(anonEn.headers.get('location') || '/x', 'http://x').pathname, '/en/login', 'التحويل إلى دخول إنجليزي من /en/admin');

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

  section('15) صفحة التحذير خلف مفتاح: متوقفة افتراضياً وتُفعَّل بقرار المالك');

  const fresh = await createCode(admin, 'link', { name: 'رابط جديد', destination: 'https://fresh.example/start' });
  ok(fresh.id > 0, 'رمز جديد على مضيف جديد');
  const freshHtml = await (await admin.get(`/app/codes/${fresh.id}`)).text();
  const freshSlug = extract(freshHtml, /\/r\/([a-z0-9]{4,32})/);

  const offVisit = await new Client('offvisit').get(`/r/${freshSlug}`);
  eq(offVisit.status, 302, 'المفتاح متوقف افتراضياً: تحويل مباشر');

  const switchOn = await admin.post('/admin/protection', { interstitial: 'on' });
  eq(switchOn.status, 303, 'تفعيل صفحة التحذير من الإدارة');
  const onVisit = new Client('onvisit');
  const warned = await onVisit.get(`/r/${freshSlug}`);
  eq(warned.status, 200, 'المفتاح مفعّل: صفحة تحذير قبل التحويل');
  const warnedHtml = await warned.text();
  ok(warnedHtml.includes('fresh.example'), 'صفحة التحذير تسمّي المضيف الحقيقي');
  ok(warnedHtml.includes('name="csrf"'), 'صفحة التحذير تحمل توكن النموذج');
  const skipTry = await new Client('skiptry').get(`/r/${freshSlug}?continue=1&skip=1`);
  eq(skipTry.status, 200, 'معامل في العنوان لا يتجاوز صفحة التحذير');
  const go = await onVisit.post(`/r/${freshSlug}/continue`, {});
  eq(go.status, 302, 'ضغطة المتابعة تحوّل');
  eq(go.headers.get('location'), 'https://fresh.example/start', 'إلى الوجهة الصحيحة');

  const twin = await createCode(admin, 'link', { name: 'رابط توأم', destination: 'https://fresh.example/two' });
  ok(twin.id > 0, 'رمز ثانٍ على المضيف نفسه');
  const twinSlug = extract(await (await admin.get(`/app/codes/${twin.id}`)).text(), /\/r\/([a-z0-9]{4,32})/);
  const twinWarn = await new Client('twinwarn').get(`/r/${twinSlug}`);
  eq(twinWarn.status, 200, 'رمز حديث على مضيف مألوف: التحذير يظهر لأن الرمز حديث');

  if (!REMOTE) {
    // نُقدّم عمر الرمز الأول ليتجاوز سبعة أيام: صار قديماً ومضيفه مألوف، فلا تحذير.
    execSync(
      `npx wrangler d1 execute DB --local --command "UPDATE codes SET created_at = '2026-11-01T00:00:00Z' WHERE slug = '${freshSlug}'"`,
      { cwd: ROOT, stdio: 'pipe' },
    );
    const established = await new Client('established').get(`/r/${freshSlug}`);
    eq(established.status, 302, 'رمز قديم على مضيف مألوف: تحويل مباشر والمفتاح مفعّل');
    eq(established.headers.get('location'), 'https://fresh.example/start', 'التحويل إلى وجهته الصحيحة');
  }

  const switchOff = await admin.post('/admin/protection', { interstitial: 'off' });
  eq(switchOff.status, 303, 'إيقاف صفحة التحذير من الإدارة');
  const backOff = await new Client('backoff').get(`/r/${twinSlug}`);
  eq(backOff.status, 302, 'بعد الإيقاف: تحويل مباشر لرمز كان يعرض التحذير');

  section('16) الإيقاف من طابور البلاغات يعيد 410');

  const preDisable = await new Client('predisable').get(`/r/${linkSlug}`);
  ok(preDisable.status === 200 || preDisable.status === 302, 'الرابط يعمل قبل الإيقاف');
  const openQueue = await (await admin.get('/admin/reports')).text();
  const disableAction = extract(openQueue, /\/admin\/reports\/(\d+)\/disable/);
  ok(Boolean(disableAction), 'زر الإيقاف متاح في الطابور');
  const disableRes = await admin.post(`/admin/reports/${disableAction}/disable`, {});
  eq(disableRes.status, 303, 'إيقاف الرمز من الطابور يعمل');
  eq((await new Client('afterdisable').get(`/r/${linkSlug}`)).status, 410, 'الرابط القصير يعيد 410 بعد الإيقاف');
  eq((await new Client('afterdisablep').get(`/p/${linkSlug}`)).status, 410, 'الصفحة المستضافة تعيد 410 بعد الإيقاف');

  const dismissAction = extract(openQueue, /\/admin\/reports\/(\d+)\/dismiss/);
  const dismissNoNote = await admin.post(`/admin/reports/${dismissAction}/dismiss`, {});
  ok((dismissNoNote.headers.get('location') || '').includes('e=report_note_required'), 'الرفض بلا سبب مرفوض');
  const dismissOk = await admin.post(`/admin/reports/${dismissAction}/dismiss`, { note: 'الرابط ليس على منصتنا' });
  eq(dismissOk.status, 303, 'الرفض مع سبب يعمل');
  const closedQueue = await (await admin.get('/admin/reports')).text();
  ok(closedQueue.includes('مرفوض') && closedQueue.includes('ليس على منصتنا'), 'البلاغ المرفوض ظاهر بسبب الرفض');

  // إيقاف الحساب: قرار المالك من الطابور، لا أثر تلقائي من البلاغ.
  const secondReport = await new Client('secondreport').post('/abuse', {
    slug: secondSlug, category: 'fraud', description: 'صفحة دفع مزيفة', email: '',
  });
  eq(secondReport.status, 303, 'بلاغ عن رمز المستخدم الثاني');
  const queue2 = await (await admin.get('/admin/reports')).text();
  const suspendAction = extract(queue2, /\/admin\/reports\/(\d+)\/suspend/);
  ok(Boolean(suspendAction), 'زر إيقاف الحساب متاح في الطابور');
  const preUserStatus = await new Client('preuserstatus').get(`/r/${secondSlug}`);
  ok(preUserStatus.status === 302 || preUserStatus.status === 200, 'رمز المستخدم الثاني يعمل قبل إيقاف حسابه');
  const suspendRes = await admin.post(`/admin/reports/${suspendAction}/suspend`, {});
  eq(suspendRes.status, 303, 'إيقاف الحساب من الطابور يعمل');
  eq((await new Client('postuserstatus').get(`/r/${secondSlug}`)).status, 410, 'رمز الحساب الموقوف يعيد 410');
  const reactivate = await admin.post(`/admin/users/${targetId}/status`, { action: 'activate' });
  eq(reactivate.status, 303, 'إعادة تنشيط الحساب من الإدارة');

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
  process.exitCode = 1;
});
