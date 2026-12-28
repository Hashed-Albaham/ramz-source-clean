// لقطات إنتاج بعد انتظار الخطوط فعلاً + قياسات هندسية للتخطيط.
// الاستخدام: node scripts/prod-shot.mjs <outDir> <slug> <name> [slug name ...]
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';

const args = process.argv.slice(2);
const outDir = args.shift() || '/tmp/prod3';
const pairs = [];
while (args.length) pairs.push({ slug: args.shift(), name: args.shift() });

const WIDTHS = [390, 1440];
const PORT = 9333;
const base = 'https://ramz.page';

await mkdir(outDir, { recursive: true });

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--force-device-scale-factor=1', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/cdp-profile', 'about:blank',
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
  throw new Error('chrome debug endpoint did not open');
}

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const events = new Map();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    } else if (msg.method && events.has(msg.method)) {
      for (const fn of events.get(msg.method)) fn(msg.params);
      events.delete(msg.method);
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
  });
  const once = (method) => new Promise((resolve) => {
    const list = events.get(method) || [];
    list.push(resolve);
    events.set(method, list);
  });
  return { ws, send, once, ready };
}

const PROBE = `(async () => {
  await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; };
  const h1 = document.querySelector('h1');
  const img = document.querySelector('.feat img');
  const txt = document.querySelector('.feat .ftxt');
  const price = document.querySelector('.feat .price');
  const ib = box(img);
  const tb = box(txt);
  const pb = box(price);
  const sections = [...document.querySelectorAll('.sect')].map((sect) => {
    const h = sect.querySelector('.sect-head');
    const g = sect.querySelector('.grid');
    const f = sect.querySelector('.feat');
    const cards = g ? [...g.children] : [];
    return {
      name: (sect.querySelector('h2') || {}).textContent || '',
      head: box(h),
      feat: box(f),
      grid: box(g),
      cards: cards.length,
      first: cards.length ? box(cards[0]) : null,
      last: cards.length ? box(cards[cards.length - 1]) : null,
      dir: g ? getComputedStyle(g).direction : null,
      justify: g ? getComputedStyle(g).justifyContent : null,
    };
  });
  const head = document.querySelector('.sect-head');
  const feat = document.querySelector('.feat');
  const grid = document.querySelector('.grid');
  const cards = grid ? [...grid.children] : [];
  const cardBoxes = cards.map((c) => box(c));
  const gridStyle = grid ? getComputedStyle(grid) : null;
  const cardWidth = cardBoxes.length ? cardBoxes[0].w : null;
  const gap = gridStyle ? parseFloat(gridStyle.columnGap || '0') : 0;
  const rowWidth = grid ? box(grid).w : 0;
  const columnsPossible = cardWidth ? Math.floor((rowWidth + gap) / (cardWidth + gap)) : 0;
  const firstRowY = cardBoxes.length ? cardBoxes[0].y : null;
  const firstRowCount = cardBoxes.filter((b) => b.y === firstRowY).length;
  return {
    innerWidth: window.innerWidth,
    clientWidth: document.documentElement.clientWidth,
    devicePixelRatio: window.devicePixelRatio,
    h1Family: h1 ? getComputedStyle(h1).fontFamily : null,
    kufi500: document.fonts.check('500 16px "Noto Kufi Arabic"'),
    kufi600: document.fonts.check('600 16px "Noto Kufi Arabic"'),
    kufi700: document.fonts.check('700 16px "Noto Kufi Arabic"'),
    img: ib, txt: tb, price: pb,
    overlapImgText: (ib && tb) ? Math.max(0, Math.min(ib.bottom, tb.bottom) - Math.max(ib.top, tb.top)) : null,
    priceHitsText: (pb && tb) ? (pb.bottom > tb.top && pb.top < tb.bottom && pb.left < tb.right && pb.right > tb.left) : null,
    textBelowImage: (ib && tb) ? (ib.bottom <= tb.top) : null,
    sections,
    head: box(head), feat: box(feat), gridBox: box(grid),
    gridDirection: gridStyle ? gridStyle.direction : null,
    gridJustify: gridStyle ? gridStyle.justifyContent : null,
    firstCard: cardBoxes[0] || null,
    cardWidth, gap, rowWidth, columnsPossible, firstRowCount, cards: cardBoxes.length,
    chips: [...document.querySelectorAll('.chip')].map((c) => ({ t: c.textContent.trim(), x: Math.round(c.getBoundingClientRect().left) })),
    ctaBar: Boolean(document.querySelector('.cta-bar')),
  };
})()`;

const browser = connect(await endpoint());
await browser.ready;

const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
const s = (method, params) => browser.send(method, params, sessionId);

await s('Page.enable');
await s('Runtime.enable');

const report = [];
const failures = [];

for (const { slug, name } of pairs) {
  for (const width of WIDTHS) {
    await s('Emulation.setDeviceMetricsOverride', { width, height: 1700, deviceScaleFactor: 1, mobile: width < 700 });
    const loaded = browser.once('Page.loadEventFired');
    await s('Page.navigate', { url: `${base}/p/${slug}?v=${Date.now()}` });
    await loaded;
    const probe = await s('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: PROBE });
    const value = probe.result.value;
    const shot = await s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    const buffer = Buffer.from(shot.data, 'base64');
    const pngWidth = buffer.readUInt32BE(16);
    const pngHeight = buffer.readUInt32BE(20);
    const file = `${outDir}/${name}-${width}.png`;
    await writeFile(file, buffer);
    report.push({ name, width, file, pngWidth, pngHeight, ...value });

    const tag = `${name}@${width}`;
    if (value.innerWidth !== width) failures.push(`${tag}: عرض النافذة ${value.innerWidth} لا ${width}`);
    if (pngWidth !== value.innerWidth) failures.push(`${tag}: عرض الصورة ${pngWidth} لا يساوي innerWidth ${value.innerWidth}`);
    if (value.img && value.txt) {
      if (!value.textBelowImage) failures.push(`${tag}: النص ليس أسفل الصورة (img.bottom=${value.img.bottom}, txt.top=${value.txt.top})`);
      if (value.overlapImgText > 0) failures.push(`${tag}: تداخل رأسي بين الصورة والنص = ${value.overlapImgText}px`);
      if (value.priceHitsText) failures.push(`${tag}: كبسولة السعر تتقاطع مع النص`);
    } else if (name === 'menu') {
      failures.push(`${tag}: لم أجد صورة/نص البطاقة المميزة`);
    }
    if (name === 'menu' && Array.isArray(value.sections)) {
      for (const sect of value.sections) {
        const anchor = sect.head;
        if (!anchor) continue;
        if (sect.feat && Math.abs(sect.feat.right - anchor.right) > 2) {
          failures.push(`${tag} «${sect.name}»: البطاقة المميزة تنتهي عند ${sect.feat.right} والعنوان عند ${anchor.right}`);
        }
        if (sect.first && Math.abs(sect.first.right - anchor.right) > 2) {
          failures.push(`${tag} «${sect.name}»: أول بطاقة تنتهي عند ${sect.first.right} والعنوان عند ${anchor.right}`);
        }
      }
    }
    if (name === 'menu' && value.head && value.firstCard) {
      if (Math.abs(value.firstCard.right - value.head.right) > 2) {
        failures.push(`${tag}: أول بطاقة تنتهي عند ${value.firstCard.right} والعنوان عند ${value.head.right} (فرق ${value.firstCard.right - value.head.right}px)`);
      }
      if (value.feat && Math.abs(value.feat.right - value.head.right) > 2) {
        failures.push(`${tag}: البطاقة المميزة تنتهي عند ${value.feat.right} والعنوان عند ${value.head.right} (فرق ${value.feat.right - value.head.right}px)`);
      }
    }
    if (name === 'menu' && value.cardWidth) {
      if (value.firstRowCount > value.columnsPossible) {
        failures.push(`${tag}: عدد البطاقات في الصف (${value.firstRowCount}) أكبر من الأعمدة الممكنة (${value.columnsPossible})`);
      }
      if (value.columnsPossible < 2) failures.push(`${tag}: عمود واحد فقط (عرض البطاقة ${value.cardWidth} من ${value.rowWidth})`);
    }
  }
}

await writeFile(`${outDir}/report.json`, JSON.stringify({ report, failures }, null, 2));
console.log(JSON.stringify({ report, failures }, null, 2));
if (failures.length) console.error('\nفشل القياس:\n' + failures.join('\n'));

await browser.send('Target.closeTarget', { targetId });
chrome.kill('SIGTERM');
process.exitCode = failures.length ? 1 : 0;
