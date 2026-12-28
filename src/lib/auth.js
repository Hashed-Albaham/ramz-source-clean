// كلمات المرور، الجلسات في KV، الكوكيز، وحدود المحاولات.
// لا مكتبات خارجية: WebCrypto المتاح في وقت تشغيل Workers.

const encoder = new TextEncoder();

// السقف من المنصة لا من اختيارنا. توصية OWASP الحالية ٦٠٠٬٠٠٠ دورة، وهي
// مستحيلة هنا حتى يرفع Cloudflare السقف أو ننتقل إلى WASM — قرار المستخدم
// (٢٧ ديسمبر ٢٠٢٦): نبقى على ١٠٠٬٠٠٠ بلا تبعية جديدة. يُعاد النظر عند
// مراجعة الأمان القادمة.
// سقف المنصة: WebCrypto في Workers يرفض أكثر من ١٠٠٬٠٠٠ دورة:
//   NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported
// أي أن توصية OWASP (٦٠٠٬٠٠٠) غير قابلة للتنفيذ هنا بلا مكتبة WASM. فالسقف
// العملي هو ١٠٠٬٠٠٠ (١٢.٥ مللي على نموذج الاستخدام القياسي لهذا الحساب).
// التكرارات مخزّنة مع كل بصمة، فترتفع للحسابات الجديدة وتُرقّى القديمة عند الدخول.
export const PBKDF2_ITERATIONS = 100000;
// أقل من هذا يُعاد التجزئة عند أول دخول ناجح.
export const PBKDF2_MIN_CURRENT = 100000;
const PREFIX = 'pbkdf2_sha256';

// بادئة __Host- تمنع أي نطاق فرعي من كتابة كوكي جلسة فوق كوكينا، وتُلزم
// Secure وPath=/ بلا Domain — وهي كلها صحيحة هنا. تغيير الاسم يعني أن كل جلسة
// قائمة تنتهي مرة واحدة عند النشر، وهو ثمن مقبول مقابل هذا الضمان.
export const SESSION_COOKIE = '__Host-sid';
export const CSRF_COOKIE = 'csrf';
export const SESSION_DAYS = 30;
// نافذة الخمول: جلسة لم تُستخدم ٧ أيام تنتهي ولو بقي عمرها المطلق.
export const SESSION_IDLE_DAYS = 7;

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text) {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const digest = await derive(password, salt, PBKDF2_ITERATIONS);
  return `${PREFIX}$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(digest)}`;
}

export async function verifyPassword(password, stored) {
  return (await verifyPasswordDetailed(password, stored)).ok;
}

// نفس التحقق، ويزيد: هل البصمة أقدم من العدد الحالي للتكرارات؟ عندها تُعاد
// التجزئة بكلمة المرور نفسها بعد دخول ناجح، بلا أن يلاحظ المستخدم شيئاً.
export async function verifyPasswordDetailed(password, stored) {
  try {
    const [prefix, iterations, saltB64, digestB64] = String(stored || '').split('$');
    if (prefix !== PREFIX) return { ok: false, needsRehash: false, iterations: 0 };
    const rounds = Number(iterations) || 0;
    const salt = fromBase64(saltB64);
    const expected = fromBase64(digestB64);
    const actual = await derive(password, salt, rounds);
    if (actual.length !== expected.length) return { ok: false, needsRehash: false, iterations: rounds };
    let diff = 0;
    for (let i = 0; i < actual.length; i += 1) diff |= actual[i] ^ expected[i];
    const ok = diff === 0;
    return { ok, needsRehash: ok && rounds < PBKDF2_MIN_CURRENT, iterations: rounds };
  } catch {
    return { ok: false, needsRehash: false, iterations: 0 };
  }
}

export function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  let out = '';
  for (const byte of data) out += byte.toString(16).padStart(2, '0');
  return out;
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function safeEqual(a, b) {
  const left = String(a ?? '');
  const right = String(b ?? '');
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

// بصمة IP غير قابلة للعكس: تكفي لتمييز الزيارات دون تخزين العنوان.
export async function ipHash(ip, pepper) {
  return (await sha256Hex(`${pepper}|${ip || ''}`)).slice(0, 32);
}

// ---------------------------------------------------------------- الجلسات
//
// التخزين في D1 (انظر db.createSessionRow): KV كان يُسبب طرد المستخدم فور
// تسجيل الدخول لأن الكتابة لا تُرى فوراً في كل موقع. هنا يبقى الرمز نفسه
// والكوكي كما هي، والمخزن فقط تغيّر.

export const SESSION_TTL_DAYS = SESSION_DAYS;

export function newSessionToken() {
  return randomToken(32);
}

export async function sessionTokenHash(token) {
  return sha256Hex(token);
}

// ---------------------------------------------------------------- الكوكيز

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name && !(name in out)) out[name] = value;
  }
  return out;
}

// الكوكيز آمنة افتراضياً: Secure يُضاف دائماً إلا إن طُلب صراحةً خلاف ذلك
// (لا يوجد اليوم موضع يحتاجه). الموقع لا يخدم شيئاً على http أصلاً.
export function cookie(name, value, { maxAge, httpOnly = true, secure = true, sameSite = 'Lax', path = '/' } = {}) {
  let out = `${name}=${value}; Path=${path}; SameSite=${sameSite}`;
  if (maxAge !== undefined) out += `; Max-Age=${Math.floor(maxAge)}`;
  if (httpOnly) out += '; HttpOnly';
  if (secure) out += '; Secure';
  return out;
}

export function clearCookie(name) {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

// ---------------------------------------------------------------- التحقق من المدخلات

const EMAIL_RE = /^[^@\s]{1,64}@[^@\s.]+(\.[^@\s.]+)+$/;

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function emailProblem(email) {
  if (!email) return 'أدخل البريد الإلكتروني.';
  if (email.length > 200) return 'البريد الإلكتروني طويل جداً.';
  if (!EMAIL_RE.test(email)) return 'صيغة البريد الإلكتروني غير صحيحة.';
  return null;
}

export const PASSWORD_MIN_LENGTH = 8;

export function passwordProblem(password) {
  if (password === undefined || password === null || password === '') return 'أدخل كلمة المرور.';
  if (String(password).length < PASSWORD_MIN_LENGTH) return `كلمة المرور قصيرة: ${PASSWORD_MIN_LENGTH} أحرف على الأقل.`;
  if (String(password).length > 200) return 'كلمة المرور طويلة جداً: ٢٠٠ حرف كحد أقصى.';
  if (!String(password).trim()) return 'كلمة المرور لا يمكن أن تكون فراغات فقط.';
  return null;
}
