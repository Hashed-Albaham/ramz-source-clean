p = '/workspace/ramz-qr/src/views/pages.js'
s = open(p).read()

old = """export function renderUnavailable(ctx, slug, reason) {"""
new = """// code صف الرمز حين يكون معروفاً: صفحة الإيقاف تُبقي اسم النشاط وطريق تواصل،
// فلا يرى الزائر صفحة بلا هوية ولا يعرف ما يفعل.
export function renderUnavailable(ctx, slug, reason, code = null) {"""
assert old in s
s = s.replace(old, new, 1)

old_body = """  const body = h`
<article class="public-card pub-unavailable">
  <div class="pub-avatar pub-avatar-muted" aria-hidden="true">؟</div>
  <h1 class="pub-title">${title}</h1>
  <p class="pub-sub">${detail}</p>
  <p class="pub-note">${ctx.site.name}</p>
</article>`;"""
new_body = """  const business = code && code.name ? String(code.name) : '';
  const contact = code && code.owner_email ? String(code.owner_email) : '';
  const body = h`
<article class="public-card pub-unavailable">
  <div class="pub-avatar pub-avatar-muted" aria-hidden="true">؟</div>
  <h1 class="pub-title">${title}</h1>
  ${business ? h`<p class="pub-sub">${business}</p>` : ''}
  <p class="pub-sub">${detail}</p>
  ${contact ? h`<p class="pub-note"><a href="mailto:${contact}">${contact}</a></p>` : ''}
  <p class="pub-note">${ctx.site.name}</p>
</article>`;"""
assert old_body in s
s = s.replace(old_body, new_body, 1)
open(p, 'w').write(s)
print('renderUnavailable keeps the business name and a contact route')

# index.js: pass the code row at the six call sites, and expose ctx.t
p = '/workspace/ramz-qr/src/index.js'
s = open(p).read()
before = s.count("renderUnavailable(ctx, params[0], '")
s = s.replace("renderUnavailable(ctx, params[0], 'missing')", "renderUnavailable(ctx, params[0], 'missing', code)")
s = s.replace("renderUnavailable(ctx, params[0], 'suspended')", "renderUnavailable(ctx, params[0], 'suspended', code)")
s = s.replace("renderUnavailable(ctx, params[0], 'disabled')", "renderUnavailable(ctx, params[0], 'disabled', code)")
print('renderUnavailable call sites updated:', before)

old_ctx = "    locale: lang,"
new_ctx = "    locale: lang,\n    // مترجم الكتالوج: تستخدمه واجهات الواجهة الجديدة بلا وسيط\n    t: i18n.makeT(lang),"
assert old_ctx in s
s = s.replace(old_ctx, new_ctx, 1)

if "import * as i18n from './lib/i18n.js';" not in s:
    s = s.replace("import * as contentLib from './lib/content.js';",
                  "import * as contentLib from './lib/content.js';\nimport * as i18n from './lib/i18n.js';", 1)
open(p, 'w').write(s)
print('ctx.t added')
