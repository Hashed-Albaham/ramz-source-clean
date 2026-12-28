p = '/workspace/ramz-qr/src/views/pages.js'
s = open(p).read()

old = """function shell(ctx, { title, description, body, noindex = false, slug = '', extraHead = '' }) {
  const canonical = slug ? `${ctx.base}/p/${slug}` : ctx.base;
  return `<!doctype html>
<html lang="ar" dir="rtl">"""
new = """// لغة الصفحة المستضافة: ما اختاره الزائر، أو لغة صاحب الرمز، لا العربية دائماً.
function hostedLocale(ctx) {
  const chosen = ctx.pageLang || ctx.locale || ctx.lang || 'ar';
  return chosen === 'en' ? 'en' : 'ar';
}

// نص ثابت: ما حرّره المدير في جدول المحتوى أولاً، ثم كتالوج الواجهة.
function textFor(ctx, key, fallback) {
  const fromDb = ctx.texts && ctx.texts[key];
  if (fromDb) return fromDb;
  return fallback;
}

function shell(ctx, { title, description, body, noindex = false, slug = '', extraHead = '' }) {
  const locale = hostedLocale(ctx);
  const dir = locale === 'en' ? 'ltr' : 'rtl';
  const prefix = locale === 'en' ? '/en' : '';
  const canonical = slug ? `${ctx.base}${prefix}/p/${slug}` : ctx.base;
  // التبديل يحمل ?lang= فيُحفظ الاختيار، ولا يمرّ على /r/ فلا يُحتسب مسحة.
  const otherHref = locale === 'en'
    ? `${slug ? `/p/${slug}` : '/'}?lang=ar`
    : `${slug ? `/en/p/${slug}` : '/en/'}?lang=en`;
  const otherLabel = locale === 'en' ? 'العربية' : 'English';
  const otherLang = locale === 'en' ? 'ar' : 'en';
  const footerNote = textFor(ctx, 'hosted.footer.note', locale === 'en' ? 'Hosted page' : 'صفحة مستضافة');
  const reportLabel = textFor(ctx, 'hosted.footer.report', locale === 'en' ? 'Report this page' : 'أبلغ عن هذه الصفحة');
  return `<!doctype html>
<html lang="${locale}" dir="${dir}">"""
assert old in s
s = s.replace(old, new, 1)

old_foot = """<footer class="public-footer">
  <a href="/">${esc(ctx.site.name)}</a> <span class="sep">·</span> صفحة مستضافة
  ${slug ? raw(` <span class="sep">·</span> <a href="/abuse?slug=${esc(slug)}">أبلغ عن هذه الصفحة</a>`) : ''}
</footer>"""
new_foot = """<footer class="public-footer">
  <a href="${prefix || '/'}">${esc(ctx.site.name)}</a> <span class="sep">·</span> ${esc(footerNote)}
  ${slug ? raw(` <span class="sep">·</span> <a href="/abuse?slug=${esc(slug)}">${esc(reportLabel)}</a>`) : ''}
  <a class="btn btn-ghost btn-sm lang-switch" href="${esc(otherHref)}" hreflang="${otherLang}" lang="${otherLang}" rel="alternate">${otherLabel}</a>
</footer>"""
assert old_foot in s
s = s.replace(old_foot, new_foot, 1)

# canonical + alternates
s = s.replace(
    '<link rel="canonical" href="${esc(canonical)}">',
    '<link rel="canonical" href="${esc(canonical)}">\n<link rel="alternate" hreflang="ar" href="${esc(slug ? `${ctx.base}/p/${slug}` : ctx.base)}">\n<link rel="alternate" hreflang="en" href="${esc(slug ? `${ctx.base}/en/p/${slug}` : `${ctx.base}/en/`)}">',
    1,
)
open(p, 'w').write(s)
print('pages.js: hosted locale, switch, content-first text')
