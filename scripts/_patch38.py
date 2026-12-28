p = 'src/lib/html.js'
s = open(p).read()
old = """  const heading = ERROR_TITLES[title]
    ? pick(ctx.lang, ERROR_TITLES[title].ar, ERROR_TITLES[title].en)
    : (typeof title === 'string' && !/[\\u0600-\\u06FF]/.test(title) ? title : pick(ctx.lang, 'حدث خطأ', 'Something went wrong'));"""
new = """  // العنوان: مفتاح من الجدول، أو زوج {ar,en} جاهز، أو نص بلا حروف عربية.
  // نص عربي خام يُستبدل بعنوان عام بلغة الصفحة بدل أن يظهر معكوساً في صفحة إنجليزية.
  const heading = ERROR_TITLES[title]
    ? pick(ctx.lang, ERROR_TITLES[title].ar, ERROR_TITLES[title].en)
    : (title && typeof title === 'object' && (title.ar || title.en)
      ? pick(ctx.lang, title.ar, title.en)
      : (typeof title === 'string' && !/[\\u0600-\\u06FF]/.test(title)
        ? title
        : pick(ctx.lang, 'حدث خطأ', 'Something went wrong')));"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('errorPage accepts a bilingual title object')

p = 'src/index.js'
s = open(p).read()
old_route = """  const problem = designProblem(design, ctx.lang);
  if (problem) {
    // الرسالة تسمّي القاعدة التي فشلت، فلا يُرفض التصميم بلا سبب مفهوم.
    return html(errorPage(ctx, 400, problem), 400);
  }"""
new_route = """  const problemAr = designProblem(design, 'ar');
  if (problemAr) {
    // الرسالة تسمّي القاعدة التي فشلت، بلغة الصفحة، فلا يُرفض التصميم بلا سبب مفهوم.
    const problemEn = designProblem(design, 'en');
    return html(errorPage(ctx, 400, { ar: problemAr, en: problemEn }), 400);
  }"""
assert old_route in s
s = s.replace(old_route, new_route, 1)
open(p, 'w').write(s)
print('design refusal carries both languages')
