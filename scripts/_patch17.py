p = 'src/lib/html.js'
s = open(p).read()

old = """  const otherLang = ctx.lang === 'en' ? 'ar' : 'en';
  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const query = ctx.url?.search || '';
  const switchHref = ctx.lang === 'en' ? `${here}${query}` : `/en${here}${query}`;"""
new = """  const otherLang = ctx.lang === 'en' ? 'ar' : 'en';
  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const query = ctx.url?.search || '';
  // الاختيار يُحفظ: الرابط يحمل ?lang= فيحسم اللغة في كل صفحة تالية.
  const base = ctx.lang === 'en' ? here : `/en${here}`;
  const switchHref = `${base}${query ? `${query}&` : '?'}lang=${otherLang}`;"""
assert old in s
s = s.replace(old, new, 1)

old_foot = """  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const switchHref = ctx.lang === 'en' ? here : `/en${here}`;
  const switchLabel = ctx.lang === 'en' ? 'العربية' : 'English';"""
new_foot = """  const here = ctx.path && ctx.path !== '/' ? ctx.path : '/';
  const other = ctx.lang === 'en' ? 'ar' : 'en';
  const switchHref = `${ctx.lang === 'en' ? here : `/en${here}`}?lang=${other}`;
  const switchLabel = ctx.lang === 'en' ? 'العربية' : 'English';"""
assert old_foot in s
s = s.replace(old_foot, new_foot, 1)
open(p, 'w').write(s)
print('html.js: switch links carry lang')

p = 'src/views/pages.js'
s = open(p).read()
old_p = """  const otherHref = lang === 'en'
    ? (slug ? `/p/${slug}` : '/')
    : (slug ? `/en/p/${slug}` : '/en/');"""
new_p = """  // التبديل يحمل ?lang= فيُحفظ الاختيار للزيارات التالية على هذه الصفحة وغيرها.
  const otherHref = lang === 'en'
    ? `${slug ? `/p/${slug}` : '/'}?lang=ar`
    : `${slug ? `/en/p/${slug}` : '/en/'}?lang=en`;"""
assert old_p in s
s = s.replace(old_p, new_p, 1)
open(p, 'w').write(s)
print('pages.js: hosted switch carries lang')
