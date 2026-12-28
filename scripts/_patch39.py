p = 'src/lib/html.js'
lines = open(p).read().split('\n')
start = None
for i, l in enumerate(lines):
    if l.strip().startswith('const heading = ERROR_TITLES[title]'):
        start = i
        break
assert start is not None
new = [
    "  // العنوان: مفتاح من الجدول، أو زوج {ar,en} جاهز، أو نص بلا حروف عربية.",
    "  const headingEntry = ERROR_TITLES[title];",
    "  const heading = headingEntry",
    "    ? pick(ctx.lang, headingEntry.ar, headingEntry.en)",
    "    : (title && typeof title === 'object' && (title.ar || title.en)",
    "      ? pick(ctx.lang, title.ar, title.en)",
    "      : (typeof title === 'string' && !title.match(/[\\u0600-\\u06FF]/)",
    "        ? title",
    "        : pick(ctx.lang, 'حدث خطأ', 'Something went wrong')));",
]
lines[start:start + 3] = new
open(p, 'w').write('\n'.join(lines))
print('heading replaced')
