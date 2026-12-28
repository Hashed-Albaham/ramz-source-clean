// فحص المحرك على السلّم المنشور فعلاً في القاعدة، لا على سلّم في الملف.
// يفشل إذا اختلف quote(حدود خطة) عن سعرها المنشور: هذا ما يمنع أن تصير صفحة
// الأسعار فخّاً بعد أي تعديل في الإدارة (تصميم المنشئ، القسم 11).
//
// التشغيل: node test/pricing-live.mjs --db ramz-db-preview

import { execFileSync } from 'node:child_process';
import { quote, buildLadder, DIMENSIONS, annualFactorFromSettings } from '../src/lib/quote.js';

const args = process.argv.slice(2);
const at = (flag, fallback) => { const i = args.indexOf(flag); return i === -1 ? fallback : args[i + 1]; };
const dbName = at('--db', 'ramz-db-preview');
const sql = 'SELECT key, price_monthly, price_annual, limits_json, scans, analytics_days, seats, domains, is_active FROM plans ORDER BY sort_order';

let rows = null;
try {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', dbName, '--remote', '--json', '--command', sql], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024,
  });
  rows = JSON.parse(out.slice(out.indexOf('[')))[0].results;
} catch (error) {
  const text = String(error?.stderr || error?.message || '');
  console.error(`تعذّرت قراءة القاعدة ${dbName}: ${text.split('\n').find((line) => line.includes('no such column')) || text.split('\n')[0]}`);
  process.exitCode = 2;
}

if (rows) {
  const active = rows.filter((row) => row.is_active === 1);
  const factor = annualFactorFromSettings({});
  const ladder = buildLadder(active.map((row) => ({
    key: row.key,
    price: row.price_monthly,
    priceAnnual: row.price_annual,
    limits: {
      ...JSON.parse(row.limits_json || '{}'),
      scans: row.scans, analyticsDays: row.analytics_days, seats: row.seats, domains: row.domains,
    },
  })), { annualFactor: factor });

  let passed = 0;
  const failures = [];
  const check = (condition, label, detail = '') => {
    if (condition) { passed += 1; return; }
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
  };

  for (const plan of ladder) {
    const monthly = quote({ ladder, selection: plan.limits });
    check(monthly.total === plan.price, `${plan.key}: حدوده الشهرية تعيد ${plan.price}`, String(monthly.total));
    if (plan.price > 0) {
      const annual = quote({ ladder, selection: plan.limits, period: 'annual', annualFactor: factor });
      check(annual.total === plan.priceAnnual, `${plan.key}: حدوده السنوية تعيد ${plan.priceAnnual}`, String(annual.total));
      const stored = Number((active.find((row) => row.key === plan.key) || {}).price_annual || 0);
      if (stored && stored !== plan.priceAnnual) {
        console.log(`  تنبيه: ${plan.key} في الجدول ${stored} سنوياً، والمحرك يحسب ${plan.priceAnnual} (شهر × ${factor})`);
      }
    }
    const bigger = {};
    for (const dimension of DIMENSIONS) {
      const limit = plan.limits[dimension];
      bigger[dimension] = limit === null ? 0 : limit;
    }
    const above = quote({ ladder, selection: bigger });
    check(above.total === null || above.total >= plan.price, `${plan.key}: تركيبة تحتوي حدوده ≥ ${plan.price}`, String(above.total));
  }

  console.log(`السلّم المنشور في ${dbName}: ${ladder.map((plan) => `${plan.key}=${plan.price}`).join(' ')}`);
  console.log(`نجح: ${passed}   فشل: ${failures.length}`);
  failures.forEach((item, index) => console.log(`${index + 1}. ${item}`));
  if (failures.length) process.exitCode = 1;
}
