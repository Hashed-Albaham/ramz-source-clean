// اختبار المصادقة الجديدة: دخول جوجل، والتحقق بالبريد.
//
// يعمل على wrangler dev محلياً مع D1 و KV حقيقية، ومزوّد جوجل وهمي يوقّع
// رموز ID حقيقية بمفتاح RSA محلي. هذا يختبر جانبنا من التدفّق كاملاً:
// الحالة، PKCE، تبادل الرمز، والتحقق من التوقيع والمطالبات.
//
// التشغيل: node test/auth.mjs
//
// ملاحظة: كتابة .dev.vars هنا تُعيد كتابة الملف (وهو مستثنى من git).
// الاختبار يعدّل صفوف rate_limits و email_codes في D1 المحلية عمداً،
// ليثير التبريد والانتهاء دون انتظار دقائق.

import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { generateKeyPairSync, createSign, createHash } from 'node:crypto';
import { rmSync, writeFileSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = new URL('..', import.meta.url).pathname;
const PORT = Number(process.env.AUTH_TEST_PORT || 8792);
const IDP_PORT = Number(process.env.AUTH_IDP_PORT || 8899);
const WBIN = `${ROOT}node_modules/.bin/wrangler`;
const BASE = `http://127.0.0.1:${PORT}`;
const IDP = `http://127.0.0.1:${IDP_PORT}`;
const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const CLIENT_SECRET = 'test-client-secret-do-not-log';
const ADMIN_EMAIL = 'gadmin@example.com';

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

// ---------------------------------------------------------------- مزوّد جوجل الوهمي

const mainKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KID = 'test-kid-1';
const mainJwk = mainKey.publicKey.export({ format: 'jwk' });

function b64u(input) {
  return Buffer.from(input).toString('base64url');
}

function signJwt(claims, { key = mainKey.privateKey, kid = KID } = {}) {
  const header = b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const payload = b64u(JSON.stringify(claims));
  const data = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(data);
  const signature = signer.sign(key);
  return `${data}.${b64u(signature)}`;
}

// الحالة التي يتحكم بها الاختبار: من هو المستخدم الذي سيُعيده المزوّد، وأي خلل مطلوب.
let identity = { email: 'g1@example.com', sub: 'sub-g1', name: 'مستخدم جوجل', variant: '' };
const issuedCodes = new Map();
let idp;

function startIdp() {
  return new Promise((resolve) => {
    idp = createServer(async (req, res) => {
      const url = new URL(req.url, IDP);
      const json = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(payload));
      };

      if (url.pathname === '/certs') {
        return json(200, { keys: [{ ...mainJwk, kid: KID, alg: 'RS256', use: 'sig' }] });
      }

      if (url.pathname === '/control') {
        let body = '';
        for await (const chunk of req) body += chunk;
        identity = { ...identity, ...JSON.parse(body || '{}') };
        return json(200, { ok: true });
      }

      if (url.pathname === '/authorize') {
        const code = `code-${Math.random().toString(36).slice(2, 12)}`;
        issuedCodes.set(code, {
          challenge: url.searchParams.get('code_challenge') || '',
          nonce: url.searchParams.get('nonce') || '',
          redirectUri: url.searchParams.get('redirect_uri') || '',
          clientId: url.searchParams.get('client_id') || '',
          scope: url.searchParams.get('scope') || '',
          used: false,
        });
        const target = new URL(url.searchParams.get('redirect_uri'));
        target.searchParams.set('code', code);
        target.searchParams.set('state', url.searchParams.get('state') || '');
        res.writeHead(302, { location: target.toString() });
        return res.end();
      }

      if (url.pathname === '/token' && req.method === 'POST') {
        let body = '';
        for await (const chunk of req) body += chunk;
        const form = new URLSearchParams(body);
        const record = issuedCodes.get(form.get('code'));
        if (!record || record.used) return json(400, { error: 'invalid_grant' });
        if (form.get('client_secret') !== CLIENT_SECRET) return json(401, { error: 'invalid_client' });
        if (form.get('client_id') !== record.clientId) return json(400, { error: 'invalid_client' });
        if (form.get('redirect_uri') !== record.redirectUri) return json(400, { error: 'redirect_uri_mismatch' });

        // PKCE: التحدّي يجب أن يطابق verifier المُرسل.
        const challenge = createHash('sha256').update(String(form.get('code_verifier') || '')).digest('base64url');
        if (!record.challenge || challenge !== record.challenge) return json(400, { error: 'invalid_grant', error_description: 'pkce' });
        record.used = true;

        const now = Math.floor(Date.now() / 1000);
        const claims = {
          iss: 'https://accounts.google.com',
          aud: CLIENT_ID,
          sub: identity.sub,
          email: identity.email,
          email_verified: true,
          name: identity.name,
          iat: now,
          exp: now + 3600,
          nonce: record.nonce,
        };

        let token;
        switch (identity.variant) {
          case 'bad_signature': token = signJwt(claims, { key: otherKey.privateKey }); break;
          case 'unknown_kid': token = signJwt(claims, { kid: 'nope' }); break;
          case 'wrong_audience': token = signJwt({ ...claims, aud: 'someone-else' }); break;
          case 'expired': token = signJwt({ ...claims, exp: now - 3600 }); break;
          case 'bad_issuer': token = signJwt({ ...claims, iss: 'https://evil.example' }); break;
          case 'unverified_email': token = signJwt({ ...claims, email_verified: false }); break;
          case 'wrong_nonce': token = signJwt({ ...claims, nonce: 'nope' }); break;
          default: token = signJwt(claims);
        }
        return json(200, { id_token: token, access_token: 'test-access-token', token_type: 'Bearer', expires_in: 3600 });
      }

      return json(404, { error: 'not_found' });
    });
    idp.listen(IDP_PORT, '127.0.0.1', () => resolve());
  });
}

// ---------------------------------------------------------------- D1 المحلية

function d1(sql) {
  const result = spawnSync(WBIN, ['d1', 'execute', 'DB', '--local', '--json', '--command', sql], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const out = `${result.stdout || ''}`;
  const start = out.indexOf('[');
  if (start === -1) return null;
  try {
    const parsed = JSON.parse(out.slice(start));
    return parsed?.[0]?.results ?? null;
  } catch {
    return null;
  }
}

function one(sql) {
  const rows = d1(sql);
  return rows && rows.length ? rows[0] : null;
}

function clearRateLimits(prefix) {
  d1(`DELETE FROM rate_limits WHERE key LIKE '${prefix}%'`);
}

// ---------------------------------------------------------------- العميل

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

  async request(path, { method = 'GET', form = null, headers = {} } = {}) {
    if (method === 'POST' && !this.jar.has('csrf')) {
      const prime = await fetch(`${BASE}/`, { redirect: 'manual' });
      this.store(prime);
      await prime.text();
    }
    if (form && !form.csrf) form.csrf = this.csrf;
    const init = { method, redirect: 'manual', headers: { cookie: this.cookieHeader(), ...headers } };
    if (form) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(form)) params.append(key, value);
      init.body = params.toString();
      init.headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    const response = await fetch(BASE + path, init);
    this.store(response);
    return response;
  }

  get(path) { return this.request(path); }
  post(path, form) { return this.request(path, { method: 'POST', form: { ...form } }); }
}

// ---------------------------------------------------------------- تشغيل العامل

let worker = null;
let logText = '';

function writeDevVars(lines) {
  writeFileSync(`${ROOT}.dev.vars`, `${lines.join('\n')}\n`);
}

function startWorker(vars) {
  writeDevVars(vars);
  const child = spawn(WBIN, ['dev', '--local', '--ip', '127.0.0.1', '--port', String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  logText = '';
  child.stdout.on('data', (chunk) => { logText += chunk.toString(); });
  child.stderr.on('data', (chunk) => { logText += chunk.toString(); });
  worker = child;
  return child;
}

async function stopWorker() {
  if (!worker) return;
  try { worker.kill('SIGTERM'); } catch { /* */ }
  await sleep(1200);
  worker = null;
}

async function waitDown(timeoutMs = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      await fetch(`${BASE}/healthz`);
    } catch {
      return true;
    }
    await sleep(400);
  }
  return false;
}

async function waitReady(timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${BASE}/healthz`);
      if (response.ok) return true;
    } catch { /* not yet */ }
    await sleep(600);
  }
  return false;
}

// الكود يصل في ناقل dev إلى سجل العامل؛ نقرأ آخر كود أُرسل لكل بريد.
function scanCode(email) {
  const pattern = /\[mail:console\] to=(\S+) subject=([^\n]*)/g;
  let match;
  let code = null;
  while ((match = pattern.exec(logText)) !== null) {
    if (match[1] !== email) continue;
    const digits = /([0-9]{6})/.exec(match[2]);
    if (digits) code = digits[1];
  }
  return code;
}

// مخرجات العملية تصل عبر أنبوب غير متزامن، فقد يتأخر السطر لحظة بعد انتهاء
// الطلب؛ لذلك ننتظر الكود بدل قراءته مرة واحدة.
async function codeFor(email, { notValue = null, timeoutMs = 5000 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = scanCode(email);
    if (found && found !== notValue) return found;
    await sleep(100);
  }
  return scanCode(email);
}

function countMailLines() {
  return (logText.match(/\[mail:console\]/g) || []).length;
}

// تدفّق جوجل كما يفعله المتصفح: ابدأ، اذهب إلى المزوّد، ثم عُد إلى رد النداء.
async function setIdentity(patch) {
  // المزوّد الوهمي يعمل داخل هذه العملية؛ إعادة المحاولة تمتصّ تعثّراً عابراً
  // في مقبس محلي بدل أن تُسقط الفحص كله.
  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(`${IDP}/control`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (response.ok) return;
      lastError = new Error(`control ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw new Error(`تعذر ضبط هوية المزوّد الوهمي: ${lastError?.message || lastError}`);
}

async function googleFlow(client, { variant = '', tamperState = false, codeOverride = null, identity: who = null } = {}) {
  await setIdentity({ variant, ...(who || {}) });

  const start = await client.get('/auth/google');
  const authorizeUrl = start.headers.get('location') || '';
  if (!authorizeUrl.startsWith(IDP)) {
    throw new Error(`بداية جوجل لم تُحوّل إلى المزوّد: ${start.status} ${authorizeUrl}`);
  }

  const provider = await fetch(authorizeUrl, { redirect: 'manual' });
  const callbackUrl = provider.headers.get('location') || '';
  if (!callbackUrl) return { response: null, callbackUrl: '', authorizeUrl };

  const target = new URL(callbackUrl);
  if (tamperState) target.searchParams.set('state', `${target.searchParams.get('state')}x`);
  if (codeOverride) target.searchParams.set('code', codeOverride);

  const response = await client.get(`${target.pathname}${target.search}`);
  return { response, callbackUrl, authorizeUrl };
}

// ---------------------------------------------------------------- الاختبارات

async function mainPhase() {
  process.stdout.write('تطبيق الترحيلات على D1 المحلية...\n');
  rmSync(`${ROOT}.wrangler/state`, { recursive: true, force: true });
  const migrate = spawnSync(WBIN, ['d1', 'migrations', 'apply', 'DB', '--local'], { cwd: ROOT, encoding: 'utf8' });
  if (migrate.status !== 0) {
    process.stdout.write(`${migrate.stdout}\n${migrate.stderr}\n`);
    throw new Error('فشل تطبيق الترحيلات');
  }

  startWorker([
    `ADMIN_EMAIL=${ADMIN_EMAIL}`,
    'AUTH_DEV_SEAMS=1',
    'MAIL_PROVIDER=console',
    'MAIL_FROM=رمز <dev@example.test>',
    `GOOGLE_CLIENT_ID=${CLIENT_ID}`,
    `GOOGLE_CLIENT_SECRET=${CLIENT_SECRET}`,
    `GOOGLE_AUTH_URL=${IDP}/authorize`,
    `GOOGLE_TOKEN_URL=${IDP}/token`,
    `GOOGLE_JWKS_URL=${IDP}/certs`,
  ]);
  if (!(await waitReady())) throw new Error('لم يجهز wrangler dev');

  // ------------------------------------------------------------ ١) التسجيل والتحقق
  section('1) التسجيل بكلمة المرور ثم التحقق بالبريد');

  const home = await new Client('home').get('/');
  eq(home.status, 200, 'الصفحة الرئيسية تعمل');

  const alice = new Client('alice');
  const signupPage = await alice.get('/signup');
  const signupHtml = await signupPage.text();
  eq(signupPage.status, 200, 'صفحة التسجيل 200');
  ok(signupHtml.includes('href="/auth/google"'), 'زر جوجل يظهر في التسجيل حين يكون مُعدّاً');

  const signup = await alice.post('/signup', {
    name: 'أليس', email: 'alice@example.com', password: 'AlicePass123', password2: 'AlicePass123',
  });
  eq(signup.status, 303, 'التسجيل يعيد 303');
  ok((signup.headers.get('location') || '').startsWith('/verify'), 'التسجيل يقود إلى صفحة التحقق',
    signup.headers.get('location') || '');

  const blockedApp = await alice.get('/app');
  eq(blockedApp.status, 303, 'لوحة التحكم محجوبة قبل التحقق');
  ok((blockedApp.headers.get('location') || '').startsWith('/verify'), 'الحجب يحوّل إلى /verify');

  const blockedAdmin = await alice.get('/admin');
  eq(blockedAdmin.status, 303, 'الإدارة محجوبة قبل التحقق');

  const verifyPage = await alice.get('/verify');
  const verifyHtml = await verifyPage.text();
  eq(verifyPage.status, 200, 'صفحة التحقق 200');
  ok(verifyHtml.includes('name="code"'), 'حقل الكود موجود');
  ok(verifyHtml.includes('alice@example.com') === false, 'البريد لا يُطبع كاملاً في الصفحة');

  const aliceCode = await codeFor('alice@example.com');
  ok(/^[0-9]{6}$/.test(String(aliceCode)), 'الكود وصل في ستة أرقام', String(aliceCode));

  const wrong = await alice.post('/verify', { code: aliceCode === '000000' ? '111111' : '000000' });
  eq(wrong.status, 303, 'الكود الخاطئ يعيد تحويلاً');
  ok((wrong.headers.get('location') || '').includes('e=wrong_code'), 'الكود الخاطئ يُرفض',
    wrong.headers.get('location') || '');

  const stillBlocked = await alice.get('/app');
  eq(stillBlocked.status, 303, 'الحساب ما زال محجوباً بعد كود خاطئ');

  const correct = await alice.post('/verify', { code: aliceCode });
  eq(correct.status, 303, 'الكود الصحيح يعيد تحويلاً');
  ok((correct.headers.get('location') || '').includes('email_verified'), 'الكود الصحيح يقود إلى اللوحة',
    correct.headers.get('location') || '');

  const appNow = await alice.get('/app');
  eq(appNow.status, 200, 'لوحة التحكم تعمل بعد التحقق');

  const aliceRow = one("SELECT id, email_verified, verification_required, google_sub FROM users WHERE email = 'alice@example.com'");
  eq(Number(aliceRow?.email_verified), 1, 'قاعدة البيانات: البريد مُتحقَّق');
  eq(Number(aliceRow?.verification_required), 1, 'قاعدة البيانات: التحقق كان مطلوباً');
  ok(aliceRow?.google_sub === null, 'قاعدة البيانات: لا معرّف جوجل');

  // ------------------------------------------------------------ ٢) الدخول بكلمة المرور
  section('2) الدخول بكلمة المرور لم يتغيّر');

  const logout = await alice.post('/logout', {});
  eq(logout.status, 303, 'الخروج يعمل');

  const relogin = await alice.post('/login', { email: 'alice@example.com', password: 'AlicePass123' });
  eq(relogin.status, 303, 'الدخول يعيد 303');
  ok((relogin.headers.get('location') || '').includes('login_ok'), 'الدخول بكلمة المرور يعمل',
    relogin.headers.get('location') || '');
  eq((await alice.get('/app')).status, 200, 'اللوحة تفتح بعد الدخول بكلمة المرور');

  const badPass = await new Client('badpass').post('/login', { email: 'alice@example.com', password: 'WrongPass123' });
  ok((badPass.headers.get('location') || '').includes('invalid_credentials'), 'كلمة المرور الخاطئة تُرفض');

  const loginPage = await (await new Client('loginview').get('/login')).text();
  ok(loginPage.includes('href="/auth/google"'), 'زر جوجل يظهر في الدخول حين يكون مُعدّاً');

  // ------------------------------------------------------------ ٣) حدود الكود
  section('3) الكود: الانتهاء، والمحاولات، وإعادة الطلب');

  const bob = new Client('bob');
  const bobSignup = await bob.post('/signup', {
    email: 'bob@example.com', password: 'BobPass12345', password2: 'BobPass12345',
  });
  ok((bobSignup.headers.get('location') || '').startsWith('/verify'), 'تسجيل ثانٍ يقود إلى التحقق');

  const bobCode = await codeFor('bob@example.com');
  ok(/^[0-9]{6}$/.test(String(bobCode)), 'كود بوب وصل');

  const resendTooSoon = await bob.post('/verify/resend', {});
  ok((resendTooSoon.headers.get('location') || '').includes('cooldown'), 'طلب كود جديد فوراً مرفوض بالتبريد',
    resendTooSoon.headers.get('location') || '');

  // ست محاولات خاطئة تُبطل الكود.
  let lastAttempt = null;
  for (let i = 0; i < 6; i += 1) {
    const guess = String(100000 + i).padStart(6, '0');
    lastAttempt = await bob.post('/verify', { code: guess === bobCode ? '999999' : guess });
  }
  ok((lastAttempt.headers.get('location') || '').includes('too_many_attempts'),
    'الحد ست محاولات يُبطل الكود', lastAttempt.headers.get('location') || '');

  const afterLimit = await bob.post('/verify', { code: bobCode });
  ok((afterLimit.headers.get('location') || '').includes('no_code'), 'الكود المُبطل لا يعمل حتى لو كان صحيحاً',
    afterLimit.headers.get('location') || '');

  // إعادة الطلب: تُبطل القديم وتصدر جديداً.
  clearRateLimits('code:send:');
  const resend = await bob.post('/verify/resend', {});
  ok((resend.headers.get('location') || '').includes('code_sent'), 'إعادة الطلب تصدر كوداً جديداً',
    resend.headers.get('location') || '');
  const bobCode2 = await codeFor('bob@example.com', { notValue: bobCode });
  ok(/^[0-9]{6}$/.test(String(bobCode2)) && bobCode2 !== bobCode, 'الكود الجديد مختلف عن القديم');

  const oldCodeNow = await bob.post('/verify', { code: bobCode });
  ok((oldCodeNow.headers.get('location') || '').includes('wrong_code'), 'الكود القديم لم يعد يعمل');

  const newCodeOk = await bob.post('/verify', { code: bobCode2 });
  ok((newCodeOk.headers.get('location') || '').includes('email_verified'), 'الكود الجديد يعمل');

  // الانتهاء: نُقدّم صلاحية الكود في D1 المحلية ثم نستخدمه.
  const carol = new Client('carol');
  await carol.post('/signup', { email: 'carol@example.com', password: 'CarolPass123', password2: 'CarolPass123' });
  const carolCode = await codeFor('carol@example.com');
  ok(/^[0-9]{6}$/.test(String(carolCode)), 'كود كارول وصل');
  d1("UPDATE email_codes SET expires_at = '2020-01-01T00:00:00Z' WHERE email = 'carol@example.com' AND consumed_at IS NULL");
  const expired = await carol.post('/verify', { code: carolCode });
  ok((expired.headers.get('location') || '').includes('expired'), 'الكود المنتهي يُرفض',
    expired.headers.get('location') || '');
  eq((await carol.get('/app')).status, 303, 'الحساب ما زال محجوباً بعد كود منتهٍ');

  // سقف الإرسال لكل بريد.
  clearRateLimits('code:send:ip:');
  clearRateLimits('code:send:email:carol@example.com');
  clearRateLimits('code:send:user:');
  let lastSend = null;
  for (let i = 0; i < 6; i += 1) {
    clearRateLimits('code:send:user:');
    lastSend = await carol.post('/verify/resend', {});
  }
  ok((lastSend.headers.get('location') || '').includes('email_limit'), 'سقف خمس رسائل لكل بريد يعمل',
    lastSend.headers.get('location') || '');

  // ------------------------------------------------------------ ٤) جوجل
  section('4) دخول جوجل');

  const gina = new Client('gina');
  const ginaFlow = await googleFlow(gina);
  eq(ginaFlow.response?.status, 303, 'رد النداء يعيد 303');
  ok((ginaFlow.response?.headers.get('location') || '').includes('google_ok'), 'الدخول بجوجل يقود إلى اللوحة',
    ginaFlow.response?.headers.get('location') || '');
  eq((await gina.get('/app')).status, 200, 'لوحة جينا تعمل بعد جوجل');

  const ginaRow = one("SELECT id, email_verified, google_sub, is_admin, verification_required FROM users WHERE email = 'g1@example.com'");
  eq(Number(ginaRow?.email_verified), 1, 'جوجل: البريد مُتحقَّق بلا كود');
  eq(ginaRow?.google_sub, 'sub-g1', 'جوجل: معرّف جوجل محفوظ');
  eq(Number(ginaRow?.is_admin), 0, 'جوجل: بريد عادي لا يصير أدمن');
  eq(Number(ginaRow?.verification_required), 0, 'جوجل: لا يُطلب كود بعد إثبات جوجل');

  // الإدارة بالبريد المعلن على مسار جوجل.
  const adminClient = new Client('gadmin');
  const adminFlow = await googleFlow(adminClient, {
    identity: { email: ADMIN_EMAIL, sub: 'sub-gadmin', name: 'المالك' },
  });
  ok((adminFlow.response?.headers.get('location') || '').includes('google_ok'), 'تسجيل جوجل ببريد الإدارة ينجح');
  const adminRow = one(`SELECT id, is_admin, email_verified FROM users WHERE email = '${ADMIN_EMAIL}'`);
  eq(Number(adminRow?.is_admin), 1, 'جوجل: بريد ADMIN_EMAIL يصير أدمن');
  eq((await adminClient.get('/admin')).status, 200, 'لوحة الإدارة تفتح للمالك');

  // الربط: حساب قائم بكلمة مرور يدخل بجوجل بنفس البريد.
  const usersBefore = Number(one('SELECT COUNT(*) AS n FROM users')?.n);
  const linkFlow = await googleFlow(new Client('alice-google'), {
    identity: { email: 'alice@example.com', sub: 'sub-alice-google', name: 'أليس' },
  });
  ok((linkFlow.response?.headers.get('location') || '').includes('google_ok'), 'حساب قائم يدخل بجوجل');
  const usersAfter = Number(one('SELECT COUNT(*) AS n FROM users')?.n);
  eq(usersAfter, usersBefore, 'الربط لا ينشئ حساباً ثانياً');
  const aliceLinked = one("SELECT id, google_sub FROM users WHERE email = 'alice@example.com'");
  eq(aliceLinked?.id, aliceRow?.id, 'الربط يبقى على نفس الصف');
  eq(aliceLinked?.google_sub, 'sub-alice-google', 'الربط يحفظ معرّف جوجل');

  // الإيقاف يسري على مسار جوجل أيضاً.
  const ginaId = Number(ginaRow?.id);
  const suspend = await adminClient.post(`/admin/users/${ginaId}/status`, { action: 'suspend' });
  eq(suspend.status, 303, 'الإدارة توقف الحساب');
  const suspendedFlow = await googleFlow(new Client('gina-suspended'), {
    identity: { email: 'g1@example.com', sub: 'sub-g1', name: 'مستخدم جوجل' },
  });
  eq(suspendedFlow.response?.status, 403, 'الحساب الموقوف يُرفض على مسار جوجل');
  ok((await suspendedFlow.response.text()).includes('موقوف'), 'الرفض برسالة إيقاف واضحة');
  const suspendedApp = await new Client('gina-suspended-check').get('/app');
  eq(suspendedApp.status, 303, 'لا جلسة تُمنح لحساب موقوف');

  // ------------------------------------------------------------ ٥) رفض الحالات
  section('5) الحالة والرمز: الرفض في كل اتجاه');

  const tamper = await googleFlow(new Client('tamper'), { tamperState: true });
  eq(tamper.response?.status, 400, 'حالة معدَّلة تُرفض');
  ok((await tamper.response.text()).includes('لم يكتمل'), 'صفحة رفض واضحة للحالة');

  const startOnly = await new Client('nostate').get('/auth/google');
  const stateFromStart = new URL(startOnly.headers.get('location') || 'http://x').searchParams.get('state') || '';
  ok(stateFromStart.length > 10, 'الحالة تُولَّد في البداية');
  const noCookie = await new Client('nocookie').get(`/auth/google/callback?state=${encodeURIComponent(stateFromStart)}&code=abc`);
  eq(noCookie.status, 400, 'رد نداء بلا كوكي الحالة يُرفض');

  await setIdentity({ email: 'replay@example.com', sub: 'sub-replay', name: 'ريبلاي', variant: '' });
  const replayClient = new Client('replay');
  const replayStart = await replayClient.get('/auth/google');
  const replayProvider = await fetch(replayStart.headers.get('location'), { redirect: 'manual' });
  const replayTarget = new URL(replayProvider.headers.get('location'));
  const firstReplay = await replayClient.get(`${replayTarget.pathname}${replayTarget.search}`);
  eq(firstReplay.status, 303, 'أول استخدام للحالة ينجح');
  const secondReplay = await replayClient.get(`${replayTarget.pathname}${replayTarget.search}`);
  eq(secondReplay.status, 400, 'إعادة استخدام الحالة تُرفض');

  const badCode = await googleFlow(new Client('badcode'), { codeOverride: 'not-a-real-code' });
  eq(badCode.response?.status, 400, 'رمز تفويض غير صالح يُرفض');

  for (const [variant, label] of [
    ['bad_signature', 'توقيع مزوّر'],
    ['unknown_kid', 'مفتاح غير معروف'],
    ['wrong_audience', 'جمهور مختلف'],
    ['expired', 'رمز منتهٍ'],
    ['bad_issuer', 'مُصدِر مختلف'],
    ['wrong_nonce', 'nonce مختلف'],
  ]) {
    const attempt = await googleFlow(new Client(`v-${variant}`), { variant });
    eq(attempt.response?.status, 400, `رمز الهوية مرفوض: ${label}`);
  }

  const unverified = await googleFlow(new Client('v-unverified'), { variant: 'unverified_email' });
  eq(unverified.response?.status, 400, 'بريد جوجل غير المُتحقَّق يُرفض');
  ok((await unverified.response.text()).includes('غير مُتحقَّق'), 'رسالة واضحة للبريد غير المُتحقَّق');

  // معرّف جوجل مختلف لنفس البريد: الحساب مرتبط بحساب آخر.
  const linkedElsewhere = await googleFlow(new Client('linked-elsewhere'), {
    identity: { email: 'alice@example.com', sub: 'sub-different', name: 'أليس' },
  });
  eq(linkedElsewhere.response?.status, 403, 'بريد مرتبط بحساب جوجل آخر يُرفض');

  // ------------------------------------------------------------ ٦) الأسرار في السجل
  section('6) لا أسرار في السجل');

  ok(!logText.includes(CLIENT_SECRET), 'سرّ العميل لا يظهر في السجل');
  ok(!logText.includes('eyJhbGciOi'), 'لا رمز JWT في السجل');
  ok(!logText.includes('test-access-token'), 'لا access token في السجل');
  const allCodes = (logText.match(/\b[0-9]{6}\b/g) || []).length;
  const mailBlocks = logText.split('[mail:console]').slice(1).join('\u0000');
  const codesInMail = (mailBlocks.match(/\b[0-9]{6}\b/g) || []).length;
  ok(allCodes === codesInMail && allCodes > 0, 'كل ظهور للكود في السجل داخل ناقل البريد',
    `${allCodes} مقابل ${codesInMail}`);
  ok(countMailLines() >= 5, 'ناقل البريد في التطوير استُخدم فعلاً', String(countMailLines()));

  // ------------------------------------------------------------ ٧) غياب الاعتماد
  section('7) غياب بيانات الاعتماد: التدرّج الصادق');

  await stopWorker();
  await waitDown();
  startWorker([`ADMIN_EMAIL=${ADMIN_EMAIL}`, 'MAIL_PROVIDER=console']);
  if (!(await waitReady())) throw new Error('لم يجهز العامل في وضع غياب الاعتماد');

  const bareSignup = await (await new Client('bare').get('/signup')).text();
  ok(!bareSignup.includes('href="/auth/google"'), 'زر جوجل لا يُرسم بلا معرّف عميل');
  const bareLogin = await (await new Client('bare-login').get('/login')).text();
  ok(!bareLogin.includes('href="/auth/google"'), 'زر جوجل لا يُرسم في الدخول بلا معرّف');

  const bareGoogle = await new Client('bare-google').get('/auth/google');
  eq(bareGoogle.status, 200, 'طلب جوجل بلا إعداد لا يعطي 500');
  ok((await bareGoogle.text()).includes('غير مُفعّل'), 'صفحة صريحة: جوجل غير مُفعّل');

  const zed = new Client('zed');
  const zedSignup = await zed.post('/signup', {
    email: 'zed@example.com', password: 'ZedPass12345', password2: 'ZedPass12345',
  });
  eq(zedSignup.status, 303, 'التسجيل يعمل بلا بريد موصول');
  ok((zedSignup.headers.get('location') || '').includes('welcome'), 'بلا بريد: الحساب يبدأ مباشرة',
    zedSignup.headers.get('location') || '');
  eq((await zed.get('/app')).status, 200, 'اللوحة تفتح بلا تحقق حين لا بريد');

  const zedRow = one("SELECT email_verified, verification_required FROM users WHERE email = 'zed@example.com'");
  eq(Number(zedRow?.verification_required), 0, 'قاعدة البيانات: التحقق غير مطلوب بلا بريد');
  eq(Number(zedRow?.email_verified), 0, 'قاعدة البيانات: البريد غير مُتحقَّق بصدق');

  const zedVerify = await zed.get('/verify');
  eq(zedVerify.status, 303, 'لا صفحة تحقق لحساب لا يُطلب منه التحقق');

  ok(!logText.includes('[mail:console]'), 'ناقل التطوير مرفوض بلا AUTH_DEV_SEAMS');
}

async function main() {
  await startIdp();
  try {
    await mainPhase();
  } catch (error) {
    failures.push(`[خطأ عام] ${error?.message || error}`);
    process.stdout.write(`\nخطأ: ${error?.stack || error}\n`);
  } finally {
    await stopWorker();
    try { idp.close(); } catch { /* */ }
    try { rmSync(`${ROOT}.dev.vars`, { force: true }); } catch { /* */ }
  }

  process.stdout.write('\n===============================================\n');
  process.stdout.write(`نجح: ${passed}   فشل: ${failures.length}\n`);
  if (failures.length) {
    process.stdout.write('\nالإخفاقات:\n');
    for (const failure of failures) process.stdout.write(` - ${failure}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write('كل فحوص المصادقة نجحت على wrangler dev محلياً.\n');
  }
}

main();
