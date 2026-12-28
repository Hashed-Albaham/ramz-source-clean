import re

# ---------- html.js: localized form actions + lp helper ----------
p = 'src/lib/html.js'
s = open(p).read()

helper = '''
/**
 * مسار داخلي بلغة الصفحة: الصفحة العربية على الجذر، والإنجليزية تحت /en.
 * كل نموذج أو تحويل ينشأ على صفحة مُعرَّبة يمرّ من هنا، فلا يعود المستخدم
 * إلى لغة أخرى بعد إرسال نموذج.
 */
export function lp(ctx, path) {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return ctx && ctx.lang === 'en' ? `/en${clean}` : clean;
}

'''
anchor = "export function page(ctx, options) {"
assert anchor in s
s = s.replace(anchor, helper + anchor, 1)

# localize every form action in the rendered page for the English tree
old_tail = """  return `<!doctype html>
<html lang="${ctx.lang === 'en' ? 'en' : 'ar'}" dir="${ctx.lang === 'en' ? 'ltr' : 'rtl'}">"""
assert old_tail in s
s = s.replace(old_tail, """  const rendered = `<!doctype html>
<html lang="${ctx.lang === 'en' ? 'en' : 'ar'}" dir="${ctx.lang === 'en' ? 'ltr' : 'rtl'}">""", 1)

old_end = """<script src="/assets/app.js" defer></script>
</body>
</html>`;
}

export function errorPage(ctx, status, title) {"""
assert old_end in s
s = s.replace(old_end, """<script src="/assets/app.js" defer></script>
</body>
</html>`;

  // على الصفحة الإنجليزية، كل نموذج يرسل إلى مساره الإنجليزي: لا يعود
  // المستخدم إلى العربية بعد إرسال نموذج الدخول أو التسجيل.
  return ctx.lang === 'en'
    ? rendered.replace(/action="\\/(?!\\/|en\\/)/g, 'action="/en/')
    : rendered;
}

export function errorPage(ctx, status, title) {""", 1)
open(p, 'w').write(s)
print('html.js: lp + localized form actions')

# ---------- index.js: localized redirects for auth routes ----------
p = 'src/index.js'
s = open(p).read()

s = s.replace("import { CONTENT_KEYS } from './lib/content-keys.js';",
              "import { CONTENT_KEYS } from './lib/content-keys.js';\nimport { lp } from './lib/html.js';", 1)

# define rl right after the imports block: put it before buildContext
anchor = "async function buildContext(request, env, url) {"
assert anchor in s
s = s.replace(anchor, """// تحويل يحافظ على لغة الصفحة التي أرسل منها المستخدم النموذج.
function rl(ctx, path) {
  return redirect(lp(ctx, path));
}

""" + anchor, 1)

for prefix in ["'/login", "`/login", "'/signup", "`/signup", "'/forgot", "`/forgot",
               "'/reset", "`/reset", "'/verify", "`/verify", "'/logout", "`/logout"]:
    s = s.replace(f"redirect({prefix}", f"rl(ctx, {prefix}")

open(p, 'w').write(s)
print('index.js: localized redirects')
