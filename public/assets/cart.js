/* سلة طلبات الكتالوج: كل الحالة في الصفحة (sessionStorage)، بلا أي طلب شبكة
   وبلا كتابة في القاعدة. الحساب والفاتورة والصورة وPDF كلها هنا. */
(function () {
  'use strict';

  var root = document.getElementById('cart-root');
  var dataEl = document.getElementById('cart-data');
  if (!root || !dataEl) return;

  var model;
  try { model = JSON.parse(dataEl.textContent || '{}'); } catch (error) { return; }
  var items = Array.isArray(model.items) ? model.items : [];
  if (!items.length) return;

  var KEY = 'ramz:cart:' + (model.slug || '');
  var byId = {};
  for (var i = 0; i < items.length; i += 1) byId[String(items[i].id)] = items[i];

  // ---------------------------------------------------------------- أرقام
  var core = window.RamzCartCore || {};
  var parsePrice = core.parsePrice;
  var round2 = core.round2;
  var money = core.money;
  var formatDate = core.formatDate;
  var sumLines = core.sumLines;
  var invoiceText = core.invoiceText;
  var orderText = core.orderText;
  var pdfFromJpeg = core.pdfFromJpeg;
  var clean = core.clean;
  var ltr = core.ltr;
  var waDigits = core.waDigits || function () { return ''; };

  // ---------------------------------------------------------------- الحالة
  function load() {
    var raw = null;
    try { raw = sessionStorage.getItem(KEY); } catch (error) { raw = null; }
    if (!raw) return { lines: [], name: '', phone: '' };
    try {
      var parsed = JSON.parse(raw);
      var lines = Array.isArray(parsed.lines) ? parsed.lines.filter(function (line) {
        return byId[String(line.id)] && line.qty > 0;
      }).map(function (line) {
        return { id: String(line.id), qty: Math.max(1, Math.min(99, Math.round(line.qty))) };
      }) : [];
      return { lines: lines, name: String(parsed.name || '').slice(0, 60), phone: String(parsed.phone || '').slice(0, 25) };
    } catch (error) {
      return { lines: [], name: '', phone: '' };
    }
  }
  function save(state) {
    try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (error) { /* التخزين قد يكون ممنوعاً */ }
  }
  function clear() {
    try { sessionStorage.removeItem(KEY); } catch (error) { /* لا شيء */ }
  }

  var state = load();

  function detailed() {
    return state.lines.map(function (line) {
      var item = byId[line.id];
      var parsed = parsePrice(item.price);
      return { id: line.id, name: item.name, price: parsed === null ? 0 : parsed, qty: line.qty };
    });
  }
  function count() {
    return state.lines.reduce(function (n, line) { return n + line.qty; }, 0);
  }

  // ---------------------------------------------------------------- الرسم على canvas
  var PALETTE = { ink: '#141a17', muted: '#6b726c', line: '#e3ded4', paper: '#ffffff', clay: '#B4471F' };

  function fitText(ctx, text, maxWidth) {
    var value = String(text == null ? '' : text);
    if (ctx.measureText(value).width <= maxWidth) return value;
    var cut = value;
    while (cut.length > 1 && ctx.measureText(cut + '…').width > maxWidth) cut = cut.slice(0, -1);
    return cut + '…';
  }

  function drawInvoice(canvas, payload) {
    var W = 900;
    var PAD = 56;
    var rtl = payload.dir !== 'ltr';
    var lineH = 52;
    var tableHeadH = 42;
    var headH = 156;
    var bandH = 72;
    var footH = 96 + (payload.name ? 30 : 0) + (payload.phone ? 30 : 0);
    var H = headH + tableHeadH + payload.lines.length * lineH + 26 + bandH + footH;

    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(0, 0, W, 10);

    ctx.direction = rtl ? 'rtl' : 'ltr';
    var colWidth = W - PAD * 2;
    var nameX = rtl ? W - PAD : PAD;
    var qtyX = rtl ? 360 : W - 360;
    var sumX = rtl ? 300 : W - 300;
    var startAlign = rtl ? 'right' : 'left';
    // المبلغ يقف على عمود واحد: في العربية محاذاة يمين عند 300 فيمتد يساراً
    // داخل 56..300 ولا يصل إلى عمود الكمية 360. في الإنجليزية محاذاة يسار.
    var endAlign = rtl ? 'right' : 'left';
    var nameCol = 400;
    var y = 84;

    ctx.textAlign = startAlign;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '600 34px "Noto Kufi Arabic","IBM Plex Sans Arabic",system-ui,sans-serif';
    ctx.fillText(fitText(ctx, payload.merchant, colWidth), nameX, y);
    y += 40;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '400 16px "IBM Plex Sans Arabic",system-ui,sans-serif';
    var sub = [];
    if (payload.title && payload.title !== payload.merchant) sub.push(payload.title);
    if (payload.date) sub.push(payload.date);
    if (sub.length) ctx.fillText(fitText(ctx, sub.join(' · '), colWidth), nameX, y);
    y += 26;
    if (payload.ref) {
      ctx.font = '400 13px "IBM Plex Sans Arabic",system-ui,sans-serif';
      ctx.fillText(ltr(payload.ref), nameX, y);
    }

    y = headH;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
    ctx.lineWidth = 1;
    y += 22;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '600 15px "IBM Plex Sans Arabic",system-ui,sans-serif';
    ctx.textAlign = startAlign;
    ctx.fillText(fitText(ctx, payload.itemLabel || '', nameCol), nameX, y);
    ctx.textAlign = 'center';
    ctx.fillText(payload.qtyLabel || '', qtyX, y);
    ctx.textAlign = endAlign;
    ctx.fillText(payload.sumLabel || '', sumX, y);

    y = headH + tableHeadH;
    for (var i = 0; i < payload.lines.length; i += 1) {
      var line = payload.lines[i];
      var price = typeof line.price === 'number' ? line.price : (parsePrice(line.price) || 0);
      if (i > 0) {
        ctx.strokeStyle = PALETTE.line;
        ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
      }
      var base = y + 33;
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '500 19px "IBM Plex Sans Arabic",system-ui,sans-serif';
      ctx.textAlign = startAlign;
      ctx.fillText(fitText(ctx, clean(line.name), nameCol), nameX, base);
      // الكمية بلون النص لا الرمادي: الفاتورة تُطبع، والرمادي 15px غير مقروء.
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '500 15px "IBM Plex Sans Arabic",system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ltr(String(line.qty)), qtyX, base);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '600 19px "IBM Plex Sans Arabic",system-ui,sans-serif';
      ctx.textAlign = endAlign;
      var rowMoney = money(round2(price * line.qty), payload.locale, payload.currency);
      ctx.fillText(payload.locale === 'en' ? ltr(rowMoney) : rowMoney, sumX, base);
      y += lineH;
    }

    y += 26;
    ctx.fillStyle = '#F3EEE6';
    ctx.fillRect(PAD, y, colWidth, bandH);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '500 20px "IBM Plex Sans Arabic",system-ui,sans-serif';
    ctx.textAlign = startAlign;
    ctx.fillText(fitText(ctx, payload.totalLabel || '', colWidth - 240), nameX - (rtl ? 16 : -16), y + 44);
    ctx.fillStyle = PALETTE.clay;
    ctx.font = '600 32px "Noto Kufi Arabic",system-ui,sans-serif';
    // مبلغ الإجمالي في الطرف المقابل للتسمية: يسار الشريط في العربية.
    ctx.textAlign = rtl ? 'left' : 'right';
    var totalMoney = money(sumLines(payload.lines), payload.locale, payload.currency);
    ctx.fillText(payload.locale === 'en' ? ltr(totalMoney) : totalMoney, rtl ? PAD + 16 : W - PAD - 16, y + 46);
    y += bandH + 34;

    ctx.fillStyle = PALETTE.muted;
    ctx.font = '400 17px "IBM Plex Sans Arabic",system-ui,sans-serif';
    ctx.textAlign = startAlign;
    if (payload.name) { ctx.fillText(fitText(ctx, (payload.nameLabel || '') + ': ' + clean(payload.name), colWidth), nameX, y); y += 30; }
    if (payload.phone) { ctx.fillText(ltr((payload.phoneLabel || '') + ': ' + clean(payload.phone)), nameX, y); y += 30; }

    ctx.strokeStyle = PALETTE.line;
    ctx.beginPath(); ctx.moveTo(PAD, H - 64); ctx.lineTo(W - PAD, H - 64); ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '500 15px "IBM Plex Sans Arabic",system-ui,sans-serif';
    ctx.textAlign = startAlign;
    ctx.fillText(fitText(ctx, payload.thanksLabel || '', colWidth), nameX, H - 36);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '400 13px "IBM Plex Sans Arabic",system-ui,sans-serif';
    ctx.fillText(fitText(ctx, payload.url || '', colWidth), nameX, H - 14);
    return { width: W, height: H };
  }

  // ---------------------------------------------------------------- الواجهة
  var L = model.labels || {};
  var els = {
    // زر الطلب في الشريط السفلي خارج جذر السلة: يُبحث عنه في الصفحة أيضاً.
    button: root.querySelector('[data-cart-open]') || document.querySelector('[data-cart-open]'),
    badge: root.querySelector('[data-cart-count]') || document.querySelector('[data-cart-count]'),
    panel: root.querySelector('[data-cart-panel]'),
    lines: root.querySelector('[data-cart-lines]'),
    total: root.querySelector('[data-cart-total]'),
    empty: root.querySelector('[data-cart-empty]'),
    name: root.querySelector('[data-cart-name]'),
    phone: root.querySelector('[data-cart-phone]'),
    close: root.querySelector('[data-cart-close]'),
    clear: root.querySelector('[data-cart-clear]'),
    send: root.querySelector('[data-cart-send]'),
    share: root.querySelector('[data-cart-share]'),
    image: root.querySelector('[data-cart-image]'),
    pdf: root.querySelector('[data-cart-pdf]'),
    print: root.querySelector('[data-cart-print]'),
    canvas: root.querySelector('[data-cart-canvas]'),
    scrim: root.querySelector('[data-cart-scrim]'),
    browse: root.querySelector('[data-cart-browse]'),
  };

  function payload() {
    return {
      merchant: model.merchant || '',
      title: model.title || '',
      date: formatDate(new Date(), model.locale),
      locale: model.locale,
      lines: detailed(),
      currency: model.currency || '',
      totalLabel: L.total || 'الإجمالي',
      nameLabel: L.name || 'الاسم',
      phoneLabel: L.phone || 'الرقم',
      itemLabel: L.item || (model.locale === 'en' ? 'Item' : 'الصنف'),
      sumLabel: L.sum || (model.locale === 'en' ? 'Amount' : 'المبلغ'),
      qtyLabel: L.qty || (model.locale === 'en' ? 'Qty' : 'الكمية'),
      thanksLabel: L.thanks || (model.locale === 'en' ? 'Thank you for your order' : 'شكراً لطلبك'),
      ref: '#' + (Date.now() % 1679616).toString(36).toUpperCase().padStart(4, '0'),
      name: state.name,
      phone: state.phone,
      url: model.url || '',
      dir: model.locale === 'en' ? 'ltr' : 'rtl',
    };
  }

  function render() {
    // إشعار واحد لكل تغيير في السلة: الشريط في التصميم يُشتق من هذه الحالة
    // ولا يحتفظ برقمه، فلا يتفرّق رقمان بعد حذف أو زيادة من اللوحة.
    try { document.dispatchEvent(new CustomEvent('ramz:cart')); } catch (error) { /* بيئة قديمة */ }
    var lines = detailed();
    var total = sumLines(lines);
    // العداد يُحسب مرة واحدة هنا. لا تصريح باسم count داخل render: var يُرفع
    // إلى أعلى الدالة فيحجب الدالة count() الخارجية ويرمي الاستدعاء.
    var n = count();
    if (els.badge) {
      els.badge.textContent = n ? String(n) : '';
      els.badge.hidden = !n;
    }
    if (els.lines) {
      els.lines.textContent = '';
      lines.forEach(function (line) {
        var row = document.createElement('div');
        row.className = 'cart-line';
        row.innerHTML = '<span class="cl-name"></span>' +
          '<span class="cl-qty"><button type="button" data-cart-dec aria-label="-">−</button>' +
          '<span class="cl-n"></span>' +
          '<button type="button" data-cart-inc aria-label="+">+</button></span>' +
          '<span class="cl-sum"></span>' +
          '<button type="button" class="cl-del" data-cart-del aria-label="×">×</button>';
        row.querySelector('.cl-name').textContent = line.name;
        row.querySelector('.cl-n').textContent = String(line.qty);
        row.querySelector('.cl-sum').textContent = money(round2(line.price * line.qty), model.locale, model.currency);
        row.dataset.id = line.id;
        els.lines.appendChild(row);
      });
    }
    if (els.total) els.total.textContent = lines.length ? money(total, model.locale, model.currency) : '';
    if (els.empty) els.empty.hidden = lines.length > 0;
    var has = lines.length > 0;
    root.classList.toggle('is-empty', !has);
    // زر الطلب الوحيد: يظهر حين يوجد طلب، ويحمل عدده، ويختفي حين لا طلب.
    // السطر الإرشادي يختفي بعد أول إضافة ويُحفظ الاختفاء
    var hint = document.querySelector('[data-first-hint]');
    if (hint) {
      var seen = false;
      try { seen = localStorage.getItem('ramz:ordered:' + (model.slug || '')) === '1'; } catch (error) { seen = false; }
      if (has && !seen) { try { localStorage.setItem('ramz:ordered:' + (model.slug || ''), '1'); } catch (error) { /* التخزين ممنوع */ } }
      hint.hidden = has || seen;
    }
    if (els.button) els.button.hidden = !has;
    [els.send, els.share, els.image, els.pdf, els.print, els.clear].forEach(function (el) {
      if (el) el.disabled = !has;
    });
    save(state);
  }

  function openPanel(open) {
    if (!els.panel) return;
    var wasOpen = !els.panel.hidden;
    els.panel.hidden = !open;
    if (els.scrim) els.scrim.hidden = !open;
    root.classList.toggle('cart-open', open);
    document.body.classList.toggle('cart-locked', open);
    if (open) {
      if (els.name) els.name.value = state.name;
      if (els.phone) els.phone.value = state.phone;
      render();
      if (els.close) els.close.focus();
    } else if (wasOpen && els.button) {
      els.button.focus();
    }
  }

  function focusables() {
    if (!els.panel) return [];
    return Array.prototype.slice.call(els.panel.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]')).filter(function (el) {
      return el.offsetParent !== null;
    });
  }

  function add(id, delta) {
    var key = String(id);
    if (!byId[key]) return;
    var found = null;
    for (var i = 0; i < state.lines.length; i += 1) if (state.lines[i].id === key) found = state.lines[i];
    if (!found) {
      if (delta <= 0) return;
      state.lines.push({ id: key, qty: 1 });
    } else {
      found.qty = Math.max(0, Math.min(99, found.qty + delta));
      if (found.qty === 0) state.lines = state.lines.filter(function (line) { return line.qty > 0; });
    }
    render();
  }

  // إضافة من بطاقة الصنف: زر واحد على كل بطاقة.
  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var addBtn = target.closest('[data-cart-add]');
    if (addBtn) {
      event.preventDefault();
      add(addBtn.getAttribute('data-cart-add'), 1);
      return;
    }
    if (els.panel && els.panel.contains(target)) {
      var row = target.closest('[data-id]');
      if (row) {
        if (target.closest('[data-cart-inc]')) add(row.dataset.id, 1);
        else if (target.closest('[data-cart-dec]')) add(row.dataset.id, -1);
        else if (target.closest('[data-cart-del]')) {
          state.lines = state.lines.filter(function (line) { return line.id !== row.dataset.id; });
          render();
        }
      }
    }
    if (els.button && els.button.contains(target)) { event.preventDefault(); openPanel(true); }
    if (els.close && els.close.contains(target)) { event.preventDefault(); openPanel(false); }
    if (els.clear && els.clear.contains(target)) {
      event.preventDefault();
      state = { lines: [], name: '', phone: '' };
      clear();
      render();
    }
  });

  if (els.scrim) els.scrim.addEventListener('click', function () { openPanel(false); });
  if (els.browse) els.browse.addEventListener('click', function () { openPanel(false); });
  document.addEventListener('keydown', function (event) {
    if (!els.panel || els.panel.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); openPanel(false); return; }
    if (event.key === 'Tab') {
      var list = focusables();
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  if (els.name) els.name.addEventListener('input', function () { state.name = els.name.value.slice(0, 60); save(state); });
  if (els.phone) els.phone.addEventListener('input', function () { state.phone = els.phone.value.slice(0, 25); save(state); });

  // ---------------------------------------------------------------- المشاركة والملفات
  function blobOf(bytes, type) { return new Blob([bytes], { type: type }); }

  async function pngBytes() {
    var p = payload();
    if (!els.canvas) return null;
    drawInvoice(els.canvas, p);
    var blob = await new Promise(function (resolve) { els.canvas.toBlob(resolve, 'image/png'); });
    if (!blob) return null;
    return { blob: blob, width: els.canvas.width, height: els.canvas.height, payload: p };
  }

  async function jpegBytes() {
    var p = payload();
    if (!els.canvas) return null;
    drawInvoice(els.canvas, p);
    var blob = await new Promise(function (resolve) { els.canvas.toBlob(resolve, 'image/jpeg', 0.92); });
    if (!blob) return null;
    return { blob: blob, width: els.canvas.width, height: els.canvas.height, payload: p };
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }

  function textMessage() {
    var p = payload();
    p.contactPhone = model.whatsapp ? String(model.whatsapp) : '';
    p.contactLabel = model.labels && model.labels.contact ? model.labels.contact : '';
    return orderText(p);
  }

  // واتساب نص فقط: wa.me لا يحمل ملفات، فإرسال صورة عليه يوصلها بلا سياق.
  // الرقم يُطبَّع (أرقام فقط) فيُفتح واتساب على محادثة التاجر مباشرة؛ وإن تعذّر
  // التطبيع يُفتح بلا رقم بدل تعطيل المشاركة.
  function waLink(text) {
    var digits = waDigits(model.whatsapp);
    return (digits ? 'https://wa.me/' + digits : 'https://wa.me/') + '?text=' + encodeURIComponent(text);
  }

  // صفحة تجريبية: لا يُفتح واتساب على رقم حقيقي بطلب وهمي. يُقال للزائر بوضوح
  // أن الطلب لم يُرسل، وأن الصفحة للتجربة.
  var DEMO_NOTE = model.locale === 'en'
    ? 'Demo page — the order is not sent. Create your own page and try it fully.'
    : 'صفحة تجريبية — الطلب لا يُرسل. أنشئ صفحتك وجرّبها كاملة.';
  function demoBlocked() {
    if (!model.demo) return false;
    try { alert(DEMO_NOTE); } catch (error) { /* بيئة بلا alert */ }
    return true;
  }

  if (els.send) {
    els.send.addEventListener('click', function () {
      if (demoBlocked()) return;
      window.open(waLink(textMessage()), '_blank', 'noopener');
    });
  }


  if (els.share) {
    els.share.addEventListener('click', async function () {
      var text = textMessage();
      try {
        if (navigator.share) {
          var made = await jpegBytes();
          if (made && navigator.canShare && navigator.canShare({ files: [new File([made.blob], 'order.jpg', { type: 'image/jpeg' })] })) {
            await navigator.share({ text: text, files: [new File([made.blob], 'order.jpg', { type: 'image/jpeg' })] });
            return;
          }
          await navigator.share({ text: text });
          return;
        }
      } catch (error) { /* المستخدم أغلق المشاركة */ }
      if (demoBlocked()) return;
      window.open(waLink(text), '_blank', 'noopener');
    });
  }

  if (els.image) {
    els.image.addEventListener('click', async function () {
      var made = await pngBytes();
      if (!made) return;
      var file = new File([made.blob], 'ramz-order.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: textMessage() }); return; } catch (error) { /* تنزيل */ }
      }
      download(made.blob, 'ramz-order.png');
    });
  }

  if (els.pdf) {
    els.pdf.addEventListener('click', async function () {
      var made = await jpegBytes();
      if (!made) return;
      var bytes = await made.blob.arrayBuffer();
      var pdf = pdfFromJpeg(new Uint8Array(bytes), made.width, made.height);
      download(blobOf(pdf, 'application/pdf'), 'ramz-order.pdf');
    });
  }

  if (els.print) {
    els.print.addEventListener('click', function () {
      var p = payload();
      var host = root.querySelector('[data-cart-printable]');
      if (!host) return;
      host.textContent = '';
      var h = document.createElement('h1'); h.textContent = p.merchant; host.appendChild(h);
      var sub = document.createElement('p'); sub.textContent = [p.title, p.date].filter(Boolean).join(' · '); host.appendChild(sub);
      var table = document.createElement('table');
      p.lines.forEach(function (line) {
        var tr = document.createElement('tr');
        var a = document.createElement('td'); a.textContent = line.name + ' ×' + line.qty;
        var b = document.createElement('td'); b.textContent = money(round2(line.price * line.qty), p.locale, p.currency);
        tr.appendChild(a); tr.appendChild(b); table.appendChild(tr);
      });
      host.appendChild(table);
      var total = document.createElement('p'); total.className = 'ptotal';
      total.textContent = p.totalLabel + ': ' + money(sumLines(p.lines), p.locale, p.currency);
      host.appendChild(total);
      window.print();
    });
  }

  window.RamzCart = {
    parsePrice: parsePrice,
    round2: round2,
    sumLines: sumLines,
    invoiceText: invoiceText,
    pdfFromJpeg: pdfFromJpeg,
    draw: drawInvoice,
    state: function () { return { lines: state.lines.slice(), name: state.name, phone: state.phone }; },
    add: add,
    clear: function () { state = { lines: [], name: '', phone: '' }; clear(); render(); },
    key: KEY,
  };

  render();
})();
