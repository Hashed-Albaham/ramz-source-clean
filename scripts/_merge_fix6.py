p = '/workspace/ramz-qr/src/views/pages.js'
s = open(p).read()

# 1) import the mapping layer
old_import = "import { makeT } from '../lib/i18n.js';"
assert old_import in s
s = s.replace(old_import, old_import + "\nimport { hostedTranslator } from '../lib/content-map.js';", 1)

# 2) every view takes its translator from the mapping layer
count = s.count("const t = ctx.t || makeT(ctx.locale);")
s = s.replace("const t = ctx.t || makeT(ctx.locale);", "const t = hostedTranslator(ctx);")
open(p, 'w').write(s)
print('pages.js translators routed through the content map:', count)
