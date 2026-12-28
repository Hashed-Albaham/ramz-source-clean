// مراقب الحصة اليومية: يقرأ استهلاك اليوم من Cloudflare GraphQL ويحسب النسبة
// من حدود الخطة المجانية. يخرج بالرمز 1 حين يبلغ أي بند 70% أو أكثر، فلا
// يحتاج المنبّه إلى قراءة أرقام: يكفي رمز الخروج.
//
// قراءة فقط. لا يطبع التوكن.
import { readFileSync } from 'node:fs';

const token = readFileSync('/home/sandbox/.vault/cloudflare-api-token-677521/password', 'utf8').trim();
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const day = new Date().toISOString().slice(0, 10);

// حدود الخطة المجانية كما تنشرها Cloudflare (يومية).
const LIMITS = {
  requests: 100000,     // طلبات Workers
  rowsRead: 5000000,    // صفوف D1 المقروءة
  rowsWritten: 100000,  // صفوف D1 المكتوبة
  r2ClassA: 1000000 / 30, // Class A شهرياً، ويُقاس هنا بحصة يومية تقديرية
  r2ClassB: 10000000 / 30,
};

const query = `query($account: String!, $day: Date!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      workersInvocationsAdaptive(limit: 100, filter: { date_geq: $day, date_leq: $day }) {
        sum { requests errors }
      }
      d1AnalyticsAdaptiveGroups(limit: 100, filter: { date_geq: $day, date_leq: $day }) {
        sum { rowsRead rowsWritten }
      }
      r2OperationsAdaptiveGroups(limit: 100, filter: { date_geq: $day, date_leq: $day }) {
        sum { requests }
        dimensions { actionType }
      }
    }
  }
}`;

const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ query, variables: { account: ACCOUNT, day } }),
});
const payload = await response.json();
if (payload.errors) {
  console.error('تعذّرت قراءة التحليلات:', JSON.stringify(payload.errors).slice(0, 300));
  process.exit(2);
}

const account = payload.data.viewer.accounts[0];
const sum = (list, key) => (list || []).reduce((total, item) => total + Number(item.sum[key] || 0), 0);

const usage = {
  requests: sum(account.workersInvocationsAdaptive, 'requests'),
  rowsRead: sum(account.d1AnalyticsAdaptiveGroups, 'rowsRead'),
  rowsWritten: sum(account.d1AnalyticsAdaptiveGroups, 'rowsWritten'),
  r2ClassA: (account.r2OperationsAdaptiveGroups || [])
    .filter((row) => ['PutObject', 'ListObjects', 'ListBuckets', 'CopyObject', 'HeadBucket'].includes(row.dimensions.actionType))
    .reduce((total, row) => total + Number(row.sum.requests || 0), 0),
  r2ClassB: (account.r2OperationsAdaptiveGroups || [])
    .filter((row) => ['GetObject', 'HeadObject'].includes(row.dimensions.actionType))
    .reduce((total, row) => total + Number(row.sum.requests || 0), 0),
};

const rows = Object.entries(usage).map(([key, value]) => {
  const limit = LIMITS[key] || 1;
  const ratio = value / limit;
  return { key, value, limit: Math.round(limit), percent: Number((ratio * 100).toFixed(1)) };
});

const worst = rows.reduce((top, row) => (row.percent > top.percent ? row : top), rows[0]);
console.log(JSON.stringify({ day, rows, worst: worst.key, worstPercent: worst.percent }, null, 1));
if (worst.percent >= 70) {
  console.log(`تنبيه: ${worst.key} بلغ ${worst.percent}% من الحصة اليومية`);
  process.exit(1);
}
