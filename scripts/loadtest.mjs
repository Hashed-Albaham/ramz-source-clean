// اختبار حمل مضبوط على رمز تجريبي: يقيس زمن الاستجابة والأخطاء، ولا يتجاوز
// المعدلات المطلوبة. لا يمسّ رمزاً حقيقياً.
//
// الاستخدام: node scripts/loadtest.mjs --base https://... --slug abc123 --phase 200x300

const args = process.argv.slice(2);
const at = (flag, fallback) => { const i = args.indexOf(flag); return i === -1 ? fallback : args[i + 1]; };
const base = (at('--base', '') || '').replace(/\/$/, '');
const slug = at('--slug', '');
const phase = at('--phase', '200x300'); // <معدل في الدقيقة>x<ثوانٍ>

if (!base || !slug) { console.error('مطلوب --base و--slug'); process.exit(2); }

const [ratePerMinute, seconds] = phase.split('x').map(Number);
const perSecond = ratePerMinute / 60;
const total = Math.round(ratePerMinute * seconds / 60);
const intervalMs = 1000 / perSecond;

const latencies = [];
const statuses = new Map();
const failures = [];
let sent = 0;

const one = async () => {
  const started = performance.now();
  try {
    const response = await fetch(`${base}/r/${slug}`, { redirect: 'manual', headers: { 'user-agent': 'RamzLoadTest/1.0' } });
    await response.arrayBuffer();
    const ms = performance.now() - started;
    latencies.push(ms);
    statuses.set(response.status, (statuses.get(response.status) || 0) + 1);
  } catch (error) {
    const ms = performance.now() - started;
    latencies.push(ms);
    const key = `ERR:${error?.cause?.code || error?.name || 'fail'}`;
    statuses.set(key, (statuses.get(key) || 0) + 1);
    if (failures.length < 8) failures.push(`${key} ${error?.message || ''}`.slice(0, 120));
  }
};

const pct = (list, p) => {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};

const startedAt = Date.now();
const pending = [];
const timer = setInterval(() => {
  if (sent >= total) return;
  sent += 1;
  pending.push(one());
}, intervalMs);

await new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 1500));
clearInterval(timer);
await Promise.all(pending);
while (sent < total) { sent += 1; await one(); }

const elapsed = (Date.now() - startedAt) / 1000;
const summary = {
  phase: `${ratePerMinute}/min for ${seconds}s`,
  sent,
  elapsed: Number(elapsed.toFixed(1)),
  p50: Number(pct(latencies, 50).toFixed(0)),
  p95: Number(pct(latencies, 95).toFixed(0)),
  p99: Number(pct(latencies, 99).toFixed(0)),
  max: Number(Math.max(...latencies).toFixed(0)),
  statuses: Object.fromEntries([...statuses.entries()].sort((a, b) => b[1] - a[1])),
  failures,
};
console.log(JSON.stringify(summary, null, 1));
