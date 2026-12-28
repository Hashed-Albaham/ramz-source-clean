// أكواد التحقق بالبريد: التوليد، الحفظ كهاش، الإرسال، والتحقق.
//
// قرارات مقصودة:
// - ستة أرقام فقط، لأنها تُقرأ من إشعار الهاتف دون فتح الرسالة.
// - الكود لا يُخزَّن: يُحفظ sha256(الكود + معرّف المستخدم + سرّ الخادم). قاعدة
//   البيانات وحدها لا تكفي لتخمين كود من مليون احتمال.
// - كل كود جديد يُبطل ما قبله، فلا تصلح أكواد قديمة بعد إعادة الطلب.
// - الحدود على ثلاث طبقات: تبريد بين الطلبات، سقف لكل بريد، سقف لكل IP،
//   وست محاولات إدخال لكل كود.

import * as db from './db.js';
import { sha256Hex, safeEqual } from './auth.js';
import { sendEmail, mailConfigured, MailSendError } from './mail.js';

export const CODE_TTL_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 6;
export const RESEND_COOLDOWN_SECONDS = 60;
export const SENDS_PER_EMAIL_PER_HOUR = 5;
export const SENDS_PER_IP_PER_HOUR = 10;

export function generateCode() {
  // أخذ عينات رفض: بلا انحياز نحو الأرقام الصغيرة.
  const buffer = new Uint32Array(1);
  const ceiling = Math.floor(0xffffffff / 1000000) * 1000000;
  let value = 0;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= ceiling);
  return String(value % 1000000).padStart(6, '0');
}

export async function hashCode(pepper, userId, code) {
  return sha256Hex(`emailcode|${userId}|${pepper}|${code}`);
}

export function looksLikeCode(value) {
  return /^[0-9]{6}$/.test(String(value || '').trim());
}

// إخفاء جزئي للبريد في الواجهة: a•••@example.com
export function maskEmail(email) {
  const [local = '', domain = ''] = String(email || '').split('@');
  if (!domain) return '•••';
  const head = local.slice(0, 1);
  return `${head}${'•'.repeat(Math.max(3, Math.min(6, local.length - 1)))}@${domain}`;
}

/**
 * إصدار كود جديد وإرساله. يُبطل الأكواد السابقة للمستخدم.
 * @returns {Promise<{ok:boolean, reason?:string, expiresAt?:string}>}
 */
export async function issueCode(env, { user, pepper, ipHash = '' }) {
  if (!mailConfigured(env)) return { ok: false, reason: 'mail_not_configured' };

  const cooldown = await db.rateLimit(env, `code:send:user:${user.id}`, 1, RESEND_COOLDOWN_SECONDS);
  if (!cooldown.allowed) return { ok: false, reason: 'cooldown' };

  const perEmail = await db.rateLimit(env, `code:send:email:${user.email}`, SENDS_PER_EMAIL_PER_HOUR, 3600);
  if (!perEmail.allowed) return { ok: false, reason: 'email_limit' };

  const perIp = await db.rateLimit(env, `code:send:ip:${ipHash || 'unknown'}`, SENDS_PER_IP_PER_HOUR, 3600);
  if (!perIp.allowed) return { ok: false, reason: 'ip_limit' };

  const code = generateCode();
  const expiresAt = db.isoIn({ minutes: CODE_TTL_MINUTES });
  const codeHash = await hashCode(pepper, user.id, code);

  await db.consumeAllEmailCodes(env, user.id);
  await db.createEmailCode(env, {
    userId: user.id,
    email: user.email,
    codeHash,
    expiresAt,
    ipHash,
  });

  try {
    await sendEmail(env, {
      to: user.email,
      subject: `رمز التحقق ${code}`,
      text: [
        `رمز التحقق الخاص بك هو: ${code}`,
        '',
        `صلاحيته ${CODE_TTL_MINUTES} دقائق. أدخله في صفحة التحقق لإكمال إنشاء حسابك.`,
        'إن لم تطلب هذا الرمز، تجاهل هذه الرسالة ولا تشارك الرمز مع أحد.',
        '',
        'رمز — رموز QR ديناميكية',
      ].join('\n'),
    });
  } catch (error) {
    // الكود لم يصل، فلا يُترك صالحاً في قاعدة البيانات.
    await db.consumeAllEmailCodes(env, user.id);
    if (error instanceof MailSendError) return { ok: false, reason: 'send_failed', status: error.status };
    return { ok: false, reason: 'send_failed' };
  }

  return { ok: true, expiresAt };
}

/**
 * التحقق من كود أدخله المستخدم.
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
export async function verifyCode(env, { user, code, pepper, ipHash = '' }) {
  const perIp = await db.rateLimit(env, `code:verify:ip:${ipHash || 'unknown'}`, 40, 900);
  if (!perIp.allowed) return { ok: false, reason: 'rate_limited' };
  // الكود يكلّف سمعة الإرسال، فحدّ العنوان صار خمس محاولات في الربع ساعة.
  const perEmail = await db.rateLimit(env, `code:verify:email:${user.email}`, 5, 900);
  if (!perEmail.allowed) return { ok: false, reason: 'rate_limited' };

  const record = await db.latestEmailCode(env, user.id);
  if (!record) return { ok: false, reason: 'no_code' };
  if (record.expires_at <= db.nowIso()) {
    await db.consumeEmailCode(env, record.id);
    return { ok: false, reason: 'expired' };
  }
  if (record.attempts >= CODE_MAX_ATTEMPTS) {
    await db.consumeEmailCode(env, record.id);
    return { ok: false, reason: 'too_many_attempts' };
  }

  const expected = await hashCode(pepper, user.id, String(code).trim());
  if (!safeEqual(expected, record.code_hash)) {
    await db.bumpEmailCodeAttempts(env, record.id);
    const attempts = (record.attempts || 0) + 1;
    if (attempts >= CODE_MAX_ATTEMPTS) {
      await db.consumeEmailCode(env, record.id);
      return { ok: false, reason: 'too_many_attempts' };
    }
    return { ok: false, reason: 'wrong_code' };
  }

  await db.consumeEmailCode(env, record.id);
  await db.markEmailVerified(env, user.id);
  return { ok: true };
}
