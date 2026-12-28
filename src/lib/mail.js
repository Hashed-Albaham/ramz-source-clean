// إرسال البريد: هنا فقط يُوصل المزوّد، وكل ما فوق هذا الملف لا يعرف من يرسل.
//
// المزوّد الحالي: Resend. للتبديل، غيّر sendWithProvider فقط.
//
// الإعداد (تفاصيله في README، قسم SETUP):
//   npx wrangler secret put RESEND_API_KEY
//   MAIL_FROM في wrangler.jsonc، مثل: "رمز <no-reply@yourdomain.com>"
//
// بلا مفتاح أو بلا مرسل، mailConfig().configured تكون false، والتطبيق يعمل
// ويقولها بصراحة بدل أن يرمي خطأ ٥٠٠.
//
// لا يُسجَّل أي مفتاح ولا أي نص يحمل كوداً في السجل، إلا في ناقل dev أدناه
// وهو مرفوض خارج وضع التطوير.

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'رمز <onboarding@resend.dev>';

export class MailNotConnectedError extends Error {
  constructor(message = 'لا يوجد مزوّد بريد موصول بهذه النسخة.') {
    super(message);
    this.name = 'MailNotConnectedError';
    this.code = 'mail_not_connected';
  }
}

export class MailSendError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'MailSendError';
    this.code = 'mail_send_failed';
    this.status = status;
  }
}

/**
 * ما هي حالة البريد في هذه النسخة، دون أي إرسال.
 * @returns {{configured:boolean, provider:string|null, from:string, reason:string}}
 */
export function mailConfig(env = {}) {
  const provider = String(env.MAIL_PROVIDER || '').trim().toLowerCase();
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  const from = String(env.MAIL_FROM || '').trim() || DEFAULT_FROM;

  // ناقل التطوير: يطبع الرسالة في سجل wrangler بدل إرسالها.
  // مرفوض تماماً خارج AUTH_DEV_SEAMS، فلا يمكن أن يسرّب كوداً في الإنتاج.
  if (provider === 'console') {
    if (env.AUTH_DEV_SEAMS === '1') {
      return { configured: true, provider: 'console', from, reason: '' };
    }
    return { configured: false, provider: null, from, reason: 'console transport is disabled outside development' };
  }

  if (apiKey) return { configured: true, provider: 'resend', from, reason: '' };
  return { configured: false, provider: null, from, reason: 'RESEND_API_KEY is not set' };
}

export function mailConfigured(env) {
  return mailConfig(env).configured;
}

/**
 * إرسال رسالة نصية. يرمي MailNotConnectedError أو MailSendError عند الفشل.
 * @param {object} env
 * @param {{to:string, subject:string, text:string, replyTo?:string}} message
 * @returns {Promise<{sent:true, provider:string, id:string|null}>}
 */
export async function sendEmail(env, message) {
  const config = mailConfig(env);
  if (!config.configured) throw new MailNotConnectedError(config.reason || undefined);

  const to = String(message?.to || '').trim();
  const subject = String(message?.subject || '').trim();
  // المُرسِلون ينادون الحقل text أو body؛ كان الاختلاف يجعل النص فارغاً فيصل
  // الطلب إلى المزوّد بلا جسم ويردّ 422 "Missing html or text field"، فيفشل
  // إرسال رابط إعادة التعيين وإشعار البلاغ بينما ينجح رمز التحقق وحده.
  const text = String(message?.text ?? message?.body ?? '');
  if (!to || !subject) throw new MailSendError('الرسالة ناقصة: المرسل إليه أو الموضوع.', 0);
  if (!text.trim()) throw new MailSendError('الرسالة بلا نص: لا تُرسل رسالة فارغة.', 0);

  if (config.provider === 'console') {
    // ناقل التطوير فقط: النص يظهر في سجل العملية المحلي كي يستطيع الاختبار قراءة الكود.
    console.log(`[mail:console] to=${to} subject=${subject}\n${text}`);
    return { sent: true, provider: 'console', id: null };
  }

  // المفتاح يُقرأ من env هنا فقط، ولا يدخل في كائن الإعداد كي لا يُطبع سهواً.
  return sendWithResend(config, String(env.RESEND_API_KEY || '').trim(), { to, subject, text, replyTo: message?.replyTo });
}

async function sendWithResend(config, apiKey, { to, subject, text, replyTo }) {
  const payload = { from: config.from, to: [to], subject, text };
  if (replyTo) payload.reply_to = replyTo;

  let response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    // رمز الحالة صفر يعني أن الطلب لم يصل المزوّد أصلاً. يُسجَّل ليُفرَّق
    // بين عطل شبكة ورفض من المزوّد، ولا يُسجَّل المفتاح ولا نص الرسالة.
    console.log('mail_send_failed', 'status:0', 'code:network');
    throw new MailSendError(`تعذر الوصول إلى مزوّد البريد: ${error?.message || 'network'}`, 0);
  }

  if (!response.ok) {
    // لا يُعاد نص المزوّد إلى المستخدم: قد يحوي تفاصيل الإعداد.
    // في السجل: رمز الحالة ورمز الخطأ وحدهما، لأن سؤال «مفتاح مرفوض أم نطاق
    // غير مُوثَّق؟» يتوقف على 401 مقابل 403، وقد ضاع مرة لأنهما لم يُكتبا.
    // لا يُكتب المفتاح ولا جسم الرد كاملاً ولا أي نص قد يحمل رابطاً.
    let detail = '';
    let code = '';
    try {
      const body = await response.json();
      code = String(body?.name || body?.code || '').slice(0, 60);
      // نص المزوّد مقصوصاً: جملة واحدة تفرّق بين نطاق غير مُوثَّق ومرسل مرفوض.
      // لا يدخل المفتاح ولا الرابط ولا جسم الرد كاملاً في السجل.
      detail = String(body?.message || body?.name || '').slice(0, 160);
    } catch {
      detail = '';
      code = '';
    }
    console.log('mail_send_failed', `status:${response.status}`, `code:${code || 'unknown'}`, `msg:${detail || 'none'}`);
    throw new MailSendError(`رفض المزوّد الإرسال (${response.status}) ${detail}`.trim(), response.status);
  }

  let id = null;
  try {
    const body = await response.json();
    id = body?.id ? String(body.id) : null;
  } catch {
    id = null;
  }
  // معرّف الرسالة عند المزوّد: ليس سراً، وهو الدليل الوحيد على أن الإرسال
  // قُبل فعلاً. يُكتب مرة واحدة لكل إرسال ناجح.
  console.log('mail_sent', `status:${response.status}`, `id:${id || 'none'}`);
  return { sent: true, provider: 'resend', id };
}
