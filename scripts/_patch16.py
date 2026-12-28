p = 'src/index.js'
s = open(p).read()

anchor = """      // /en بلا شرطة أخيرة إلى /en/، و/ar/... إلى الجذر: عنوان واحد لكل صفحة.
      const rawLang = LANG_PREFIX.exec(url.pathname);"""
assert anchor in s

block = """      // اختيار اللغة: رابط المبدّل يحمل ?lang=en أو ?lang=ar، فيُحفظ الاختيار
      // ثم يُعاد الزائر إلى العنوان النظيف بلغته. وبعد ذلك، طلب بلا بادئة لغة
      // يحترم الاختيار المحفوظ قبل أي شيء آخر.
      if (request.method === 'GET') {
        const chosen = url.searchParams.get('lang');
        if (chosen === 'en' || chosen === 'ar') {
          const clean = new URL(url.toString());
          clean.searchParams.delete('lang');
          const target = chosen === 'en'
            ? `${ctx.base}/en${ctx.path === '/' ? '/' : ctx.path}${clean.search}`
            : `${ctx.base}${ctx.path}${clean.search}`;
          const response = redirect(target, 302);
          response.headers.append('set-cookie', langCookie(chosen));
          return response;
        }
        if (!ctx.langExplicit && ctx.storedLang === 'en' && LOCALIZABLE.test(ctx.path)) {
          return redirect(`${ctx.base}/en${ctx.path === '/' ? '/' : ctx.path}${url.search}`, 302);
        }
      }

""" + anchor

s = s.replace(anchor, block, 1)
open(p, 'w').write(s)
print('index.js: stored language honored + switch param')
