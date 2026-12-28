p = 'test/smoke.mjs'
s = open(p).read()
s = s.replace("const linkRow = d1Rows(`SELECT label_ar, label_en FROM footer_links WHERE url = '/privacy'`)[0];",
              "const footerRow = d1Rows(`SELECT label_ar, label_en FROM footer_links WHERE url = '/privacy'`)[0];", 1)
s = s.replace("ok(linkRow && linkRow.label_en === 'Privacy policy', 'رابط التذييل محفوظ بلغتين');",
              "ok(footerRow && footerRow.label_en === 'Privacy policy', 'رابط التذييل محفوظ بلغتين');", 1)
open(p, 'w').write(s)
print('renamed')
