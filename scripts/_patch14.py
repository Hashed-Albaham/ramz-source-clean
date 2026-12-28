p = 'src/index.js'
s = open(p).read()

old = "  const response = redirect(needsVerification(user) ? '/verify?e=verify_required' : '/app?m=login_ok');"
new = """  // الوجهة بعد الدخول تحمل لغة الصفحة التي أُرسل منها النموذج.
  const response = rl(ctx, needsVerification(user) ? '/verify?e=verify_required' : '/app?m=login_ok');"""
assert old in s
s = s.replace(old, new, 1)

# بقية التحويلات إلى /app بعد الدخول أو التحقق تتبع اللغة أيضاً
for old_call in [
    "  if (ctx.user) return redirect('/app');",
    "  if (!needsVerification(ctx.user)) return redirect('/app');",
    "  return redirect('/app?m=email_verified');",
]:
    s = s.replace(old_call, old_call.replace("redirect(", "rl(ctx, "), )

open(p, 'w').write(s)
print('localized post-login redirects')
