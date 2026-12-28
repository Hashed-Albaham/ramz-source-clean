// فحص واجهة منشئ الخطط على خادم حيّ: الصفحة والـAPI يعطيان الرقم نفسه.
// الاستخدام: node scripts/plan-api-check.mjs https://base
import { quoteCombo, planLimits, ITEMS } from '../src/lib/plan-quote.js';

const base = (process.argv[2] || 'http://127.0.0.1:8791').replace(/\/$/, '');
const PLANS = [
  { key: 'free', price_monthly: 0, limits: {} },
  { key: 'starter', price_monthly: 3, limits: {} },
  { key: 'pro', price_monthly: 7, limits: {} },
  { key: 'business', price_monthly: 19, limits: {} },
];
const STARTER = planLimits({ key: 'starter', limits: {} });

const fails = [];
const check = (ok, label, detail = '') => { if (!ok) fails.push(`${label}${detail ? ' — ' + detail : ''}`); return ok; };
const getJson = async (path) => { const r = await fetch(base + path); return { status: r.status, body: await r.json().catch(() => null) }; };
const getText = async (path) => { const r = await fetch(base + path); return { status: r.status, body: await r.text() }; };

// ١) الصفحة المجرّدة: الحقول = حدود «البداية»، والسعر = سعر «البداية»
const page = await getText('/plan');
check(page.status === 200, '/plan 200', String(page.status));
const values = [...page.body.matchAll(/name="(codes|items|storageMb|scans|analyticsDays|seats|domains)"[^>]*value="([0-9]+)"/g)]
  .map((m) => [m[1], Number(m[2])]);
const pageCombo = Object.fromEntries(values);
for (const key of ITEMS) check(pageCombo[key] === STARTER[key], `حقل ${key} = حد البداية`, `الصفحة ${pageCombo[key]} والحد ${STARTER[key]}`);

// ٢) الـAPI بلا وسائط: نفس الرقم ونفس الخطة — لا صفر
const apiDefault = await getJson('/api/plan-quote');
check(apiDefault.status === 200, '/api/plan-quote 200', String(apiDefault.status));
check(apiDefault.body?.ok === true, 'الـAPI بلا وسائط ok', JSON.stringify(apiDefault.body));
check(apiDefault.body?.planKey === 'starter', 'الـAPI بلا وسائط = خطة البداية', String(apiDefault.body?.planKey));
check(apiDefault.body?.price === 3, 'الـAPI بلا وسائط = 3.00$', String(apiDefault.body?.price));

// ٣) الصفحة والـAPI متطابقان على نفس الرقم
check(page.body.includes('3.00$'), 'الصفحة المجرّدة تعرض 3.00$');

// ٤) تركيبة بوسائط: الـAPI = المحرك
const combo = { codes: 150, items: 400, storageMb: 800, scans: 300000, analyticsDays: 365, seats: 3, domains: 1 };
const qs = new URLSearchParams(Object.entries(combo).map(([k, v]) => [k, String(v)]));
const apiCombo = await getJson('/api/plan-quote?' + qs);
const engine = quoteCombo({ plans: PLANS, combo, period: 'monthly', config: {} });
check(apiCombo.body?.price === engine.price, 'الـAPI = المحرك على تركيبة', `${apiCombo.body?.price} ≠ ${engine.price}`);

// ٥) السقوف تُرفض بخطأ لا تُسعَّر
for (const [key, value] of [['codes', 2001], ['storageMb', 51201], ['seats', 26], ['domains', 11]]) {
  const r = await getJson(`/api/plan-quote?${key}=${value}`);
  const err = r.body?.errors?.[0];
  check(r.status === 400 && err?.kind === 'cap' && err?.item === key, `سقف ${key}=${value} مرفوض`, JSON.stringify(r.body));
}
// ٦) الحد نفسه مسموح
const atCap = await getJson('/api/plan-quote?codes=2000');
check(atCap.status === 200 && atCap.body?.ok === true, 'الحد 2000 نفسه مسموح', JSON.stringify(atCap.body));

console.log(JSON.stringify({ base, pass: 6 + ITEMS.length * 0 + 5 - fails.length, fails }, null, 1));
process.exit(fails.length ? 1 : 0);
