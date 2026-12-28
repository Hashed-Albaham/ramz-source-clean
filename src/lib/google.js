// دخول جوجل: تدفّق رمز التفويض (authorization code) مع PKCE، والتحقق من
// هوية الرمز (ID token) بتوقيع RS256 عبر WebCrypto. بلا مكتبات خارجية.
//
// ما لا يفعله هذا الملف: لا يسجّل الرمز ولا التوكن ولا السرّ في أي سجل.
// أي خطأ يخرج كـ GoogleAuthError برمز قصير فقط.

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const JWKS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const SCOPES = 'openid email profile';

export const GOOGLE_STATE_COOKIE = 'g_state';
export const STATE_TTL_MINUTES = 10;

export class GoogleAuthError extends Error {
  constructor(code, message = '') {
    super(message || code);
    this.name = 'GoogleAuthError';
    this.code = code;
  }
}

export function googleConfig(env = {}) {
  const clientId = String(env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || '').trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    reason: clientId ? (clientSecret ? '' : 'GOOGLE_CLIENT_SECRET is not set') : 'GOOGLE_CLIENT_ID is not set',
  };
}

// عناوين جوجل. تُستبدل في الاختبار المحلي فقط، حين يكون AUTH_DEV_SEAMS مفعّلاً،
// كي يُختبر التدفّق كاملاً مقابل مزوّد وهمي يوقّع رموزاً حقيقية.
/**
 * قرار الحساب عند عودة جوجل: قائم يدخل، وجديد يُنشأ أو يُرفض بحسب مفتاح التسجيل.
 * دالة نقية، فيمكن اختبار الحالات الأربع بلا شبكة ولا حساب جوجل.
 * @param {{existing:boolean, signupClosed:boolean}} input
 * @returns {'signin'|'create'|'refuse'}
 */
export function googleAccountAction({ existing, signupClosed }) {
  if (existing) return 'signin';
  return signupClosed ? 'refuse' : 'create';
}

export function googleEndpoints(env = {}) {
  const seams = env.AUTH_DEV_SEAMS === '1';
  const pick = (override, fallback) => (seams && override ? String(override) : fallback);
  return {
    auth: pick(env.GOOGLE_AUTH_URL, AUTH_ENDPOINT),
    token: pick(env.GOOGLE_TOKEN_URL, TOKEN_ENDPOINT),
    jwks: pick(env.GOOGLE_JWKS_URL, JWKS_ENDPOINT),
  };
}

// ---------------------------------------------------------------- base64url

export function base64urlEncode(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlDecode(text) {
  const normalized = String(text).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function decodeJson(segment) {
  try {
    return JSON.parse(new TextDecoder().decode(base64urlDecode(segment)));
  } catch {
    throw new GoogleAuthError('id_token_malformed');
  }
}

export async function pkcePair() {
  const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64urlEncode(verifierBytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64urlEncode(new Uint8Array(digest)) };
}

export function randomState() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return base64urlEncode(bytes);
}

// ---------------------------------------------------------------- التفويض

export function authorizeUrl({ env, clientId, redirectUri, state, challenge, nonce }) {
  const url = new URL(googleEndpoints(env).auth);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('access_type', 'online');
  if (nonce) url.searchParams.set('nonce', nonce);
  return url.toString();
}

export async function exchangeCode({ env, clientId, clientSecret, code, redirectUri, verifier }) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });

  let response;
  try {
    response = await fetch(googleEndpoints(env).token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: body.toString(),
    });
  } catch {
    throw new GoogleAuthError('token_endpoint_unreachable');
  }

  if (!response.ok) {
    // نص الخطأ من جوجل قد يحمل تفاصيل عن العميل؛ لا يُعاد للمستخدم.
    let reason = '';
    try {
      const payload = await response.json();
      reason = String(payload?.error || '').slice(0, 40);
    } catch {
      reason = '';
    }
    throw new GoogleAuthError('code_exchange_failed', reason);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new GoogleAuthError('token_response_malformed');
  }
  const idToken = payload?.id_token;
  if (!idToken || typeof idToken !== 'string') throw new GoogleAuthError('id_token_missing');
  return { idToken };
}

// ---------------------------------------------------------------- JWKS

// مخزن مؤقت داخل نسخة الـ Worker فقط: يوفّر طلب شبكة عند كل دخول.
const jwksCache = new Map();

async function fetchJwks(env) {
  const url = googleEndpoints(env).jwks;
  const cached = jwksCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.keys;

  let response;
  try {
    response = await fetch(url, { headers: { accept: 'application/json' } });
  } catch {
    throw new GoogleAuthError('jwks_unreachable');
  }
  if (!response.ok) throw new GoogleAuthError('jwks_unavailable');

  const payload = await response.json().catch(() => null);
  const keys = Array.isArray(payload?.keys) ? payload.keys : null;
  if (!keys) throw new GoogleAuthError('jwks_malformed');

  // max-age من جوجل ساعة تقريباً؛ نحدّها بساعة كحد أقصى.
  jwksCache.set(url, { keys, expiresAt: Date.now() + 60 * 60 * 1000 });
  return keys;
}

async function importKey(jwk) {
  return crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
}

/**
 * التحقق الكامل من ID token: التوقيع، المُصدِر، الجمهور، الصلاحية، والبريد.
 * يرمي GoogleAuthError عند أي خلل. يعيد المطالبات عند النجاح.
 */
export async function verifyIdToken({ env, idToken, clientId, nonce }) {
  const parts = String(idToken).split('.');
  if (parts.length !== 3) throw new GoogleAuthError('id_token_malformed');
  const [headerB64, payloadB64, signatureB64] = parts;

  const header = decodeJson(headerB64);
  const claims = decodeJson(payloadB64);

  if (header.alg !== 'RS256') throw new GoogleAuthError('id_token_alg_rejected');
  if (!header.kid) throw new GoogleAuthError('id_token_kid_missing');

  const keys = await fetchJwks(env);
  const jwk = keys.find((key) => key.kid === header.kid && (!key.alg || key.alg === 'RS256'));
  if (!jwk) throw new GoogleAuthError('id_token_kid_unknown');

  const key = await importKey(jwk);
  const signed = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64urlDecode(signatureB64);

  let valid = false;
  try {
    valid = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, signature, signed);
  } catch {
    valid = false;
  }
  if (!valid) throw new GoogleAuthError('id_token_signature_invalid');

  if (!ISSUERS.includes(String(claims.iss || ''))) throw new GoogleAuthError('id_token_issuer_invalid');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(clientId)) throw new GoogleAuthError('id_token_audience_invalid');
  if (claims.azp && claims.azp !== clientId) throw new GoogleAuthError('id_token_authorized_party_invalid');
  if (nonce && claims.nonce && claims.nonce !== nonce) throw new GoogleAuthError('id_token_nonce_invalid');

  const nowSeconds = Math.floor(Date.now() / 1000);
  const skew = 60;
  if (typeof claims.exp !== 'number' || claims.exp + skew < nowSeconds) throw new GoogleAuthError('id_token_expired');
  if (typeof claims.iat !== 'number' || claims.iat - skew > nowSeconds) throw new GoogleAuthError('id_token_issued_in_future');

  if (!claims.sub) throw new GoogleAuthError('id_token_subject_missing');
  const email = String(claims.email || '').trim().toLowerCase();
  if (!email) throw new GoogleAuthError('id_token_email_missing');
  if (claims.email_verified !== true && claims.email_verified !== 'true') {
    throw new GoogleAuthError('id_token_email_unverified');
  }

  return {
    sub: String(claims.sub),
    email,
    emailVerified: true,
    name: String(claims.name || '').slice(0, 60),
    picture: String(claims.picture || ''),
  };
}
