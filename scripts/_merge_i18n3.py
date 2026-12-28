theirs = open('/workspace/ui3/src/lib/i18n.js').read()
mine_now = open('/workspace/ramz-qr/src/lib/i18n.js').read()

marker = 'export const LANGS'
helpers = mine_now[mine_now.index(marker):]

merged = theirs.rstrip() + "\n\n// ---- إضافات طبقة المحتوى: نفس قواعد الارتداد التي بُني عليها الكتالوج ----\n\n" + helpers

# العنوان المعروض في الرئيسية يجب أن يكون الرابط الحقيقي
merged = merged.replace(
    "'home.showcase.slug': { ar: 'ramz.page/r/your-code', en: 'ramz.page/r/your-code' },",
    "'home.showcase.slug': { ar: 'ramz.page/r/demomenu', en: 'ramz.page/r/demomenu' },",
)

open('/workspace/ramz-qr/src/lib/i18n.js', 'w').write(merged)
print('i18n re-merged from ui3', len(merged), 'bytes; countText present:', 'countText' in merged)
print('slug is real:', 'demomenu' in merged)
