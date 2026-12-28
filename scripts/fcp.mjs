// قياس FCP: بارد على 1440 (ذاكرة معطّلة) ومخزّن على 390 (زيارة ثانية).
import { spawn } from 'node:child_process';

const url = process.argv[2] || 'https://ramz.page/p/demomenu';
const PORT = 9466;

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--force-device-scale-factor=1', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/cdp-fcp', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function endpoint() {
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return (await r.json()).webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error('no endpoint');
}
function connect(u) {
  const ws = new WebSocket(u);
  let id = 0; const pending = new Map(); const events = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
    else if (m.method && events.has(m.method)) { for (const fn of events.get(m.method)) fn(m.params); events.delete(m.method); }
  });
  const ready = new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: mid, method, params, sessionId })); });
  const once = (method) => new Promise((res) => { const l = events.get(method) || []; l.push(res); events.set(method, l); });
  return { send, once, ready };
}

const b = connect(await endpoint());
await b.ready;
const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
const s = (m, p) => b.send(m, p, sessionId);
await s('Page.enable');
await s('Runtime.enable');
await s('Network.enable');
await b.send('Target.activateTarget', { targetId });
await s('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__perf = { paint: [], lcp: [] };
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.paint.push({ name: e.name, t: e.startTime }); }).observe({ type: 'paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp.push({ t: e.startTime, size: e.size }); }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch (e) {}`,
});

async function measure(width, mobile, cold) {
  await s('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile });
  await s('Network.setCacheDisabled', { cacheDisabled: cold });
  if (cold) await s('Network.clearBrowserCache');
  const loaded = b.once('Page.loadEventFired');
  await s('Page.navigate', { url: `${url}?fcp=${Date.now()}` });
  await loaded;
  const res = await s('Runtime.evaluate', {
    awaitPromise: true, returnByValue: true,
    expression: `(async () => {
      await new Promise((r) => setTimeout(r, 2500));
      const nav = performance.getEntriesByType('navigation')[0] || {};
      const allPaint = [...(window.__perf ? window.__perf.paint : []), ...performance.getEntriesByType('paint')];
      const paint = allPaint.find((e) => e.name === 'first-contentful-paint');
      const firstPaint = allPaint.find((e) => e.name === 'first-paint');
      const lcpList = [...(window.__perf ? window.__perf.lcp : []), ...performance.getEntriesByType('largest-contentful-paint')];
      const lcp = lcpList.slice(-1)[0];
      const transfer = performance.getEntriesByType('resource').reduce((sum, e) => sum + (e.transferSize || 0), 0);
      return {
        fcp: paint ? Math.round(paint.startTime ?? paint.t) : null,
        fp: firstPaint ? Math.round(firstPaint.startTime ?? firstPaint.t) : null,
        ttfb: nav.responseStart ? Math.round(nav.responseStart) : null,
        domContentLoaded: nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null,
        load: nav.loadEventEnd ? Math.round(nav.loadEventEnd) : null,
        lcp: lcp ? Math.round(lcp.startTime ?? lcp.t) : null,
        transferKB: Math.round(transfer / 1024),
        requests: performance.getEntriesByType('resource').length,
      };
    })()`,
  });
  return res.result.value;
}

const cold1440 = await measure(1440, false, true);
const warm390a = await measure(390, true, false);
const warm390 = await measure(390, true, false);
console.log(JSON.stringify({ cold1440, warm390: warm390, warm390first: warm390a }, null, 2));
await b.send('Target.closeTarget', { targetId });
chrome.kill('SIGTERM');
