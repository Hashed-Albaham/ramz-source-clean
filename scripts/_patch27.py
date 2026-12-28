import re

p = 'src/lib/html.js'
s = open(p).read()

start = s.index('const FLASH_OK = {')
end = s.index('export function flashBlock(ctx) {')
old_block = s[start:end]

new_block = '''// رسائل اللوحة بلغتين: كل مفتاح يحمل نصه العربي ونصه الإنجليزي، والاختيار
// بلغة الصفحة. لا تظهر جملة عربية وسط صفحة إنجليزية.
const FLASH_OK = {
  welcome: { ar: 'تم إنشاء حسابك. ابدأ بأول رمز لك.', en: 'Your account is ready. Start with your first code.' },
  login_ok: { ar: 'تم تسجيل الدخول.', en: 'You are signed in.' },
  logged_out: { ar: 'تم تسجيل الخروج.', en: 'You are signed out.' },
  code_created: { ar: 'تم إنشاء الرمز.', en: 'Code created.' },
  code_updated: { ar: 'تم تحديث الرمز.', en: 'Code updated.' },
  code_deleted: { ar: 'تم حذف الرمز.', en: 'Code deleted.' },
  code_enabled: { ar: 'الرمز منشور الآن.', en: 'The code is published.' },
  code_disabled: { ar: 'تم إيقاف نشر الرمز.', en: 'The code is unpublished.' },
  profile_saved: { ar: 'تم حفظ بيانات الحساب.', en: 'Account details saved.' },
  password_changed: { ar: 'تم تغيير كلمة المرور، وأُغلقت الجلسات الأخرى.', en: 'Password changed, and other sessions were signed out.' },
  reset_sent: { ar: 'إذا كان البريد مسجّلاً فسيصل رابط إعادة التعيين. الرابط صالح ساعة واحدة.', en: 'If that address is registered, a reset link is on its way. The link works for one hour.' },
  reset_done: { ar: 'تم تعيين كلمة المرور. سجّل الدخول من جديد.', en: 'Password set. Sign in again.' },
  plan_requested: { ar: 'تم إرسال طلب الترقية. سيُفعَّل بعد المراجعة.', en: 'Upgrade request sent. It activates once it is reviewed.' },
  admin_plan_set: { ar: 'تم تحديث خطة المستخدم.', en: 'The user\\'s plan was updated.' },
  admin_user_suspended: { ar: 'تم إيقاف الحساب، ورموزه توقفت.', en: 'Account suspended, and its codes stopped.' },
  admin_user_activated: { ar: 'تم تنشيط الحساب.', en: 'Account reactivated.' },
  admin_request_approved: { ar: 'تمت الموافقة وتفعيل الخطة.', en: 'Approved, and the plan is active.' },
  admin_request_rejected: { ar: 'تم رفض الطلب.', en: 'Request declined.' },
  admin_password_reset: { ar: 'أُنشئ رابط إعادة تعيين. تجده في صندوق البريد.', en: 'A reset link was created. It is in the outbox.' },
  setup_done: { ar: 'تم إنشاء حساب الإدارة. سجّل الدخول.', en: 'The admin account is created. Sign in.' },
  email_verified: { ar: 'تم تأكيد بريدك. الحساب مكتمل الآن.', en: 'Email confirmed. Your account is complete.' },
  code_sent: { ar: 'أرسلنا كوداً جديداً إلى بريدك.', en: 'A new code is on its way to your email.' },
  google_ok: { ar: 'تم الدخول بحساب جوجل.', en: 'Signed in with Google.' },
  report_actioned: { ar: 'تم إيقاف الرمز بعد البلاغ.', en: 'The reported code was taken down.' },
  report_dismissed: { ar: 'تم رفض البلاغ.', en: 'Report dismissed.' },
  block_added: { ar: 'أُضيف النمط إلى قائمة الحجب.', en: 'Pattern added to the blocklist.' },
  block_removed: { ar: 'رُفع الحجب عن النمط.', en: 'Pattern removed from the blocklist.' },
  content_saved: { ar: 'حُفظ المحتوى.', en: 'Content saved.' },
  plan_saved: { ar: 'حُفظت الخطة.', en: 'Plan saved.' },
};

const FLASH_ERR = {
  invalid_credentials: { ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', en: 'That email and password do not match.' },
  invalid_email: { ar: 'صيغة البريد الإلكتروني غير صحيحة.', en: 'That email address is not valid.' },
  email_taken: { ar: 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول.', en: 'That email is already registered. Try signing in.' },
  weak_password: { ar: 'كلمة المرور قصيرة: ٨ أحرف على الأقل.', en: 'Password too short: eight characters at least.' },
  password_mismatch: { ar: 'كلمتا المرور غير متطابقتين.', en: 'The two passwords do not match.' },
  limit: { ar: 'وصلت إلى حد خطتك. احذف رمزاً أو اطلب الترقية.', en: 'You have reached your plan limit. Delete a code or request an upgrade.' },
  not_found: { ar: 'العنصر المطلوب غير موجود.', en: 'That item was not found.' },
  invalid_token: { ar: 'الرابط غير صالح أو منتهي الصلاحية.', en: 'That link is invalid or has expired.' },
  suspended: { ar: 'هذا الحساب موقوف. تواصل مع الإدارة.', en: 'This account is suspended. Contact support.' },
  rate_limited: { ar: 'محاولات كثيرة في وقت قصير. انتظر قليلاً ثم أعد المحاولة.', en: 'Too many attempts in a short time. Wait a moment and try again.' },
  same_password: { ar: 'كلمة المرور الجديدة مطابقة للحالية.', en: 'The new password is the same as the current one.' },
  bad_request: { ar: 'الطلب غير مكتمل.', en: 'The request was incomplete.' },
  setup_closed: { ar: 'الإعداد تم بالفعل. سجّل الدخول.', en: 'Setup is already done. Sign in.' },
  verify_required: { ar: 'أكّد بريدك أولاً لإكمال الحساب.', en: 'Confirm your email first to finish the account.' },
  google_unavailable: { ar: 'دخول جوجل غير مُفعّل في هذه النسخة.', en: 'Google sign-in is not enabled in this release.' },
  google_cancelled: { ar: 'أُلغيت محاولة الدخول بجوجل.', en: 'Google sign-in was cancelled.' },
  report_note_required: { ar: 'رفض البلاغ يحتاج سبباً مكتوباً.', en: 'Dismissing a report needs a written reason.' },
  block_invalid: { ar: 'النمط غير صالح: المضيف يحتاج نقطة على الأقل، وبداية العنوان تبدأ بـ http.', en: 'That pattern is not valid: a host needs at least one dot, and a URL prefix starts with http.' },
  invalid_text: { ar: 'النص غير صالح: املأ لغة واحدة على الأقل.', en: 'That text is not valid: fill in at least one language.' },
  invalid_url: { ar: 'الرابط غير صالح: مسار داخلي يبدأ بشرطة مائلة واحدة.', en: 'That link is not valid: an internal path starts with a single slash.' },
  signup_closed: { ar: 'التسجيل مغلق حالياً.', en: 'Registration is closed right now.' },
};

'''

s = s[:start] + new_block + s[end:]

old_flash = """  if (ok && FLASH_OK[ok]) parts.push(h`<div class="alert alert-ok" role="status">${FLASH_OK[ok]}</div>`);
  if (err && FLASH_ERR[err]) parts.push(h`<div class="alert alert-err" role="alert">${FLASH_ERR[err]}</div>`);"""
new_flash = """  const message = (table, key) => (table[key] ? pick(ctx.lang, table[key].ar, table[key].en) : '');
  const okText = ok ? message(FLASH_OK, ok) : '';
  const errText = err ? message(FLASH_ERR, err) : '';
  if (okText) parts.push(h`<div class="alert alert-ok" role="status">${okText}</div>`);
  if (errText) parts.push(h`<div class="alert alert-err" role="alert">${errText}</div>`);"""
assert old_flash in s
s = s.replace(old_flash, new_flash, 1)

# import pick
if "from './i18n.js'" not in s:
    s = s.replace("import { esc, raw } from './html-internals.js';", "import { esc, raw } from './html-internals.js';", 1)
    # fall back: add import at top after first import line
    lines = s.split('\n')
    for i, line in enumerate(lines):
        if line.startswith('import '):
            continue
        lines.insert(i, "import { pick } from './i18n.js';")
        break
    s = '\n'.join(lines)
open(p, 'w').write(s)
print('flash messages bilingual')
