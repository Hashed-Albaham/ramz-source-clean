// استهلاك اليوم من Cloudflare: طلبات Workers، وصفوف D1، وعمليات R2.
// قراءة فقط، ولا يطبع التوكن.
import { readFileSync } from 'node:fs';

const token = readFileSync('/home/sandbox/.vault/cloudflare-api-token-677521/password', 'utf8').trim();
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const day = new Date().toISOString().slice(0, 10);

const query = `query($account: String!, $day: Date!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      workersInvocationsAdaptive(limit: 100, filter: { date_geq: $day, date_leq: $day }) {
        sum { requests errors subrequests }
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
console.log(JSON.stringify(payload, null, 1).slice(0, 2500));
