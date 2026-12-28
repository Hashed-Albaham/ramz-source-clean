// قياس محاذاة مع رسم المستطيلات على الصورة نفسها، ليطابق الدليل الصورة.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const url = process.argv[2] || 'https://ramz.page/p/demomenu';
const out = process.argv[3] || '/tmp/align';
const widths = [390, 1440];
const PORT = 9444;

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--force-device-scale-factor=1', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/cdp-align', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function endpoint() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return (await res.json()).webSocketDebuggerUrl;
    } catch {}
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

const out_ = [];
for (const w of widths) {
  await s('Emulation.setDeviceMetricsOverride', { width: w, height: 1500, deviceScaleFactor: 1, mobile: w < 700 });
  const loaded = b.once('Page.loadEventFired');
  await s('Page.navigate', { url: `${url}?v=${Date.now()}` });
  await loaded;
  const r = await s('Runtime.evaluate', {
    awaitPromise: true, returnByValue: true,
    expression: `(async () => {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const rect = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height), left: Math.round(b.left), right: Math.round(b.right) }; };
      const sect = document.querySelector('.sect');
      const head = sect.querySelector('.sect-head');
      const h2 = head.querySelector('h2');
      const grid = sect.querySelector('.grid');
      const card = grid.querySelector('.item');
      const feat = sect.querySelector('.feat');
      const side = document.querySelector('.side');
      const shell = document.querySelector('.shell');
      const cs = (el, prop) => el ? getComputedStyle(el)[prop] : null;
      // رسم المستطيلات على الصورة: أحمر للعنوان، أزرق لأول بطاقة، أخضر للمميز، برتقالي لنص العنوان
      const marks = [
        [head, '#ff0000'], [card, '#0000ff'], [feat, '#00a000'], [h2, '#ff8c00'],
      ];
      for (const [el, color] of marks) {
        if (!el) continue;
        const b = el.getBoundingClientRect();
        const d = document.createElement('div');
        d.setAttribute('data-mark', color);
        d.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;border:2px solid ' + color + ';left:' + b.left + 'px;top:' + b.top + 'px;width:' + b.width + 'px;height:' + b.height + 'px';
        document.body.appendChild(d);
      }
      return {
        innerWidth: window.innerWidth,
        clientWidth: document.documentElement.clientWidth,
        devicePixelRatio: window.devicePixelRatio,
        shell: rect(shell), side: rect(side),
        sect: rect(sect), head: rect(head), h2: rect(h2), grid: rect(grid), card: rect(card), feat: rect(feat),
        headStyle: { direction: cs(head, 'direction'), display: cs(head, 'display'), justifyContent: cs(head, 'justifyContent') },
        gridStyle: { direction: cs(grid, 'direction'), display: cs(grid, 'display'), justifyContent: cs(grid, 'justifyContent'), gridTemplateColumns: cs(grid, 'gridTemplateColumns') },
        rightDelta: { h2_vs_card: rect(h2).right - rect(card).right, head_vs_card: rect(head).right - rect(card).right, feat_vs_card: rect(feat).right - rect(card).right },
      };
    })()`,
  });
  const shot = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const buf = Buffer.from(shot.data, 'base64');
  const file = `${out}-${w}.png`;
  await writeFile(file, buf);
  out_.push({ requested: w, file, pngWidth: buf.readUInt32BE(16), pngHeight: buf.readUInt32BE(20), ...r.result.value });
}
console.log(JSON.stringify(out_, null, 2));
await b.send('Target.closeTarget', { targetId });
chrome.kill('SIGTERM');
