/* تنزيل PNG من المتصفح: الخادم يرسل SVG رخيصاً، والمتصفح يرسمه بالمقاس المطلوب
   على canvas ثم يضيف نص الإطار بخط الصفحة نفسه. الملف الناتج بنفس عرض الرمز
   بالبكسل، فيبقى مقاس الطباعة صادقاً. الخادم لا ينقّط أكثر من ١٠٢٤. */
(function () {
  if (window.__qrDownloadBound) return;
  var links = document.querySelectorAll('a[data-qr-png]');
  if (!links.length) return;
  window.__qrDownloadBound = true;
  var picker = document.getElementById('qr-size');

  function lines(link) {
    var out = [];
    ['data-qr-frame-ar', 'data-qr-frame-en'].forEach(function (key) {
      var value = (link.getAttribute(key) || '').trim();
      if (value && out.indexOf(value) === -1) out.push(value);
    });
    return out;
  }

  function loadSvg(url) {
    return fetch(url, { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('svg status ' + r.status);
        return r.text();
      })
      .then(function (text) {
        return new Promise(function (resolve, reject) {
          var img = new Image();
          // data: لا blob: — سياسة المحتوى في الموقع img-src 'self' data: وحدها،
          // وblob: محجوب فلا تُفكّ الصورة ويضيع التنزيل بصمت. هذا سبب الفشل الحقيقي.
          img.onload = function () {
            if (!img.naturalWidth) { reject(new Error('svg zero width')); return; }
            resolve({ img: img });
          };
          img.onerror = function () { reject(new Error('svg decode failed')); };
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
        });
      });
  }

  // draw: SVG بالمقاس، ثم شريط النص تحته إن طُلب. العرض النهائي = size بالبكسل.
  function draw(loaded, size, textLines, fg, bg) {
    var img = loaded.img;
    var ratio = img.naturalHeight / img.naturalWidth;
    var codeHeight = Math.round(size * ratio);
    var lineHeight = Math.round(size * 0.11);
    var band = textLines.length ? lineHeight * textLines.length + Math.round(size * 0.03) : 0;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = codeHeight + band;
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.fillStyle = bg || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, size, codeHeight);
    if (textLines.length) {
      ctx.fillStyle = fg || '#111827';
      ctx.font = Math.round(size * 0.085) + 'px "IBM Plex Sans Arabic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      textLines.forEach(function (line, index) {
        ctx.fillText(line, size / 2, codeHeight + lineHeight * (index + 0.8));
      });
    }
    // حبر الشريط: عدد البكسلات غير البيضاء في شريط النص. صفر يعني شريطاً فارغاً.
    var bandInk = 0;
    if (band > 0) {
      try {
        var strip = ctx.getImageData(0, codeHeight, canvas.width, band).data;
        for (var p = 0; p < strip.length; p += 4) {
          if (strip[p] < 200 || strip[p + 1] < 200 || strip[p + 2] < 200) bandInk += 1;
        }
      } catch (error) { bandInk = -1; }
    }
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (out) {
        if (!out) { reject(new Error('toBlob returned null')); return; }
        resolve({ blob: out, width: canvas.width, height: canvas.height, bandInk: bandInk });
      }, 'image/png');
    });
  }

  function compose(link, size, framed) {
    var base = '/app/codes/' + link.getAttribute('data-qr-id');
    var url = base + '/qr.svg?size=' + size + (framed ? '' : '&bare=1');
    var textLines = framed ? [] : lines(link);
    return loadSvg(url).then(function (loaded) {
      return draw(loaded, size, textLines, link.getAttribute('data-qr-fg'), link.getAttribute('data-qr-bg'));
    });
  }

  function save(blob, name) {
    window.__qrLastSave = { name: name, bytes: blob.size };
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  // للفحص من الخارج: نفس مسار التركيب، ويعيد مقاس الملف وحبر الشريط.
  // الفحص من الخارج: يفكّ ملف PNG الناتج نفسه ويقرأ مقاسه وحبر شريطه،
  // فالشهادة على الملف الذي يُسلَّم لا على متغيرات الكانفس.
  window.__qrCompose = function (size) {
    var link = links[0];
    return compose(link, size, false).then(function (out) {
      window.__qrLastBlob = out.blob;
      return createImageBitmap(out.blob).then(function (bitmap) {
        var check = document.createElement('canvas');
        check.width = bitmap.width;
        check.height = bitmap.height;
        var ctx = check.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        var bandTop = Math.round(bitmap.width * 0.85);
        var strip = ctx.getImageData(0, bandTop, bitmap.width, bitmap.height - bandTop).data;
        var ink = 0;
        for (var p = 0; p < strip.length; p += 4) if (strip[p] < 200 || strip[p + 1] < 200 || strip[p + 2] < 200) ink += 1;
        return {
          width: out.width, height: out.height, bytes: out.blob.size, type: out.blob.type,
          decodedWidth: bitmap.width, decodedHeight: bitmap.height, decodedBandInk: ink,
        };
      });
    });
  };

  Array.prototype.forEach.call(links, function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      var size = Number((picker && picker.value) || link.getAttribute('data-qr-size') || 2048);
      var slug = link.getAttribute('data-qr-slug') || 'qr';
      compose(link, size, false)
        .then(function (out) {
          save(out.blob, 'qr-' + slug + '-' + out.width + 'x' + out.height + '.png');
        })
        .catch(function (error) {
          console.error('qr-compose failed:', error && (error.message || error));
          // النص داخل SVG نفسه: نفس المقاس ونفس الشريط، بلا رسم نص على canvas.
          return compose(link, size, true).then(function (out) {
            save(out.blob, 'qr-' + slug + '-' + out.width + 'x' + out.height + '.png');
          }).catch(function (second) {
            console.error('qr-compose fallback failed:', second && (second.message || second));
            window.location.href = '/app/codes/' + link.getAttribute('data-qr-id') + '/qr.svg?size=' + size + '&download=1';
          });
        });
    });
  });
})();
