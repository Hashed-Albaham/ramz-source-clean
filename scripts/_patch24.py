p = 'test/smoke.mjs'
s = open(p).read()

start = s.index("  // وجهة الرمز في الإنتاج هي قائمة منشورة (demomenu)")
end_marker = "  const heroHtml = await (await new Client('hero-caption').get('/')).text();"
end = s.index(end_marker)
s = s[:start] + s[end:]

# route checks move to section 3, after menuSlug exists
anchor = "  const menuPreview = await (await new Client('menu-preview').get(`/p/${menuSlug}`)).text();"
assert anchor in s
s = s.replace(anchor, anchor + """
  // وجهة رمز الصفحة الرئيسية في الإنتاج قائمة منشورة؛ المسار نفسه يُفحص هنا على
  // رمز قائمة محلي، والرمز الحقيقي فُحص على ramz.page بطلب مباشر.
  const heroViaShort = await new Client('hero-route').get(`/r/${menuSlug}`);
  eq(heroViaShort.status, 302, 'مسار /r/ لرمز قائمة يحوّل إلى صفحته');
  ok((heroViaShort.headers.get('location') || '').endsWith(`/p/${menuSlug}`), 'والتحويل إلى صفحة القائمة');""", 1)
open(p, 'w').write(s)
print('hero route checks moved after menuSlug')
