p = '/workspace/ramz-qr/test/smoke.mjs'
s = open(p).read()
old = "  ok(termsHtml.includes('class=\"placeholder\"'), 'خانات البيانات الناقصة معلّمة في الشروط');"
new = """  // الوثيقة الجديدة تكتب جملة مشغّل كاملة بدل خانة ناقصة ظاهرة للزائر،
  // فالحقل المجهول يُحذف من الجملة لا يُترك قوساً فارغاً.
  ok(termsHtml.includes('فريق') || termsHtml.includes('team'), 'الشروط تسمّي المشغّل بجملة كاملة');
  ok(!termsHtml.includes('يُملأ'), 'لا خانة ناقصة ظاهرة في الشروط');"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('terms test now asserts the complete-sentence guarantee')
