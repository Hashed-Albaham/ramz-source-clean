p = 'src/index.js'
s = open(p).read()

anchor = "get(/^\\/favicon\\.ico$/, () => redirect('/assets/favicon.png', 302, { 'cache-control': 'public, max-age=86400' }));"
assert anchor in s

probes = """// مسارات فحص مؤقتة: تقيس ما يقتل العامل — الذاكرة أم المعالج. تُسجَّل في كل
// نسخة لكنها ترد 404 خارج المعاينة، وتُزال بعد القياس.
get(/^\\/__probe\\/alloc\\/(\\d+)$/, (ctx, params) => {
  if (ctx.env.ENVIRONMENT === 'production') return new Response('not found', { status: 404 });
  const mb = Number(params[0]);
  if (!Number.isFinite(mb) || mb < 1 || mb > 200) return new Response('bad size', { status: 400 });
  const buf = new Uint8Array(mb * 1024 * 1024);
  for (let i = 0; i < buf.length; i += 4096) buf[i] = i & 0xff;
  buf[buf.length - 1] = 7;
  return new Response(JSON.stringify({ allocatedMb: mb, touched: buf[0] + buf[buf.length - 1] }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
});

get(/^\\/__probe\\/cpu\\/(\\d+)$/, (ctx, params) => {
  if (ctx.env.ENVIRONMENT === 'production') return new Response('not found', { status: 404 });
  const ms = Number(params[0]);
  if (!Number.isFinite(ms) || ms < 1 || ms > 200) return new Response('bad budget', { status: 400 });
  const until = Date.now() + ms;
  let spins = 0;
  while (Date.now() < until) {
    spins += 1;
    if (spins % 10000 === 0) continue;
  }
  return new Response(JSON.stringify({ burnedMs: ms, spins }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
});

"""

s = s.replace(anchor, probes + anchor, 1)
open(p, 'w').write(s)
print('probe routes added')
