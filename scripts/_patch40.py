p = 'src/index.js'
s = open(p).read()
old = """  const problem = designProblem(design, ctx.lang);
  if (problem) {
    // الرسالة تسمّي القاعدة التي فشلت، فلا يُرفض التصميم بلا سبب مفهوم.
    return html(errorPage(ctx, 400, problem), 400);
  }"""
new = """  const problemAr = designProblem(design, 'ar');
  if (problemAr) {
    // الرسالة تسمّي القاعدة التي فشلت، بلغة الصفحة، فلا يُرفض التصميم بلا سبب مفهوم.
    const problemEn = designProblem(design, 'en');
    return html(errorPage(ctx, 400, { ar: problemAr, en: problemEn }), 400);
  }"""
if old in s:
    s = s.replace(old, new, 1)
    open(p, 'w').write(s)
    print('design refusal bilingual')
else:
    print('already applied or different shape')
