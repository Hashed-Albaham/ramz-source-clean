// صفحات التحقق بالبريد ودخول جوجل. النصوص كلها من القاموس بمفتاح، فلا سلسلة
// عربية أو إنجليزية مكتوبة داخل القالب.

import { h, raw, page, csrfInput } from '../lib/html.js';
import { makeT } from '../lib/i18n.js';

export function codeErrorText(code, locale = 'ar') {
  const t = makeT(locale);
  return t(`verify.err.${code || 'default'}`);
}

function authShell(title, subtitle, form, footer) {
  return h`
<section class="section">
  <div class="container auth-wrap">
    <div class="card auth-card">
      <h1 class="auth-title">${title}</h1>
      <p class="muted">${subtitle}</p>
      ${form}
      ${footer}
    </div>
  </div>
</section>`;
}

/**
 * شاشة إدخال الكود.
 * @param {object} ctx
 * @param {{email:string, masked:string, error?:string, info?:string, cooldown:number}} options
 */
export function verifyPage(ctx, { masked, error = '', info = '', cooldown = 60 } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  const alert = error
    ? h`<div class="alert alert-err" role="alert">${codeErrorText(error, ctx.locale)}</div>`
    : (info ? h`<div class="alert alert-ok" role="status">${info}</div>` : raw(''));

  const form = h`
${alert}
<form method="post" action="/verify" class="form">
  ${csrfInput(ctx)}
  <label class="field">
    <span class="field-label">${t('auth.verify.codeLabel')}</span>
    <input class="input input-mono" type="text" name="code" inputmode="numeric" autocomplete="one-time-code"
           pattern="[0-9]{6}" maxlength="6" required autofocus placeholder="000000" dir="ltr">
    <span class="hint">${t('auth.verify.hint', { email: masked })}</span>
  </label>
  <button class="btn btn-primary btn-block" type="submit">${t('auth.verify.submit')}</button>
</form>`;

  const footer = h`
<form method="post" action="/verify/resend" class="form mt-24">
  ${csrfInput(ctx)}
  <button class="btn btn-ghost btn-block" type="submit">${t('auth.verify.resend')}</button>
  <span class="hint center">${t('auth.verify.resendHint', { n: cooldown })}</span>
</form>
<form method="post" action="/logout" class="form mt-24">
  ${csrfInput(ctx)}
  <button class="btn btn-ghost btn-block" type="submit">${t('auth.verify.switch')}</button>
</form>`;

  return page(ctx, {
    title: t('auth.verify.metaTitle'),
    description: t('auth.verify.metaDesc'),
    body: authShell(t('auth.verify.title'), t('auth.verify.sub'), form, footer),
    noindex: true,
    canonicalPath: '/verify',
  });
}

/** حالة: التحقق مطلوب لكن البريد غير موصول بهذه النسخة. */
export function verifyUnavailable(ctx, { masked } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  const body = h`
<section class="section">
  <div class="container auth-wrap">
    <div class="card auth-card">
      <h1 class="auth-title">${t('auth.mailOff.title')}</h1>
      <p class="muted">${t('auth.mailOff.body', { email: masked || t('auth.email') })}</p>
      <p class="small muted">${t('auth.mailOff.note')}</p>
      <p class="mt-24"><a class="btn btn-primary btn-block" href="/app">${t('auth.mailOff.cta')}</a></p>
    </div>
  </div>
</section>`;
  return page(ctx, {
    title: t('auth.mailOff.title'),
    description: t('auth.mailOff.metaDesc'),
    body,
    noindex: true,
    canonicalPath: '/verify',
  });
}

/** حالة: دخول جوجل غير مُعدّ. */
export function googleUnavailable(ctx) {
  const t = ctx.t || makeT(ctx.locale);
  const body = h`
<section class="section">
  <div class="container auth-wrap">
    <div class="card auth-card">
      <h1 class="auth-title">${t('auth.googleOff.title')}</h1>
      <p class="muted">${t('auth.googleOff.body')}</p>
      <p class="small muted">${t('auth.googleOff.note')}</p>
      <p class="mt-24"><a class="btn btn-primary btn-block" href="/login">${t('auth.googleOff.cta')}</a></p>
    </div>
  </div>
</section>`;
  return page(ctx, {
    title: t('auth.googleOff.title'),
    description: t('auth.googleOff.metaDesc'),
    body,
    noindex: true,
    canonicalPath: '/login',
  });
}

export function googleLinkFailed(ctx, { code = '' } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  const known = ['state_invalid', 'exchange_failed', 'identity_invalid', 'email_unverified',
    'linked_elsewhere', 'suspended', 'not_configured', 'cancelled'];
  const message = t(`auth.googleFail.${known.includes(code) ? code : 'default'}`);
  const body = h`
<section class="section">
  <div class="container auth-wrap">
    <div class="card auth-card">
      <h1 class="auth-title">${t('auth.googleFail.title')}</h1>
      <p class="muted">${message}</p>
      <p class="mt-24"><a class="btn btn-primary btn-block" href="/login">${t('auth.googleFail.back')}</a></p>
    </div>
  </div>
</section>`;
  return page(ctx, {
    title: t('auth.googleFail.title'),
    description: t('auth.googleFail.metaDesc'),
    body,
    noindex: true,
    canonicalPath: '/login',
  });
}

// زر جوجل + فاصل «أو». يُستدعى من صفحتي الدخول والتسجيل فقط حين يكون جوجل مُعدّاً.
export function googleBlock(ctx, { action = '' } = {}) {
  const t = ctx.t || makeT(ctx.locale);
  return h`
<div class="mt-24">
  <a class="btn btn-google btn-block" href="/auth/google">${action || t('auth.google.login')}</a>
  <p class="center small muted mt-24">${t('auth.google.or')}</p>
</div>`;
}
