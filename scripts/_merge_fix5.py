p = '/workspace/ramz-qr/src/views/pages.js'
s = open(p).read()

old = """<footer class="public-footer">
  <a href="/">${esc(t('brand.name'))}</a> <span class="sep">·</span> ${esc(t('hosted.footer.label'))}
  ${slug ? raw(` <span class="sep">·</span> <a href="/abuse?slug=${esc(slug)}">${esc(t('hosted.footer.report'))}</a>`) : ''}
</footer>"""
new = """<footer class="public-footer">
  <a href="${lang === 'en' ? '/en/' : '/'}">${esc(t('brand.name'))}</a> <span class="sep">·</span> ${esc(t('hosted.footer.label'))}
  ${slug ? raw(` <span class="sep">·</span> <a href="/abuse?slug=${esc(slug)}">${esc(t('hosted.footer.report'))}</a>`) : ''}
  ${raw(` <span class="sep">·</span> <a class="lang-switch" href="${lang === 'en' ? (slug ? `/p/${slug}` : '/') : (slug ? `/en/p/${slug}` : '/en/')}?lang=${lang === 'en' ? 'ar' : 'en'}" hreflang="${lang === 'en' ? 'ar' : 'en'}" lang="${lang === 'en' ? 'ar' : 'en'}" rel="alternate">${lang === 'en' ? 'العربية' : 'English'}</a>`)}
</footer>"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('their pages.js: visitor language switch restored in the footer')
