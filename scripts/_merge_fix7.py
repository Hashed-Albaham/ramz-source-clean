p = '/workspace/ramz-qr/src/lib/content-map.js'
s = open(p).read()
anchor = "  'hosted.state.disabled.title': 'hosted.state.disabled.title',"
assert anchor in s
addition = """  'pub.unavail.disabled.title': 'hosted.state.disabled.title',
  'pub.unavail.disabled.body': 'hosted.state.disabled.body',
  'pub.unavail.suspended.title': 'hosted.state.suspended.title',
  'pub.unavail.suspended.body': 'hosted.state.suspended.body',
  'pub.unavail.missing.title': 'hosted.state.missing.title',
  'pub.unavail.missing.body': 'hosted.state.missing.body',

"""
s = s.replace(anchor, addition + anchor, 1)
open(p, 'w').write(s)
print('state keys mapped to the content catalogue')
