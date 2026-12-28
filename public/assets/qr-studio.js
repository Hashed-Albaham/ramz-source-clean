/* استوديو التصميم: يعيد حساب التباين ومقاس الطباعة ومسافة القراءة مع كل تغيير
   في المقابض، ويمنع الحفظ حين يكسر التصميم قاعدة قراءة. الحساب هنا هو نفسه في
   src/lib/design.js، فما يرفضه الخادم يرفضه المتصفح أولاً برسالة مفهومة. */
(function () {
  var panel = document.getElementById('design');
  if (!panel || panel.getAttribute('data-design-live') !== '1') return;
  var form = document.getElementById('designForm');
  if (!form) return;

  var fg = form.querySelector('[name="fg"]');
  var bg = form.querySelector('[name="bg"]');
  var quiet = form.querySelector('[name="quiet"]');
  var size_ = form.querySelector('[name="size"]');
  var size = size_;
  var frameAr = form.querySelector('[name="frame_ar"]');
  var frameEn = form.querySelector('[name="frame_en"]');
  var contrastEl = panel.querySelector('[data-design-contrast]');
  var distanceEl = panel.querySelector('[data-design-distance]');
  var cmEl = panel.querySelector('[data-design-cm]');
  var swatch = panel.querySelector('[data-design-swatch]');
  var frameEl = panel.querySelector('[data-design-frame]');
  var submit = form.querySelector('button[type="submit"]');

  function luminance(hex) {
    var clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return null;
    var parts = [0, 2, 4].map(function (i) { return parseInt(clean.slice(i, i + 2), 16) / 255; });
    var lin = parts.map(function (c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function ratio(a, b) {
    var la = luminance(a), lb = luminance(b);
    if (la === null || lb === null) return null;
    var light = Math.max(la, lb), dark = Math.min(la, lb);
    return (light + 0.05) / (dark + 0.05);
  }

  function fill(template, values) {
    return Object.keys(values).reduce(function (out, key) {
      return out.replace(new RegExp('\\{' + key + '\\}', 'g'), values[key]);
    }, template);
  }

  function update() {
    var r = ratio(fg && fg.value, bg && bg.value);
    var min = Number((contrastEl && contrastEl.getAttribute('data-ratio-min')) || 4.5);
    var quietValue = Number((quiet && quiet.value) || 0);
    var sizeValue = Number((size && size.value) || 2048);
    var cm = Math.round((sizeValue / 300) * 2.54 * 100) / 100;

    if (contrastEl && r !== null) {
      var ok = r >= min;
      contrastEl.textContent = fill(
        contrastEl.getAttribute(ok ? 'data-ratio-ok' : 'data-ratio-low'),
        { ratio: String(Math.round(r * 10) / 10) }
      );
      contrastEl.classList.toggle('is-bad', !ok);
    }
    if (distanceEl) distanceEl.textContent = fill(distanceEl.getAttribute('data-template'), { m: (cm / 10).toFixed(1) });
    if (cmEl) cmEl.textContent = fill(cmEl.getAttribute('data-template'), { px: String(sizeValue), cm: String(cm) });
    if (swatch) {
      swatch.style.background = bg ? bg.value : '';
      swatch.style.color = fg ? fg.value : '';
    }
    if (frameEl) {
      var text = (document.documentElement.lang === 'en' ? (frameEn && frameEn.value) : (frameAr && frameAr.value)) || '';
      frameEl.textContent = text;
    }
    var blocked = (r !== null && r < min) || quietValue < 4;
    if (submit) {
      submit.disabled = blocked;
      submit.setAttribute('aria-disabled', blocked ? 'true' : 'false');
    }
  }

  // ---- المعاينة الحيّة داخل المتصفح: بلا طلب شبكة وبلا كتابة ----
  var live = document.querySelector('[data-qr-live]');
  var payload = live && live.getAttribute('data-qr-value');
  var canvas = null;

  function drawLocal() {
    if (!live || !payload || !window.qrcode) return;
    var dot = form.querySelector('[name="dot"]');
    var quiet = Math.max(4, Math.min(16, Number((quietEl() || {}).value) || 4));
    var fgColor = (fg && fg.value) || '#111827';
    var bgColor = (bg && bg.value) || '#ffffff';
    var qr = window.qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    var count = qr.getModuleCount();
    var box = live.clientWidth || 260;
    var side = Math.max(120, Math.min(320, box));
    var cell = side / (count + quiet * 2);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'qr-svg';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', (live.querySelector('svg') || {}).getAttribute
        ? live.querySelector('svg').getAttribute('aria-label') || '' : '');
      var old = live.querySelector('svg');
      if (old && old.parentNode) old.parentNode.replaceChild(canvas, old);
    }
    var ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(side * ratio);
    canvas.height = Math.round(side * ratio);
    canvas.style.width = side + 'px';
    canvas.style.height = side + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, side, side);
    ctx.fillStyle = fgColor;
    var shape = dot ? dot.value : 'square';
    for (var row = 0; row < count; row += 1) {
      for (var col = 0; col < count; col += 1) {
        if (!qr.isDark(row, col)) continue;
        var x = (col + quiet) * cell;
        var y = (row + quiet) * cell;
        if (shape === 'dots') {
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, cell / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (shape === 'rounded') {
          var r = Math.min(cell / 2, cell * 0.3);
          ctx.beginPath();
          ctx.moveTo(x + r, y);
          ctx.arcTo(x + cell, y, x + cell, y + cell, r);
          ctx.arcTo(x + cell, y + cell, x, y + cell, r);
          ctx.arcTo(x, y + cell, x, y, r);
          ctx.arcTo(x, y, x + cell, y, r);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, cell + 0.4, cell + 0.4);
        }
      }
    }
  }

  function quietEl() { return form.querySelector('[name="quiet"]'); }

  // ---- المعاينة الحيّة من الخادم (احتياط حين لا يعمل المرسام المحلي) ----
  var live = document.querySelector('[data-qr-live]');
  var previewUrl = live && live.getAttribute('data-preview-url');
  var timer = null;
  var last = '';

  function refreshPreview() {
    if (!live || !previewUrl) return;
    var dot = form.querySelector('[name="dot"]');
    var params = [
      'fg=' + encodeURIComponent(fg ? fg.value : ''),
      'bg=' + encodeURIComponent(bg ? bg.value : ''),
      'quiet=' + encodeURIComponent(quiet ? quiet.value : '4'),
      'dot=' + encodeURIComponent(dot ? dot.value : 'square'),
    ].join('&');
    var url = previewUrl + '?' + params;
    if (url === last) return;
    last = url;
    fetch(url, { credentials: 'same-origin', cache: 'no-store' })
      .then(function (response) { return response.ok ? response.text() : null; })
      .then(function (svg) {
        if (!svg) return;
        var doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        var fresh = doc.querySelector('svg');
        var current = live.querySelector('svg');
        if (!fresh || !current) return;
        fresh.setAttribute('class', 'qr-svg');
        fresh.setAttribute('role', 'img');
        fresh.setAttribute('aria-label', current.getAttribute('aria-label') || '');
        current.replaceWith(fresh);
      })
      .catch(function () { /* شبكة بطيئة: تبقى المعاينة السابقة */ });
  }

  function schedulePreview() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(refreshPreview, 120);
  }

  // ---- الحفظ المؤجَّل: دفعة واحدة بعد ثانية من آخر تغيير، بطابور بلا إسقاط ----
  var status = document.createElement('p');
  status.className = 'hint design-save-state';
  status.setAttribute('role', 'status');
  status.textContent = '';
  form.appendChild(status);
  var saveTimer = null;
  var saving = false;
  var queued = false;

  function setState(text, bad) {
    status.textContent = text;
    status.classList.toggle('is-bad', Boolean(bad));
  }

  function collect() {
    var data = new FormData();
    var csrf = form.querySelector('[name="csrf"]');
    if (csrf) data.append('csrf', csrf.value);
    ['fg', 'bg', 'dot', 'quiet', 'size', 'frame_ar', 'frame_en'].forEach(function (name) {
      var field = form.querySelector('[name="' + name + '"]');
      if (field) data.append(name, field.value);
    });
    return data;
  }

  function save() {
    if (saving) { queued = true; return; }
    saving = true;
    setState('جارٍ الحفظ…');
    fetch(form.getAttribute('action'), {
      method: 'POST',
      body: collect(),
      credentials: 'same-origin',
      headers: { 'x-requested-with': 'fetch' },
      redirect: 'manual',
    }).then(function (response) {
      if (response.status >= 200 && response.status < 400) {
        setState('محفوظ');
      } else {
        setState('لم يُحفظ — أعد المحاولة', true);
      }
    }).catch(function () {
      setState('لم يُحفظ — أعد المحاولة', true);
    }).then(function () {
      saving = false;
      if (queued) { queued = false; save(); }
    });
  }

  function scheduleSave() {
    setState('غير محفوظ');
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 1000);
  }

  ['input', 'change'].forEach(function (event) {
    form.addEventListener(event, function () {
      update();
      drawLocal();
      schedulePreview();
      scheduleSave();
    });
  });
  update();

  // ---- تنزيل PNG بنص الإطار ----
  // العامل لا يملك مُحرّك خطوط، والمتصفح يملكه والخط محمّل عنده أصلاً. فالتركيب
  // يحدث هنا: نفس عرض ملف الخادم بالبكسل، والشريط داخل الارتفاع لا فوقه.
  var note = document.createElement('p');
  note.className = 'hint';
  note.hidden = true;
  form.appendChild(note);

  function lines() {
    var out = [];
    [frameAr, frameEn].forEach(function (input) {
      var value = input && input.value ? input.value.trim().slice(0, 40) : '';
      if (value && out.indexOf(value) === -1) out.push(value);
    });
    return out;
  }

  function compose(blob) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(blob);
      img.onload = function () {
        URL.revokeObjectURL(url);
        try {
          var textLines = lines();
          var size = Number((size_ && size_.value) || img.naturalWidth);
          var band = textLines.length ? Math.round(size * 0.11) * textLines.length + Math.round(size * 0.03) : 0;
          var canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight + Math.round(band * (img.naturalWidth / size));
          var context = canvas.getContext('2d');
          context.fillStyle = (bg && bg.value) || '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(img, 0, 0);
          if (textLines.length) {
            var fontSize = Math.round(canvas.width * 0.085);
            context.fillStyle = (fg && fg.value) || '#111827';
            context.font = fontSize + 'px "IBM Plex Sans Arabic", sans-serif';
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            var lineHeight = Math.round(canvas.width * 0.11);
            textLines.forEach(function (line, index) {
              context.fillText(line, canvas.width / 2, img.naturalHeight + lineHeight * (index + 0.8));
            });
          }
          canvas.toBlob(function (out) { out ? resolve(out) : reject(new Error('toBlob')); }, 'image/png');
        } catch (error) { reject(error); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }

  document.querySelectorAll('a[href*="/qr.png?download=1"]:not([data-qr-png])').forEach(function (link) {
    link.addEventListener('click', function (event) {
      if (!lines().length) return; // بلا نص إطار يبقى ملف الخادم كما هو
      event.preventDefault();
      var href = link.getAttribute('href');
      fetch(href, { credentials: 'same-origin' })
        .then(function (response) { if (!response.ok) throw new Error('fetch'); return response.blob(); })
        .then(compose)
        .then(function (blob) {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = (link.getAttribute('download') || 'qr.png');
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        })
        .catch(function () {
          note.hidden = false;
          note.textContent = panel.getAttribute('data-fallback-note') || '';
          window.location.href = href;
        });
    });
  });
})();
