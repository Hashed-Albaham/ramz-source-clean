// اختبار حمل مختلط على الموقع كله، GET فقط، بنسب واقعية:
// 50% رمز المنيو وصفحته والرابط القصير، 20% الرئيسية والأسعار، 10% الدخول،
// 20% ملفات ثابتة. يسجّل لكل مسار p50/p95/p99 ونسبة الخطأ.
//
// node scripts/load-mix.mjs --base https://... --slug dzqqjgit --slug2 853t7a9g --phase 200x300

const args = process.argv.slice(2);
const at = (flag, fallback) => { const i = args.indexOf(flag); return i === -1 ? fallback : args[i + 1]; };
const base = (at('--base', '') || '').replace(/\/$/, '');
const slug = at('--slug', '');
const slug2 = at('--slug2', '');
const phase = at('--phase', '200x300');
if (!base || !slug) { console.error('مطلوب --base و--slug'); process.exit(2); }

const [ratePerMinute, seconds] = phase.split('x').map(Number);
const perSecond = ratePerMinute / 60;
const total = Math.round((ratePerMinute * seconds) / 60);
const intervalMs = 1000 / perSecond;

// جدول النسب: كل مسار بوزنه.
const routes = [
  { path: `/r/${slug}`, weight: 20, group: 'menu' },
  { path: `/p/${slug}`, weight: 20, group: 'menu' },
  { path: `/en/p/${slug}`, weight: 10, group: 'menu' },
  { path: '/', weight: 10, group: 'marketing' },
  { path: '/pricing', weight: 6, group: 'marketing' },
  { path: '/en/pricing', weight: 4, group: 'marketing' },
  { path: '/login', weight: 6, group: 'auth' },
  { path: '/en/login', weight: 4, group: 'auth' },
  { path: '/robots.txt', weight: 6, group: 'static' },
  { path: '/assets/site.css', weight: 6, group: 'static' },
  { path: slug2 ? `/p/${slug2}` : '/robots.txt', weight: 8, group: 'static' },
];
const weightSum = routes.reduce((sum, route) => sum + route.weight, 0);
const pick = () => {
  let roll = Math.random() * weightSum;
  for (const route of routes) { roll -= route.weight; if (roll <= 0) return route; }
  return routes[0];
};

const stats = new Map();
const record = (route, status, ms) => {
  const key = route.path;
  if (!stats.has(key)) stats.set(key, { group: route.group, count: 0, statuses: new Map(), lat: [] });
  const entry = stats.get(key);
  entry.count += 1;
  entry.lat.push(ms);
  entry.statuses.set(status, (entry.statuses.get(status) || 0) + 1);
};

const one = async () => {
  const route = pick();
  const started = performance.now();
  try {
    const response = await fetch(`${base}${route.path}`, {
      redirect: 'manual', headers: { 'user-agent': 'RamzLoadTest/1.0' },
    });
    await response.arrayBuffer();
    record(route, response.status, performance.now() - started);
  } catch (error) {
    record(route, `ERR:${error?.cause?.code || error?.name || 'fail'}`, performance.now() - started);
  }
};

const pct = (list, p) => {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]);
};

let sent = 0;
const pending = [];
const startedAt = Date.now();
const timer = setInterval(() => {
  if (sent >= total) return;
  sent += 1;
  pending.push(one());
}, intervalMs);
await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 1500));
clearInterval(timer);
await Promise.all(pending);

const perRoute = [...stats.entries()].map(([path, entry]) => ({
  path,
  group: entry.group,
  count: entry.count,
  p50: pct(entry.lat, 50),
  p95: pct(entry.lat, 95),
  p99: pct(entry.lat, 99),
  statuses: Object.fromEntries([...entry.statuses.entries()].sort((a, b) => b[1] - a[1])),
}));

const allLat = [...stats.values()].flatMap((entry) => entry.lat);
const allStatuses = new Map();
for (const entry of stats.values()) {
  for (const [status, count] of entry.statuses) allStatuses.set(status, (allStatuses.get(status) || 0) + count);
}
const errors = [...allStatuses.entries()].filter(([status]) => String(status).startsWith('ERR') || Number(status) >= 500)
  .reduce((sum, [, count]) => sum + count, 0);

console.log(JSON.stringify({
  phase: `${ratePerMinute}/min for ${seconds}s`,
  elapsed: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
  sent,
  p50: pct(allLat, 50),
  p95: pct(allLat, 95),
  p99: pct(allLat, 99),
  statuses: Object.fromEntries([...allStatuses.entries()].sort((a, b) => b[1] - a[1])),
  errorRate: sent ? Number(((errors / sent) * 100).toFixed(2)) : 0,
  perRoute: perRoute.sort((a, b) => b.count - a.count),
}, null, 1));
