import re

# ================= html.js: shared shell language control =================
p = 'src/lib/html.js'
s = open(p).read()

old_header = """  return h`<header class="site-header">
  <div class="container header-inner">"""
new_header = """  // مبدّل اللغة في الهيكل المشترك: يظهر على كل لوحة بالبناء، لا بإضافته سبع
  // مرات. الوجهة هي نفس الصفحة باللغة الأخرى، مع بقاء معاملات العنوان.
  const otherLang = ctx.lang === 'en' ? 'ar' : 'en';
  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const query = ctx.url?.search || '';
  const switchHref = ctx.lang === 'en' ? `${here}${query}` : `/en${here}${query}`;
  const switchLabel = ctx.lang === 'en' ? 'العربية' : 'English';
  const langSwitch = `<a class="btn btn-ghost btn-sm lang-switch" href="${esc(switchHref)}" hreflang="${otherLang}" lang="${otherLang}" rel="alternate">${switchLabel}</a>`;

  return h`<header class="site-header">
  <div class="container header-inner">"""
assert old_header in s
s = s.replace(old_header, new_header, 1)

old_actions = """    <div class="header-actions">${actions}</div>"""
new_actions = """    <div class="header-actions">${raw(langSwitch)}${actions}</div>"""
assert old_actions in s
s = s.replace(old_actions, new_actions, 1)

# footer: second control, so a visitor who scrolled to the end finds it too
old_foot = """function footer(ctx) {
  const year = new Date().getUTCFullYear();"""
new_foot = """function footer(ctx) {
  const year = new Date().getUTCFullYear();
  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const switchHref = ctx.lang === 'en' ? here : `/en${here}`;
  const switchLabel = ctx.lang === 'en' ? 'العربية' : 'English';"""
assert old_foot in s
s = s.replace(old_foot, new_foot, 1)
open(p, 'w').write(s)
print('html.js: language control in header')

# ================= pages.js: hosted shell, language, texts =================
p = 'src/views/pages.js'
s = open(p).read()

s = s.replace(
    "import { currencySymbol, initials } from '../lib/types.js';",
    "import { currencySymbol, initials } from '../lib/types.js';\nimport { defaultFor } from '../lib/content-keys.js';",
    1)

old_shell_head = """function shell(ctx, { title, description, body, noindex = false, slug = '', extraHead = '' }) {
  const canonical = slug ? `${ctx.base}/p/${slug}` : ctx.base;
  return `<!doctype html>
<html lang="ar" dir="rtl">"""
new_shell_head = """// لغة الصفحة المستضافة: ما اختاره الزائر أو لغة صاحب الرمز، لا العربية دائماً.
function hostedLang(ctx) {
  const chosen = ctx.pageLang || ctx.lang || 'ar';
  return chosen === 'en' ? 'en' : 'ar';
}

// نص ثابت من كتالوج المحتوى بلغة الصفحة، مع النص الافتراضي إن لم يحرّره المدير.
function textOf(ctx, key) {
  const lang = hostedLang(ctx);
  return (ctx.texts && ctx.texts[key]) || defaultFor(key, lang);
}

function shell(ctx, { title, description, body, noindex = false, slug = '', extraHead = '' }) {
  const lang = hostedLang(ctx);
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const prefix = lang === 'en' ? '/en' : '';
  const canonical = slug ? `${ctx.base}${prefix}/p/${slug}` : ctx.base;
  // التبديل يعيد رسم الصفحة نفسها باللغة الأخرى، ولا يمسّ وجهة الرمز ولا
  // عدّاد المسحات: لا يمرّ على /r/ ولا ينشئ حدث مسح.
  const otherHref = lang === 'en'
    ? (slug ? `/p/${slug}` : '/')
    : (slug ? `/en/p/${slug}` : '/en/');
  const otherLabel = lang === 'en' ? 'العربية' : 'English';
  const otherLang = lang === 'en' ? 'ar' : 'en';
  return `<!doctype html>
<html lang="${lang}" dir="${dir}">"""
assert old_shell_head in s
s = s.replace(old_shell_head, new_shell_head, 1)

# canonical + alternates
s = s.replace(
    """<link rel="canonical" href="${esc(canonical)}">""",
    """<link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="ar" href="${esc(slug ? `${ctx.base}/p/${slug}` : ctx.base)}">
<link rel="alternate" hreflang="en" href="${esc(slug ? `${ctx.base}/en/p/${slug}` : `${ctx.base}/en/`)}">""",
    1)

# footer of hosted page: language switch + editable labels
old_foot = """<footer class="public-footer">
  <a href="/">${esc(ctx.site.name)}</a> <span class="muted">· صفحة مستضافة</span>
  ${slug ? raw(` · <a href="/abuse?slug=${esc(slug)}">أبلغ عن هذه الصفحة</a>`) : ''}
</footer>"""
new_foot = """<footer class="public-footer">
  <a href="${prefix || '/'}">${esc(ctx.site.name)}</a> <span class="muted">· ${esc(textOf(ctx, 'hosted.footer.note'))}</span>
  ${slug ? raw(` · <a href="/abuse?slug=${esc(slug)}">${esc(textOf(ctx, 'hosted.footer.report'))}</a>`) : ''}
  <a class="btn btn-ghost btn-sm lang-switch" href="${esc(otherHref)}" hreflang="${otherLang}" lang="${otherLang}" rel="alternate">${otherLabel}</a>
</footer>"""
assert old_foot in s
s = s.replace(old_foot, new_foot, 1)
open(p, 'w').write(s)
print('pages.js: hosted shell bilingual')
