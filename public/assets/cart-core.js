/* دوال السلة النقية: أرقام، مجموع، نص الفاتورة، وملف PDF من صورة JPEG.
   لا DOM ولا شبكة، فتُختبر وحدها. */
(function (global) {
  'use strict';

  // الأرقام الهندية والفارسية إلى غربية، وإلا صار «١٥» صفراً.
  var DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

  function normalizeDigits(value) {
    return String(value == null ? '' : value).replace(/[٠-٩۰-۹]/g, function (d) { return DIGITS[d] || d; });
  }

  // سعر مفهوم أو null. الفاصلة العشرية نقطة واحدة، وبلا فاصل آلاف ملتبس.
  function parsePrice(value) {
    var raw = normalizeDigits(value).replace(/[^\d.,\-+]/g, '').trim();
    if (!raw) return null;
    if ((raw.match(/\./g) || []).length > 1) return null;
    if (raw.indexOf(',') !== -1) {
      // 1,250 أو 1,250.50 مقبولة؛ 1.234,56 ملتبسة فتُرفض
      if (/,\d{1,2}$/.test(raw) && raw.indexOf('.') !== -1) return null;
      raw = raw.replace(/,/g, '');
    }
    var n = Number(raw);
    return isFinite(n) ? n : null;
  }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function grouped(value, minFrac) {
    var v = round2(Number(value) || 0);
    var parts = Math.abs(v).toFixed(Math.max(minFrac, 2)).split('.');
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var frac = parts[1] || '00';
    var body = minFrac === 2 || frac !== '00' ? whole + '.' + frac : whole;
    return (v < 0 ? '-' : '') + body;
  }

  // العملة تتبع لغة الصفحة: عربي «47 ر.س» بعد الرقم، إنجليزي «SAR 47.00» قبله.
  function money(n, locale, currency) {
    var en = locale === 'en';
    var amount = en ? grouped(n, 2) : grouped(n, 0);
    if (!currency) return amount;
    return en ? currency + ' ' + amount : amount + ' ' + currency;
  }

  // التاريخ بأرقام لاتينية: عربي 27-12-2026، إنجليزي 2026-12-27.
  function formatDate(date, locale) {
    var d = date instanceof Date ? date : new Date(date);
    var dd = String(d.getDate()).padStart(2, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var yyyy = String(d.getFullYear());
    return locale === 'en' ? yyyy + '-' + mm + '-' + dd : dd + '-' + mm + '-' + yyyy;
  }
  function sumLines(lines) {
    var total = 0;
    for (var i = 0; i < lines.length; i += 1) {
      var p = typeof lines[i].price === 'number' ? lines[i].price : parsePrice(lines[i].price);
      total = round2(total + round2((p || 0) * lines[i].qty));
    }
    return round2(total);
  }

  // عزل اتجاهي للأرقام: «+967…» لا تظهر معكوسة، والعمود لا يقلب ترتيبه.
  function ltr(value) { return '\u2066' + String(value == null ? '' : value) + '\u2069'; }

  // حقل نصي في فاتورة: بلا أسطر جديدة ولا فواصل اتجاه تُتيح تزوير سطر.
  function clean(value) {
    return normalizeDigits(value)
      .replace(/[\r\n\u2028\u2029]+/g, ' ')
      .replace(/[\u2066-\u2069\u202a-\u202e\u200e\u200f]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function invoiceText(payload) {
    var lines = payload.lines || [];
    var out = [];
    var merchant = clean(payload.merchant);
    var title = clean(payload.title);
    out.push(merchant);
    if (title && title !== merchant) out.push(title);
    out.push(clean(payload.date));
    out.push('');
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      var p = typeof line.price === 'number' ? line.price : (parsePrice(line.price) || 0);
      out.push('• ' + clean(line.name) + ' × ' + ltr(line.qty) + ' = ' + ltr(money(round2(p * line.qty), payload.locale, clean(payload.currency))));
    }
    out.push('');
    out.push((payload.totalLabel || '') + ': ' + ltr(money(sumLines(lines), payload.locale, clean(payload.currency))));
    if (payload.name) out.push((payload.nameLabel || 'الاسم') + ': ' + clean(payload.name));
    if (payload.phone) out.push((payload.phoneLabel || 'الرقم') + ': ' + ltr(clean(payload.phone)));
    if (payload.url) out.push(clean(payload.url));
    return out.join('\n');
  }

  // نص الطلب لواتساب: اسم المتجر، رقم التواصل، البنود، الإجمالي، الرابط.
  // واتساب لا يحمل ملفات عبر wa.me، فالنص وحده هو ما يصل.
  // رقم واتساب للتاجر: أرقام فقط، بلا + ولا مسافات ولا أقواس. "00" في البداية
  // تُحذف. الرقم المحلي بلا مفتاح دولة (يبدأ بـ0) لا يُخمَّن: يعود فارغاً
  // فيُبنى الرابط بلا رقم ويظهر للتاجر تنبيه في المحرر.
  function waDigits(raw) {
    var digits = String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
    if (digits.slice(0, 2) === '00') digits = digits.slice(2);
    if (!digits) return '';
    if (digits.charAt(0) === '0') return '';
    if (digits.length < 8 || digits.length > 15) return '';
    return digits;
  }

  function orderText(payload) {
    var lines = payload.lines || [];
    var out = [];
    out.push(clean(payload.merchant));
    // لا سطر لرقم التاجر: الرقم صار في مسار الرابط نفسه، فذكره تكرار.
    // اسم الزبون إن أدخله، ولا رقمه: واتساب يحمل رقم المرسل تلقائياً.
    if (clean(payload.name || '')) out.push((payload.nameLabel || '') + ': ' + clean(payload.name));
    out.push('');
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      var p = typeof line.price === 'number' ? line.price : (parsePrice(line.price) || 0);
      out.push(ltr(line.qty) + ' × ' + clean(line.name) + ' — ' + ltr(money(round2(p * line.qty), payload.locale, clean(payload.currency))));
    }
    out.push('');
    out.push((payload.totalLabel || '') + ': ' + ltr(money(sumLines(lines), payload.locale, clean(payload.currency))));
    if (payload.url) out.push(clean(payload.url));
    return out.join('\n');
  }

  // A4 طولي بالنقاط: 595×842. الصورة تُقاس لتدخل بعرض الصفحة مع هامش وتُوسَّط.
  var A4_W = 595;
  var A4_H = 842;
  var MARGIN = 24;

  function pdfFromJpeg(jpeg, width, height) {
    var enc = new TextEncoder();
    var chunks = [];
    var offset = 0;
    var offsets = [];
    function push(part) {
      var bytes = typeof part === 'string' ? enc.encode(part) : part;
      chunks.push(bytes);
      offset += bytes.length;
    }
    function startObj() { offsets.push(offset); }

    var maxW = A4_W - MARGIN * 2;
    var maxH = A4_H - MARGIN * 2;
    var scale = Math.min(maxW / width, maxH / height);
    var drawW = Math.round(width * scale);
    var drawH = Math.round(height * scale);
    var x = Math.round((A4_W - drawW) / 2);
    var y = Math.round((A4_H - drawH) / 2);

    push('%PDF-1.4\n');
    startObj(); push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    startObj(); push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    startObj(); push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + A4_W + ' ' + A4_H + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    startObj();
    push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + width + ' /Height ' + height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n');
    push(jpeg);
    push('\nendstream\nendobj\n');
    var content = 'q ' + drawW + ' 0 0 ' + drawH + ' ' + x + ' ' + y + ' cm /Im0 Do Q\n';
    startObj();
    push('5 0 obj\n<< /Length ' + enc.encode(content).length + ' >>\nstream\n' + content + 'endstream\nendobj\n');
    var xref = offset;
    var body = 'xref\n0 6\n0000000000 65535 f \n';
    for (var i = 0; i < offsets.length; i += 1) body += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    body += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    push(body);
    var total = 0;
    for (var c = 0; c < chunks.length; c += 1) total += chunks[c].length;
    var out = new Uint8Array(total);
    var at = 0;
    for (var k = 0; k < chunks.length; k += 1) { out.set(chunks[k], at); at += chunks[k].length; }
    return out;
  }

  var api = {
    parsePrice: parsePrice,
    formatDate: formatDate,
    normalizeDigits: normalizeDigits,
    round2: round2,
    money: money,
    sumLines: sumLines,
    invoiceText: invoiceText,
    orderText: orderText,
    waDigits: waDigits,
    pdfFromJpeg: pdfFromJpeg,
    clean: clean,
    ltr: ltr,
    A4: { width: A4_W, height: A4_H },
  };
  global.RamzCartCore = api;
}(typeof window !== 'undefined' ? window : globalThis));
