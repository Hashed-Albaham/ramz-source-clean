p = 'src/index.js'
s = open(p).read()

anchor = "// ---------------------------------------------------------------- الإدارة"
assert anchor in s

route = """// الخروج من الخطة: طلب لا زر دفع، لأن الدفع بالبطاقة غير مُفعّل في هذه النسخة.
post(/^\\/billing\\/downgrade$/, async (ctx) => {
  const denied = requireUser(ctx);
  if (denied) return denied;
  if (ctx.user.plan !== 'pro') return redirect('/billing');
  const existing = await db.pendingPlanRequest(ctx.env, ctx.user.id);
  if (!existing) {
    await db.createPlanRequest(ctx.env, ctx.user.id, 'free', String(ctx.form.fields.note || ''));
    await db.audit(ctx.env, ctx.user, 'plan_downgrade_requested', `user:${ctx.user.id}`, 'free');
  }
  return redirect('/billing?m=downgrade_requested');
});

"""

s = s.replace(anchor, route + anchor, 1)

# the PNG download redirect must use the requested size, not the server cap:
# the SVG renders at any supported size and carries the frame band.
old = "  if (download) return redirect(`/app/codes/${code.id}/qr.svg?size=${size}&download=1`, 303);"
new = "  if (download) return redirect(`/app/codes/${code.id}/qr.svg?size=${wanted}&download=1`, 303);"
assert old in s
s = s.replace(old, new, 1)

open(p, 'w').write(s)
print('downgrade route added, PNG download redirect uses the requested size')
