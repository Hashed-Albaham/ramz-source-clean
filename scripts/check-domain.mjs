// فحص النطاق المنشور: ينشئ حساباً موسوماً ورابطاً جديداً، ثم يفك رمز QR
// ويتحقق من أن ما بداخله يحمل النطاق الأساسي المتوقع.
//
// التشغيل:
//   node scripts/check-domain.mjs --base https://ramz.page --expect ramz.page
//
// لا يلمس بيانات أحد: كل ما ينشئه يحمل بصمة التشغيل في بريده واسم رمزه،
// ويُحذف بعدها بأمر D1 صريح بالمعرّف (انظر المخرجات).

import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const args = process.argv.slice(2);
const get = (flag, fallback = null) => {
  const index = args.indexOf(flag);
  return index === -1 ? fallback : args[index + 1];
};

const BASE = (get('--base') || '').replace(/\/$/, '');
const EXPECT_HOST = get('--expect') || new URL(BASE).hostname;
if (!BASE) {
  console.error('مطلوب --base');
  process.exit(2);
}

const TAG = get('--tag') || `dom${Date.now().toString(36)}`;
const EMAIL = `domaincheck+${TAG}@example.com`;
const PASSWORD = 'DomainCheck123';

function decodeQr(bytes) {
  const png = PNG.sync.read(Buffer.from(bytes));
  const found = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  return found ? found.data : null;
}

class Client {
  constructor() {
    this.jar = new Map();
  }

  cookieHeader() {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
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

  async request(path, { method = 'GET', form = null } = {}) {
    if (method === 'POST' && !this.jar.has('csrf')) {
      const prime = await fetch(`${BASE}/`, { redirect: 'manual' });
      this.store(prime);
      await prime.text();
    }
    const init = { method, redirect: 'manual', headers: { cookie: this.cookieHeader() } };
    if (form) {
      if (!form.csrf) form.csrf = this.csrf;
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(form)) params.append(k, v);
      init.body = params.toString();
      init.headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    const response = await fetch(BASE + path, init);
    this.store(response);
    return response;
  }

  get(path) {
    return this.request(path);
  }

  post(path, form) {
    return this.request(path, { method: 'POST', form });
  }
}

const result = { base: BASE, expect_host: EXPECT_HOST, tag: TAG, email: EMAIL };

const client = new Client();
const signup = await client.post('/signup', {
  name: `فحص النطاق ${TAG}`, email: EMAIL, password: PASSWORD, password2: PASSWORD,
});
result.signup_status = signup.status;
result.signup_location = signup.headers.get('location');

const created = await client.post('/app/new/link', {
  name: `رابط الفحص ${TAG}`, destination: 'https://example.com/domain-check',
});
result.create_status = created.status;
const location = created.headers.get('location') || '';
const idMatch = /\/app\/codes\/(\d+)/.exec(location);
result.code_id = idMatch ? Number(idMatch[1]) : null;

const row = await client.get(`/app/codes/${result.code_id}`);
const rowHtml = await row.text();
const slugMatch = /\/r\/([a-z0-9]{4,32})/.exec(rowHtml);
result.slug = slugMatch ? slugMatch[1] : null;

const png = await client.get(`/app/codes/${result.code_id}/qr.png?download=1`);
result.qr_content_type = png.headers.get('content-type');
result.qr_decoded = decodeQr(await png.arrayBuffer());
result.qr_expected = `${BASE}/r/${result.slug}`;
result.qr_ok = result.qr_decoded === result.qr_expected;
result.qr_host = result.qr_decoded ? new URL(result.qr_decoded).hostname : null;
result.qr_host_ok = result.qr_host === EXPECT_HOST;

// الرابط القصير الجديد نفسه: من النطاق الأساسي إلى صفحته العامة.
const short = await fetch(`${BASE}/r/${result.slug}`, { redirect: 'manual' });
result.short_status = short.status;
result.short_location = short.headers.get('location');

console.log(JSON.stringify(result, null, 2));
process.exitCode = result.qr_ok && result.qr_host_ok ? 0 : 1;
