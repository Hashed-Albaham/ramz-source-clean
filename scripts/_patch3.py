p = 'src/views/pages.js'
s = open(p).read()

def rep(old, new, count=1):
    global s
    assert old in s, old[:70]
    s = s.replace(old, new, count)

# ---- card page
rep("""  if (data.phone) actions.push(h`<a class="btn btn-primary btn-block" href="tel:${data.phone.replace(/\\s/g, '')}">اتصال</a>`);
  if (data.email) actions.push(h`<a class="btn btn-outline btn-block" href="mailto:${data.email}">بريد</a>`);
  if (data.website) actions.push(h`<a class="btn btn-outline btn-block" href="${data.website}" rel="noopener nofollow" target="_blank">الموقع</a>`);""",
"""  if (data.phone) actions.push(h`<a class="btn btn-primary btn-block" href="tel:${data.phone.replace(/\\s/g, '')}">${textOf(ctx, 'hosted.card.call')}</a>`);
  if (data.email) actions.push(h`<a class="btn btn-outline btn-block" href="mailto:${data.email}">${textOf(ctx, 'hosted.card.email')}</a>`);
  if (data.website) actions.push(h`<a class="btn btn-outline btn-block" href="${data.website}" rel="noopener nofollow" target="_blank">${textOf(ctx, 'hosted.card.website')}</a>`);""")

rep("""  if (data.phone) rows.push(h`<div class="pub-row"><dt>الهاتف</dt><dd dir="ltr">${data.phone}</dd></div>`);
  if (data.email) rows.push(h`<div class="pub-row"><dt>البريد</dt><dd dir="ltr">${data.email}</dd></div>`);
  if (data.website) rows.push(h`<div class="pub-row"><dt>الموقع</dt><dd dir="ltr">${data.website}</dd></div>`);""",
"""  if (data.phone) rows.push(h`<div class="pub-row"><dt>${textOf(ctx, 'hosted.card.phone')}</dt><dd dir="ltr">${data.phone}</dd></div>`);
  if (data.email) rows.push(h`<div class="pub-row"><dt>${textOf(ctx, 'hosted.card.emailLabel')}</dt><dd dir="ltr">${data.email}</dd></div>`);
  if (data.website) rows.push(h`<div class="pub-row"><dt>${textOf(ctx, 'hosted.card.websiteLabel')}</dt><dd dir="ltr">${data.website}</dd></div>`);""")

rep("""    title: data.full_name || 'بطاقة تعريف',
    description: meta || 'بطاقة تعريف رقمية',""",
"""    title: data.full_name || textOf(ctx, 'hosted.card.title'),
    description: meta || textOf(ctx, 'hosted.card.title'),""")

# ---- links page
rep("""    title: data.title || 'روابط',
    description: data.subtitle || 'صفحة روابط',""",
"""    title: data.title || textOf(ctx, 'hosted.links.title'),
    description: data.subtitle || textOf(ctx, 'hosted.links.title'),""")

# ---- menu page
rep("""    title: data.title || code.name || 'قائمة',""",
"""    title: data.title || code.name || textOf(ctx, 'hosted.menu.title'),""")

# ---- wifi page
rep("""  const encryptionLabel = { WPA: 'WPA / WPA2', WEP: 'WEP', nopass: 'بلا كلمة مرور' }[data.encryption] || 'WPA';""",
"""  const encryptionLabel = { WPA: 'WPA / WPA2', WEP: 'WEP', nopass: textOf(ctx, 'hosted.wifi.open') }[data.encryption] || 'WPA';""")
rep("""  <p class="pub-sub">شبكة الضيوف</p>
  <p class="pub-note">امسح الرمز بكاميرا الهاتف ليتصل جهازك بالشبكة مباشرة، أو أدخل البيانات يدوياً.</p>""",
"""  <p class="pub-sub">${textOf(ctx, 'hosted.wifi.guest')}</p>
  <p class="pub-note">${textOf(ctx, 'hosted.wifi.note')}</p>""")
rep("""    <div class="pub-row"><dt>اسم الشبكة</dt><dd dir="ltr">${data.ssid}</dd></div>""",
"""    <div class="pub-row"><dt>${textOf(ctx, 'hosted.wifi.ssid')}</dt><dd dir="ltr">${data.ssid}</dd></div>""")
rep("""      <dt>كلمة المرور</dt>""", """      <dt>${textOf(ctx, 'hosted.wifi.password')}</dt>""")
rep("""<button class="btn btn-ghost btn-sm" type="button" data-copy="${data.password}">نسخ</button>""",
"""<button class="btn btn-ghost btn-sm" type="button" data-copy="${data.password}">${textOf(ctx, 'hosted.wifi.copy')}</button>""")
rep("""    <div class="pub-row"><dt>التشفير</dt><dd>${encryptionLabel}</dd></div>""",
"""    <div class="pub-row"><dt>${textOf(ctx, 'hosted.wifi.encryption')}</dt><dd>${encryptionLabel}</dd></div>""")
rep("""    title: `شبكة ${data.ssid}`,
    description: 'بيانات شبكة الواي فاي',""",
"""    title: `${data.ssid} · ${textOf(ctx, 'hosted.wifi.title')}`,
    description: textOf(ctx, 'hosted.wifi.title'),""")

# ---- vcard page
rep("""    ['الهاتف', data.phone, 'ltr'],
    ['البريد', data.email, 'ltr'],
    ['الموقع', data.website, 'ltr'],
    ['العنوان', data.address, 'rtl'],
    ['ملاحظة', data.note, 'rtl'],""",
"""    [textOf(ctx, 'hosted.card.phone'), data.phone, 'ltr'],
    [textOf(ctx, 'hosted.card.emailLabel'), data.email, 'ltr'],
    [textOf(ctx, 'hosted.card.websiteLabel'), data.website, 'ltr'],
    [textOf(ctx, 'hosted.vcard.address'), data.address, 'rtl'],
    [textOf(ctx, 'hosted.vcard.note'), data.note, 'rtl'],""")
rep("""    <a class="btn btn-primary btn-block" href="/v/${code.slug}.vcf">حفظ جهة الاتصال</a>
    ${data.phone ? h`<a class="btn btn-outline btn-block" href="tel:${data.phone.replace(/\\s/g, '')}">اتصال</a>` : ''}""",
"""    <a class="btn btn-primary btn-block" href="/v/${code.slug}.vcf">${textOf(ctx, 'hosted.vcard.save')}</a>
    ${data.phone ? h`<a class="btn btn-outline btn-block" href="tel:${data.phone.replace(/\\s/g, '')}">${textOf(ctx, 'hosted.card.call')}</a>` : ''}""")
rep("""  <p class="pub-note">الرمز نفسه يحتوي البيانات، فيعمل بدون إنترنت.</p>""",
"""  <p class="pub-note">${textOf(ctx, 'hosted.vcard.footnote')}</p>""")
rep("""    title: data.full_name || 'جهة اتصال',
    description: meta || 'بطاقة جهة اتصال',""",
"""    title: data.full_name || textOf(ctx, 'hosted.vcard.title'),
    description: meta || textOf(ctx, 'hosted.vcard.title'),""")

# ---- unavailable states
rep("""  const messages = {
    disabled: ['الرمز غير منشور حالياً', 'أوقف صاحب الرمز نشره. جرّب لاحقاً أو تواصل معه.'],
    suspended: ['الرمز غير متاح', 'الحساب المرتبط بهذا الرمز موقوف. تواصل مع الدعم.'],
    missing: ['الرمز غير موجود', 'الرابط الذي فتحته لا يطابق أي رمز. تأكد من الرابط أو امسح الرمز مرة أخرى.'],
  };
  const [title, detail] = messages[reason] || messages.missing;""",
"""  const states = {
    disabled: ['hosted.state.disabled.title', 'hosted.state.disabled.body'],
    suspended: ['hosted.state.suspended.title', 'hosted.state.suspended.body'],
    missing: ['hosted.state.missing.title', 'hosted.state.missing.body'],
  };
  const [titleKey, detailKey] = states[reason] || states.missing;
  const title = textOf(ctx, titleKey);
  const detail = textOf(ctx, detailKey);""")
rep("""  <div class="pub-avatar pub-avatar-muted" aria-hidden="true">؟</div>""",
"""  <div class="pub-avatar pub-avatar-muted" aria-hidden="true">؟</div>""")

open(p, 'w').write(s)
print('pages.js strings from catalog')

# ---- catalog: missing state keys
p = 'src/lib/content-keys.js'
s = open(p).read()
anchor = "  // ---- الصفحات القانونية"
extra = """  { key: 'hosted.state.missing.title', group: 'hosted', labelAr: 'عنوان: الرمز غير موجود', labelEn: 'State: not found title',
    defaultAr: 'الرمز غير موجود', defaultEn: 'Code not found' },
  { key: 'hosted.state.missing.body', group: 'hosted', labelAr: 'شرح: الرمز غير موجود', labelEn: 'State: not found body',
    defaultAr: 'الرابط الذي فتحته لا يطابق أي رمز. تأكد من الرابط أو امسح الرمز مرة أخرى.',
    defaultEn: 'The link you opened does not match any code. Check the link or scan the code again.' },

"""
assert anchor in s
s = s.replace(anchor, extra + anchor, 1)
open(p, 'w').write(s)
print('catalog: missing state')

# ---- index.js: explicit language flag + hosted texts
p = 'src/index.js'
s = open(p).read()
s = s.replace("""  if (!found) return { lang: 'ar', path: pathname };""",
"""  if (!found) return { lang: 'ar', path: pathname, explicit: false };""", 1)
s = s.replace("""  return { lang: found[1], path: rest.startsWith('/') ? rest : `/${rest}` };""",
"""  return { lang: found[1], path: rest.startsWith('/') ? rest : `/${rest}`, explicit: true };""", 1)
s = s.replace("""  const { lang, path } = stripLang(url.pathname);""",
"""  const { lang, path, explicit: langExplicit } = stripLang(url.pathname);""", 1)
s = s.replace("""    lang,
    path,""",
"""    lang,
    langExplicit,
    path,""", 1)
s = s.replace("""import * as pageViews from './views/pages.js';""",
"""import * as pageViews from './views/pages.js';
import * as contentLib from './lib/content.js';""", 1)

# hosted page handler: language of the page + editable texts
old_p = """get(/^\\/p\\/([a-z0-9]{4,32})$/, async (ctx, params) => {
  const code = await db.getCodeBySlug(ctx.env, params[0]);
  if (!code) return html(pageViews.renderUnavailable(ctx, params[0], 'missing'), 404);"""
new_p = """get(/^\\/p\\/([a-z0-9]{4,32})$/, async (ctx, params) => {
  const code = await db.getCodeBySlug(ctx.env, params[0]);
  // لغة الصفحة: ما اختاره الزائر بالبادئة، وإلا لغة صاحب الرمز، وإلا العربية.
  ctx.pageLang = ctx.langExplicit ? ctx.lang : (code && code.lang === 'en' ? 'en' : 'ar');
  ctx.texts = await contentLib.loadTexts(db, ctx.env, ctx.pageLang);
  if (!code) return html(pageViews.renderUnavailable(ctx, params[0], 'missing'), 404);"""
assert old_p in s
s = s.replace(old_p, new_p, 1)
open(p, 'w').write(s)
print('index.js: hosted language + texts')
