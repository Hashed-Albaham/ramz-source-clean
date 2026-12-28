import re

# ---------- html.js: titles by key, bilingual ----------
p = 'src/lib/html.js'
s = open(p).read()

anchor = "export function errorPage(ctx, status, title) {"
assert anchor in s
titles = """// عناوين صفحات الخطأ بلغتين: لا عنوان عربي فوق نص إنجليزي.
export const ERROR_TITLES = {
  code_not_found: { ar: 'الرمز غير موجود', en: 'Code not found' },
  account_suspended: { ar: 'الحساب موقوف', en: 'Account suspended' },
  invalid_link: { ar: 'رابط غير صالح', en: 'Invalid link' },
  user_not_found: { ar: 'المستخدم غير موجود', en: 'User not found' },
  file_not_found: { ar: 'الملف غير موجود', en: 'File not found' },
  request_refused: { ar: 'الطلب مرفوض', en: 'Request refused' },
  signup_closed: { ar: 'التسجيل مغلق في هذه النسخة', en: 'Registration is closed in this release' },
  admin_only: { ar: 'الإدارة فقط', en: 'Admins only' },
  method_not_allowed: { ar: 'طريقة غير مسموحة', en: 'Method not allowed' },
  page_not_found: { ar: 'الصفحة غير موجودة', en: 'Page not found' },
  plan_not_found: { ar: 'الخطة غير موجودة', en: 'Plan not found' },
  report_not_found: { ar: 'البلاغ غير موجود', en: 'Report not found' },
  design_invalid: { ar: 'التصميم مرفوض', en: 'Design refused' },
};

"""
s = s.replace(anchor, titles + anchor, 1)

old_line = "  const detail = entry ? pick(ctx.lang, entry.ar, entry.en) : pick(ctx.lang, 'حدث خطأ.', 'Something went wrong.');"
new_line = """  const detail = entry ? pick(ctx.lang, entry.ar, entry.en) : pick(ctx.lang, 'حدث خطأ.', 'Something went wrong.');
  const heading = ERROR_TITLES[title]
    ? pick(ctx.lang, ERROR_TITLES[title].ar, ERROR_TITLES[title].en)
    : (typeof title === 'string' && !/[\u0600-\u06FF]/.test(title) ? title : pick(ctx.lang, 'حدث خطأ', 'Something went wrong'));"""
assert old_line in s
s = s.replace(old_line, new_line, 1)

# use the resolved heading in the markup
old_h1 = "    <h1>${title}</h1>"
assert old_h1 in s
s = s.replace(old_h1, "    <h1>${heading}</h1>", 1)
open(p, 'w').write(s)
print('html.js: bilingual error titles')

# ---------- index.js: Arabic titles become keys ----------
p = 'src/index.js'
s = open(p).read()
mapping = {
    "'الرمز غير موجود'": "'code_not_found'",
    "'الحساب موقوف'": "'account_suspended'",
    "'رابط غير صالح'": "'invalid_link'",
    "'المستخدم غير موجود'": "'user_not_found'",
    "'الملف غير موجود'": "'file_not_found'",
    "'الطلب مرفوض'": "'request_refused'",
    "'التسجيل مغلق في هذه النسخة'": "'signup_closed'",
    "'الإدارة فقط'": "'admin_only'",
    "'طريقة غير مسموحة'": "'method_not_allowed'",
    "'الصفحة غير موجودة'": "'page_not_found'",
    "'الخطة غير موجودة'": "'plan_not_found'",
    "'البلاغ غير موجود'": "'report_not_found'",
}
count = 0
for ar, key in mapping.items():
    count += s.count(ar)
    s = s.replace(ar, key)
open(p, 'w').write(s)
print('index.js: replaced', count, 'Arabic titles with keys')

# ---------- other views may pass titles too ----------
for path in ['src/views/admin.js', 'src/views/app.js', 'src/views/public.js', 'src/views/abuse.js', 'src/views/auth.js']:
    try:
        v = open(path).read()
    except FileNotFoundError:
        continue
    changed = 0
    for ar, key in mapping.items():
        changed += v.count(ar)
        v = v.replace(ar, key)
    if changed:
        open(path, 'w').write(v)
        print('replaced in', path, changed)
