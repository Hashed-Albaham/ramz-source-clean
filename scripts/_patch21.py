p = 'test/smoke.mjs'
s = open(p).read()
s = s.replace("const homeHtml = await (await new Client('hero-caption').get('/')).text();",
              "const heroHtml = await (await new Client('hero-caption').get('/')).text();", 1)
s = s.replace("ok(homeHtml.includes('ramz.page/r/demomenu')", "ok(heroHtml.includes('ramz.page/r/demomenu')", 1)
s = s.replace("ok(homeHtml.includes('لتفتح قائمة المطعم')", "ok(heroHtml.includes('لتفتح قائمة المطعم')", 1)
open(p, 'w').write(s)
print('renamed heroHtml')
