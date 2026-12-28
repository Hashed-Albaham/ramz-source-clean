p = 'src/lib/db.js'
s = open(p).read()

old = """export const listContent = (env) => all(env, 'SELECT * FROM content ORDER BY key ASC');"""
new = """// قراءة المحتوى لا تُسقط صفحة: قاعدة لم تُهاجَر بعد تعني نصاً افتراضياً،
// لا خطأ 500 في لوحة الإدارة.
export async function listContent(env) {
  try {
    return await all(env, 'SELECT * FROM content ORDER BY key ASC');
  } catch {
    return [];
  }
}"""
assert old in s
s = s.replace(old, new, 1)

old2 = """export const listFooterLinks = (env) => all(env, 'SELECT * FROM footer_links ORDER BY sort_order ASC, id ASC');"""
new2 = """export async function listFooterLinks(env) {
  try {
    return await all(env, 'SELECT * FROM footer_links ORDER BY sort_order ASC, id ASC');
  } catch {
    return [];
  }
}"""
assert old2 in s
s = s.replace(old2, new2, 1)

anchor = "export const getPlan = (env, key) => one(env, 'SELECT * FROM plans WHERE key = ?', key);"
assert anchor in s
seed = anchor + """

// زرع الخطط الأساسية مرة واحدة: جدول plans يبدأ فارغاً في قاعدة جديدة،
// ولوحة الأسعار ولوحة الإدارة تحتاجان صفوفاً لتعدّلها. INSERT OR IGNORE
// يجعل التكرار آمناً ولا يكتب فوق ما عدّله المدير.
export async function seedPlans(env) {
  const rows = [
    {
      key: 'free',
      name_ar: 'المجانية',
      name_en: 'Free',
      blurb_ar: 'للتجربة والاستخدام الشخصي.',
      blurb_en: 'For trying things out and personal use.',
      price_monthly: 0,
      price_annual: 0,
      limits: { codes: 3 },
      features: ['حتى ٣ رموز QR', 'الأنواع الستة كلها', 'وجهة قابلة للتغيير لكل رمز', 'عدّاد مسحات ولوحة تحكم', 'تنزيل PNG و SVG'],
      features_en: ['Up to 3 QR codes', 'All six code types', 'Change any code\\'s destination anytime', 'Scan counts and a dashboard', 'PNG and SVG downloads'],
      sort_order: 1,
    },
    {
      key: 'pro',
      name_ar: 'الاحترافية',
      name_en: 'Pro',
      blurb_ar: 'للمطاعم والمتاجر والحملات.',
      blurb_en: 'For restaurants, shops and campaigns.',
      price_monthly: 9,
      price_annual: 90,
      limits: { codes: 100 },
      features: ['حتى ١٠٠ رمز QR', 'كل مزايا الخطة المجانية', 'سجل مسحات مفصّل لكل رمز', 'صور لأصناف القائمة', 'أولوية في الدعم'],
      features_en: ['Up to 100 QR codes', 'Everything in Free', 'Detailed scan history per code', 'Photos on your menu', 'Priority support'],
      sort_order: 2,
    },
  ];
  for (const row of rows) {
    await run(
      env,
      `INSERT OR IGNORE INTO plans (key, name_ar, name_en, blurb_ar, blurb_en, price_monthly, price_annual,
        currency, limits_json, features_json, features_en_json, is_active, is_custom, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, 1, 0, ?, ?, ?)`,
      row.key, row.name_ar, row.name_en, row.blurb_ar, row.blurb_en,
      row.price_monthly, row.price_annual,
      JSON.stringify(row.limits), JSON.stringify(row.features), JSON.stringify(row.features_en),
      row.sort_order, nowIso(), nowIso(),
    );
  }
}"""
s = s.replace(anchor, seed, 1)
open(p, 'w').write(s)
print('db: resilient lists + seedPlans')

p = 'src/index.js'
s = open(p).read()
old3 = """get('/admin/plans', async (ctx) => {
  const plans = await db.listPlans(ctx.env);"""
new3 = """get('/admin/plans', async (ctx) => {
  await db.seedPlans(ctx.env);
  const plans = await db.listPlans(ctx.env);"""
assert old3 in s
s = s.replace(old3, new3, 1)
open(p, 'w').write(s)
print('route: seed plans before listing')
