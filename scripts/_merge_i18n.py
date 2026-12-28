mine = open('/workspace/ramz-qr/src/lib/i18n.js').read()
theirs = open('/workspace/ui2/src/lib/i18n.js').read()

marker = 'export const LANGS'
idx = mine.index(marker)
helpers = mine[idx:]

merged = theirs.rstrip() + "\n\n// ---- إضافات طبقة المحتوى: نفس قواعد الارتداد التي بُني عليها الكتالوج ----\n\n" + helpers

# their file already exports LANG_COOKIE; keep one definition
if merged.count("export const LANG_COOKIE") > 1:
    raise SystemExit('duplicate LANG_COOKIE')

open('/workspace/ramz-qr/src/lib/i18n.js', 'w').write(merged)
print('merged i18n: theirs + my helpers', len(merged), 'bytes')
