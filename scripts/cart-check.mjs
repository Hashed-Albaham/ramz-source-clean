// فحص السلة في متصفح حقيقي: إضافة، مجموع، صورة PNG، وPDF من نفس الصفحة.
import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';

const url = process.argv[2] || 'https://ramz.page/p/demomenu';
const outDir = process.argv[3] || '/tmp/cart';
const PORT = 9455;
await mkdir(outDir, { recursive: true });

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--force-device-scale-factor=1', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=/tmp/cdp-cart', 'about:blank',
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
await s('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });

const loaded = b.once('Page.loadEventFired');
await s('Page.navigate', { url: `${url}?v=${Date.now()}` });
await loaded;

const failures = [];
const result = {};

const step1 = await s('Runtime.evaluate', {
  awaitPromise: true, returnByValue: true,
  expression: `(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const adds = [...document.querySelectorAll('[data-cart-add]')];
    const first = adds[0];
    const second = adds[1];
    first.click(); first.click(); second.click();
    document.querySelector('[data-cart-open]').click();
    await new Promise((r) => setTimeout(r, 120));
    const lines = [...document.querySelectorAll('.cart-line')].map((row) => ({
      name: row.querySelector('.cl-name').textContent,
      qty: row.querySelector('.cl-n').textContent,
      sum: row.querySelector('.cl-sum').textContent,
    }));
    const total = (document.querySelector('[data-cart-total]') || {}).textContent || '';
    const badge = (document.querySelector('[data-cart-count]') || {}).textContent || '';
    const stored = sessionStorage.getItem(RamzCart.key);
    const panel = document.querySelector('[data-cart-panel]');
    return {
      adds: adds.length,
      lines, total, badge,
      stored: stored ? Object.keys(JSON.parse(stored)) : null,
      key: RamzCart.key,
      panelOpen: panel && !panel.hidden,
      state: RamzCart.state(),
      sendDisabled: document.querySelector('[data-cart-send]').disabled,
    };
  })()`,
});
Object.assign(result, step1.result.value);
const shot1 = await s('Page.captureScreenshot', { format: 'png' });
await writeFile(`${outDir}/cart-390.png`, Buffer.from(shot1.data, 'base64'));

const step2 = await s('Runtime.evaluate', {
  awaitPromise: true, returnByValue: true,
  expression: `(async () => {
    const canvas = document.querySelector('[data-cart-canvas]');
    // ارسم الفاتورة عبر المسار نفسه الذي يستخدمه زر الصورة
    const p = { merchant: 'مطعم بيت الشام', title: 'قائمة', date: '2026-12-27', currency: 'ر.س',
      lines: RamzCart.state().lines.map((l) => ({ name: (document.querySelector('.cart-line[data-id="'+l.id+'"] .cl-name')||{}).textContent || l.id, price: 0, qty: l.qty })),
      totalLabel: 'الإجمالي', nameLabel: 'الاسم', phoneLabel: 'الرقم', dir: 'rtl' };
    // نستخدم بيانات الصفحة الحقيقية بدل تقدير السعر
    const data = JSON.parse(document.getElementById('cart-data').textContent);
    const byId = {}; data.items.forEach((it) => { byId[it.id] = it; });
    // رؤوس الأعمدة وتسمياتها من بيانات الصفحة نفسها، لا payload ناقص: غيابها هنا
    // كان يجعل ملف PNG يكذب ويقول إن الفاتورة بلا رؤوس.
    const L = data.labels || {};
    p.itemLabel = L.item || 'الصنف';
    p.sumLabel = L.sum || 'المبلغ';
    p.qtyLabel = L.qty || 'الكمية';
    p.thanksLabel = L.thanks || 'شكراً لطلبك';
    p.url = data.url || '';
    p.ref = '#' + Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0');
    p.lines = RamzCart.state().lines.map((l) => ({ name: byId[l.id].name, price: Number(String(byId[l.id].price).replace(/[^0-9.]/g,'')) || 0, qty: l.qty }));
    canvas.hidden = false;
    canvas.style.position = 'fixed'; canvas.style.inset = '0'; canvas.style.zIndex = '9999';
    canvas.style.width = '100%'; canvas.style.height = 'auto';
    const drawn = RamzCart.draw(canvas, p);
    const pngBlob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const jpgBlob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    const jpg = new Uint8Array(await jpgBlob.arrayBuffer());
    const pdf = RamzCartCore.pdfFromJpeg(jpg, canvas.width, canvas.height);
    const pngHead = new Uint8Array(await pngBlob.slice(0, 8).arrayBuffer());
    const toB64 = (blob) => new Promise((resolve) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    const pngB64 = await toB64(pngBlob);
    let pdfB64 = '';
    const pdfBlob = new Blob([pdf], { type: 'application/pdf' });
    pdfB64 = await toB64(pdfBlob);
    return {
      pngBytes: pngBlob.size,
      pngHead: Array.from(pngHead),
      jpgBytes: jpgBlob.size,
      pdfBytes: pdf.length,
      pdfHead: String.fromCharCode(...pdf.slice(0, 8)),
      pdfTail: String.fromCharCode(...pdf.slice(-8)),
      canvas: { w: canvas.width, h: canvas.height },
      pngB64,
      pdfB64,
    };
  })()`,
});
Object.assign(result, step2.result.value);
const shot2 = await s('Page.captureScreenshot', { format: 'png' });
await writeFile(`${outDir}/invoice-390.png`, Buffer.from(shot2.data, 'base64'));

// ملفات الفاتورة الحقيقية كما تُنزَّل للمستخدم
if (result.pngB64) await writeFile(`${outDir}/ramz-order.png`, Buffer.from(result.pngB64, 'base64'));
if (result.pdfB64) await writeFile(`${outDir}/ramz-order.pdf`, Buffer.from(result.pdfB64, 'base64'));
delete result.pngB64;
delete result.pdfB64;

// تحقّقات
if (!result.panelOpen) failures.push('لوحة السلة لم تُفتح');
if (result.lines.length !== 2) failures.push(`عدد سطور السلة ${result.lines.length} لا 2`);
if (result.badge !== '3') failures.push(`شارة العدد «${result.badge}» لا 3`);
if (!result.total) failures.push('الإجمالي فارغ');
if (result.sendDisabled) failures.push('زر الإرسال معطّل مع سلة غير فارغة');
if (!result.key || !result.key.startsWith('ramz:cart:')) failures.push(`مفتاح التخزين «${result.key}» ليس ramz:cart:<slug>`);
if (!result.pngBytes || result.pngBytes < 1000) failures.push(`PNG صغير جداً (${result.pngBytes})`);
if (result.pngHead.join(',') !== '137,80,78,71,13,10,26,10') failures.push('PNG بلا ترويسة صحيحة');
if (result.pdfHead !== '%PDF-1.4') failures.push(`PDF بلا ترويسة %PDF-1.4 (${result.pdfHead})`);
if (!result.pdfTail.includes('%%EOF')) failures.push('PDF بلا نهاية %%EOF');
if (!result.pdfBytes || result.pdfBytes < 1000) failures.push(`PDF صغير جداً (${result.pdfBytes})`);

console.log(JSON.stringify({ result, failures }, null, 2));
if (failures.length) console.error('\nفشل فحص السلة:\n' + failures.join('\n'));
await b.send('Target.closeTarget', { targetId });
chrome.kill('SIGTERM');
process.exitCode = failures.length ? 1 : 0;
