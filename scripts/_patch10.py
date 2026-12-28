p = 'test/smoke.mjs'
s = open(p).read()
end = "  // ------------------------------------------------------------ النهاية"

section = """  section('26) النماذج على الصفحة المُعرَّبة ترسل إلى مسارها وتُبقي اللغة');

  const enLoginPage = await (await new Client('loc-en-login').get('/en/login')).text();
  ok(enLoginPage.includes('action="/en/login"'), 'نموذج الدخول الإنجليزي يرسل إلى /en/login');
  ok(!enLoginPage.includes('action="/login"'), 'ولا يرسل إلى المسار الجذري');

  const enSignupPage = await (await new Client('loc-en-signup').get('/en/signup')).text();
  ok(enSignupPage.includes('action="/en/signup"'), 'نموذج التسجيل الإنجليزي يرسل إلى /en/signup');
  const enForgotPage = await (await new Client('loc-en-forgot').get('/en/forgot')).text();
  ok(enForgotPage.includes('action="/en/forgot"'), 'نموذج الاسترجاع الإنجليزي يرسل إلى /en/forgot');
  const enAbusePage = await (await new Client('loc-en-abuse').get('/en/abuse')).text();
  ok(enAbusePage.includes('action="/en/abuse"'), 'نموذج الإبلاغ الإنجليزي يرسل إلى /en/abuse');

  // الدخول من الصفحة الإنجليزية يبقى إنجليزياً بعد الإرسال.
  const enLogin = new Client('loc-en-signin');
  const enPost = await enLogin.post('/en/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  eq(enPost.status, 303, 'الدخول من /en/login يعيد التوجيه');
  const enTarget = enPost.headers.get('location') || '';
  ok(enTarget.startsWith('/en/'), `الدخول الإنجليزي يبقى إنجليزياً (${enTarget})`);
  const enAppAfter = await enLogin.get(enTarget);
  eq(enAppAfter.status, 200, 'الصفحة بعد الدخول الإنجليزي تفتح');
  ok((await enAppAfter.text()).includes('lang="en"'), 'ولا تفقد لغتها');

  // الدخول من العربية يبقى عربياً.
  const arLogin = new Client('loc-ar-signin');
  const arPage = await (await arLogin.get('/login')).text();
  ok(arPage.includes('action="/login"'), 'نموذج الدخول العربي يرسل إلى /login');
  const arPost = await arLogin.post('/login', { email: ADMIN_EMAIL_LOGIN, password: ADMIN_PASSWORD_LOGIN });
  eq(arPost.status, 303, 'الدخول العربي يعيد التوجيه');
  const arTarget = arPost.headers.get('location') || '';
  ok(!arTarget.startsWith('/en/'), `الدخول العربي لا يقفز إلى الإنجليزية (${arTarget})`);
  const arAppAfter = await arLogin.get(arTarget);
  eq(arAppAfter.status, 200, 'الصفحة بعد الدخول العربي تفتح');
  ok((await arAppAfter.text()).includes('lang="ar"'), 'وتبقى عربية');

""" + end

assert end in s
s = s.replace(end, section, 1)
open(p, 'w').write(s)
print('section 26 added')
