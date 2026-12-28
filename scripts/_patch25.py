import re

# ---------- 1) @font-face rules, self-hosted ----------
css_path = 'public/assets/site.css'
css = open(css_path).read()

faces = '''/* الخط مستضاف عندنا: الملفات في public/assets/fonts مع ترخيص OFL بجانبها.
   لا طلب إلى طرف ثالث، فالخط لا يعتمد على شبكة أخرى ولا يضيف تتبّعاً.
   المجموعات: العربية واللاتينية، والأوزان التي يستخدمها التصميم فقط (400 و600)،
   لأن كل وزن لا يُستخدم ثمنه على كل هاتف. */
@font-face {
  font-family: "IBM Plex Sans Arabic";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/assets/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2") format("woff2");
  unicode-range: U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF;
}
@font-face {
  font-family: "IBM Plex Sans Arabic";
  font-style: normal;
  font-weight: 600;
  font-display: swap;
  src: url("/assets/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2") format("woff2");
  unicode-range: U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF;
}
@font-face {
  font-family: "IBM Plex Sans Arabic";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/assets/fonts/ibm-plex-sans-arabic-latin-400-normal.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: "IBM Plex Sans Arabic";
  font-style: normal;
  font-weight: 600;
  font-display: swap;
  src: url("/assets/fonts/ibm-plex-sans-arabic-latin-600-normal.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}

'''
assert '@font-face' not in css
css = faces + css
open(css_path, 'w').write(css)
print('site.css: @font-face rules added')

# ---------- 2) preload the Arabic regular ----------
for path in ['src/lib/html.js', 'src/views/pages.js']:
    s = open(path).read()
    needle = '<link rel="stylesheet" href="/assets/site.css">'
    assert needle in s, path
    s = s.replace(
        needle,
        '<link rel="preload" href="/assets/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2" as="font" type="font/woff2" crossorigin>\n' + needle,
        1,
    )
    open(path, 'w').write(s)
    print('preload added to', path)
