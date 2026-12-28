p = 'src/lib/html.js'
s = open(p).read()

# ---------- statusBadge bilingual ----------
old_badge = """export function statusBadge(status) {
  return status === 'active'
    ? raw('<span class="badge badge-ok">نشط</span>')
    : raw('<span class="badge badge-warn">موقوف</span>');
}"""
new_badge = """// شارة الحالة بلغة الصفحة: عمود إنجليزي لا يحمل كلمة عربية واحدة.
export function statusBadge(status, lang = 'ar') {
  const active = status === 'active';
  const label = active
    ? pick(lang, 'نشط', 'Active')
    : pick(lang, 'موقوف', 'Suspended');
  return raw(`<span class="badge ${active ? 'badge-ok' : 'badge-warn'}">${esc(label)}</span>`);
}"""
assert old_badge in s
s = s.replace(old_badge, new_badge, 1)

# ---------- errorPage bilingual ----------
old_err = """  const messages = {
    400: 'الطلب غير مكتمل أو غير صالح.',
    403: 'انتهت صلاحية النموذج أو أن الطلب غير مصرّح به. أعد تحميل الصفحة وحاول مرة أخرى.',
    404: 'الرابط الذي فتحته غير موجود. ربما حُذف الرمز أو تغيّر عنوانه.',
    405: 'هذه الطريقة غير مدعومة على هذا الرابط.',
    413: 'الطلب كبير جداً.',
    429: 'محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.',
    500: 'حدث خطأ غير متوقع. إعادة المحاولة قد تنجح.',
  };
  const detail = messages[status] || 'حدث خطأ.';"""
new_err = """  // نصوص صفحة الخطأ بلغتين، لأن صفحة 404 تُقرأ أيضاً في الموقع الإنجليزي.
  const messages = {
    400: { ar: 'الطلب غير مكتمل أو غير صالح.', en: 'The request is incomplete or not valid.' },
    403: { ar: 'انتهت صلاحية النموذج أو أن الطلب غير مصرّح به. أعد تحميل الصفحة وحاول مرة أخرى.', en: 'The form expired or the request is not allowed. Reload the page and try again.' },
    404: { ar: 'الرابط الذي فتحته غير موجود. ربما حُذف الرمز أو تغيّر عنوانه.', en: 'That page does not exist. The code may have been deleted or its address changed.' },
    405: { ar: 'هذه الطريقة غير مدعومة على هذا الرابط.', en: 'That method is not supported on this address.' },
    413: { ar: 'الطلب كبير جداً.', en: 'The request is too large.' },
    429: { ar: 'محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.', en: 'Too many attempts in a short time. Wait a minute and try again.' },
    500: { ar: 'حدث خطأ غير متوقع. إعادة المحاولة قد تنجح.', en: 'Something went wrong. Trying again may work.' },
  };
  const entry = messages[status];
  const detail = entry ? pick(ctx.lang, entry.ar, entry.en) : pick(ctx.lang, 'حدث خطأ.', 'Something went wrong.');"""
assert old_err in s
s = s.replace(old_err, new_err, 1)
open(p, 'w').write(s)
print('statusBadge + errorPage bilingual')

# ---------- call sites pass the language ----------
p = 'src/views/admin.js'
s = open(p).read()
s = s.replace('${statusBadge(user.status)}', '${statusBadge(user.status, ctx.lang)}')
open(p, 'w').write(s)
print('admin views pass ctx.lang to statusBadge')
