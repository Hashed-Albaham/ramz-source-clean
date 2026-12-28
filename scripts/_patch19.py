p = 'src/index.js'
s = open(p).read()
old = """get(/^\\/qr-demo\\.png$/, async (ctx) => {
  const png = await qrPng(`${ctx.base}/signup`, { scale: 8 });"""
new = """// رمز الصفحة الرئيسية يقود إلى قائمة تجريبية منشورة فعلاً، لا إلى صفحة
// التسجيل: الوعد في الشرح أن المسح يفتح قائمة، فيجب أن يفتح قائمة.
export const DEMO_MENU_SLUG = 'demomenu';

get(/^\\/qr-demo\\.png$/, async (ctx) => {
  const png = await qrPng(`${ctx.base}/r/${DEMO_MENU_SLUG}`, { scale: 8 });"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('qr-demo encodes the published demo menu')

p = 'src/views/public.js'
s = open(p).read()
old_v = """        <div class="qr-frame"><img src="/qr-demo.png" width="220" height="220" alt="رمز QR تجريبي يقود إلى صفحة التسجيل"></div>
        <div class="qr-caption">
          <span class="badge badge-ok">يعمل</span>
          <span class="muted small">امسح الرمز ليأخذك إلى التسجيل</span>
        </div>"""
new_v = """        <div class="qr-frame"><img src="/qr-demo.png" width="220" height="220" alt="رمز QR تجريبي يقود إلى قائمة مطعم"></div>
        <div class="qr-caption">
          <span class="badge badge-ok">يعمل</span>
          <span class="muted small">امسح الرمز لتفتح قائمة المطعم التجريبية</span>
        </div>
        <p class="muted small" dir="ltr">ramz.page/r/demomenu</p>"""
assert old_v in s
s = s.replace(old_v, new_v, 1)
open(p, 'w').write(s)
print('hero caption matches what the code opens')
