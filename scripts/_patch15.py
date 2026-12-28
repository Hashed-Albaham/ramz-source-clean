p = 'src/index.js'
s = open(p).read()

# 1) constants + helpers near rl()
anchor = """// تحويل يحافظ على لغة الصفحة التي أرسل منها المستخدم النموذج.
function rl(ctx, path) {
  return redirect(lp(ctx, path));
}"""
assert anchor in s
helpers = anchor + """

// لغة مختارة محفوظة: تُحفظ في كوكي فتحسم اللغة قبل لغة المتصفح، فالمستخدم
// الذي اختار الإنجليزية لا يعود إلى العربية عند أول نقرة.
const LANG_COOKIE = 'lang';
const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// المسارات التي تُعرض بلغة: التوجيه بينها وبين نسختها المترجمة آمن.
// مسارات الرموز والوسائط لا تُمسّ، فحمولة QR ووجهة الرمز لا تتغير بلغة الزائر.
const LOCALIZABLE = /^\\/(?:$|pricing\\/?$|login\\/?$|signup\\/?$|forgot\\/?$|verify\\/?$|reset\\/|app(?:\\/|$)|billing\\/?$|account\\/?$|admin(?:\\/|$)|abuse\\/?$|privacy\\/?$|terms\\/?$|acceptable-use\\/?$)/;

function langCookie(value) {
  return `${LANG_COOKIE}=${value}; Path=/; Max-Age=${LANG_COOKIE_MAX_AGE}; SameSite=Lax`;
}"""
s = s.replace(anchor, helpers, 1)

# 2) in buildContext: read the stored choice
old_ctx = """    lang,
    langExplicit,
    path,"""
new_ctx = """    lang,
    langExplicit,
    // اللغة المختارة المحفوظة، تُقرأ حين لا يحمل العنوان بادئة لغة.
    storedLang: cookies[LANG_COOKIE] === 'en' ? 'en' : (cookies[LANG_COOKIE] === 'ar' ? 'ar' : ''),
    path,"""
assert old_ctx in s
s = s.replace(old_ctx, new_ctx, 1)
open(p, 'w').write(s)
print('index.js: language cookie helpers + storedLang')
