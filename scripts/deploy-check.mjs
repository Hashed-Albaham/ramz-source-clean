// قياس نافذة الـ 404 بعد النشر، ثم بوابة جاهزية.
//
// الاستخدام:
//   node scripts/deploy-check.mjs --config wrangler.preview.jsonc --base https://x.workers.dev
//   node scripts/deploy-check.mjs --config wrangler.jsonc --base https://y.workers.dev --gate-only
//
// --gate-only يفحص بلا نشر: مفيد بعد نشر يدوي، وللتأكد قبل إعلان النشر.

import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const get = (flag, fallback = null) => {
  const index = args.indexOf(flag);
  return index === -1 ? fallback : args[index + 1];
};

const config = get('--config', 'wrangler.jsonc');
const base = (get('--base') || '').replace(/\/$/, '');
const gateOnly = args.includes('--gate-only');
const windowSeconds = Number(get('--window', '120'));

if (!base) {
  console.error('مطلوب --base');
  process.exit(2);
}

// الحالات المتوقعة لكل مسار: أي شيء آخر يُعد غير جاهز.
const ROUTES = [
  ['/healthz', [200]],
  ['/', [200]],
  ['/pricing', [200]],
  ['/robots.txt', [200]],
  ['/llms.txt', [200]],
  ['/sitemap.xml', [200]],
  ['/assets/site.css', [200]],
  ['/app', [303, 200]],
  ['/admin/users', [303, 200]],
  ['/login', [200]],
];

async function statusOf(path) {
  try {
    const response = await fetch(base + path, { redirect: 'manual', headers: { 'cache-control': 'no-cache' } });
    await response.arrayBuffer();
    return response.status;
  } catch (error) {
    return `ERR:${error?.cause?.code || error?.name || 'fail'}`;
  }
}

async function snapshot() {
  const results = await Promise.all(ROUTES.map(async ([path]) => [path, await statusOf(path)]));
  return new Map(results);
}

function evaluate(map) {
  const bad = [];
  for (const [path, expected] of ROUTES) {
    const actual = map.get(path);
    if (!expected.includes(actual)) bad.push(`${path}=${actual}`);
  }
  return bad;
}

async function gate() {
  const started = Date.now();
  let attempt = 0;
  const history = new Map();
  while (Date.now() - started < windowSeconds * 1000) {
    attempt += 1;
    const map = await snapshot();
    for (const [path, status] of map) {
      if (!history.has(path)) history.set(path, []);
      history.get(path).push(status);
    }
    const bad = evaluate(map);
    if (!bad.length) {
      const ms = Date.now() - started;
      return { ready: true, ms, attempt, history };
    }
    await sleep(200);
  }
  return { ready: false, ms: windowSeconds * 1000, attempt, history };
}

function report(history) {
  for (const [path, statuses] of history) {
    const unique = [...new Set(statuses.map(String))];
    const bad = statuses.filter((s) => !ROUTES.find(([p]) => p === path)[1].includes(s));
    console.log(`  ${path.padEnd(18)} أول=${statuses[0]}  غير-جاهز=${bad.length}/${statuses.length}  القيم=${unique.join(',')}`);
  }
}

const startedAt = new Date().toISOString();
let deployMs = 0;

if (!gateOnly) {
  // ختم وقت البناء قبل النشر: sitemap lastmod يقرأه، فيتغيّر مع كل بناء حقيقي.
  const stamp = spawnSync('node', ['scripts/stamp-build.mjs'], { encoding: 'utf8' });
  if (stamp.status !== 0) {
    console.error(stamp.stderr || 'تعذر ختم وقت البناء');
    process.exit(1);
  }
  console.log(`نشر ${config} ...`);
  const deployStart = Date.now();
  const result = spawnSync('npx', ['wrangler', 'deploy', '-c', config], { encoding: 'utf8' });
  deployMs = Date.now() - deployStart;
  if (result.status !== 0) {
    console.error(result.stdout || '');
    console.error(result.stderr || '');
    process.exit(1);
  }
  const version = (result.stdout.match(/Current Version ID: (\S+)/) || [])[1] || 'unknown';
  console.log(`تم النشر في ${deployMs} مللي — النسخة ${version}`);
}

console.log(`فحص ${base} — بدأ ${startedAt}`);
const outcome = await gate();
console.log(
  outcome.ready
    ? `جاهز بعد ${outcome.ms} مللي (${outcome.attempt} محاولة)`
    : `لم يصبح جاهزاً خلال ${windowSeconds} ثانية`,
);
report(outcome.history);
if (!outcome.ready) process.exit(1);
