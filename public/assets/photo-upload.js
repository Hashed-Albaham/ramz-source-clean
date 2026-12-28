// ضغط صورة الصنف في المتصفح قبل الرفع، ثم رفعها بطلب fetch بلا تنقّل.
//
// ثلاثة أعطال حقيقية على جوالات Android هي سبب شكل هذا الملف:
// ١) الملف الذي يختاره المستخدم من المعرض قد يكون مرجعاً إلى content:// لا
//    يقرأه المتصفح إلا عند الإرسال؛ فإن تغيّر تحت اليد فشل الإرسال بـ
//    ERR_UPLOAD_FILE_CHANGED وصار الخطأ صفحة متصفح سوداء تُفقد النموذج كله.
//    الحل: تُقرأ البايتات مرة واحدة عند الاختيار، وكل شيء بعدها (الضغط
//    والمعاينة والرفع) يعمل على النسخة التي في الذاكرة.
// ٢) المعاينة كانت تُبنى من مرجع الملف نفسه، فإن تعذّر قراءته ظهرت صورة مكسورة.
//    الحل: المعاينة من blob في الذاكرة، ولا تُلغى إلا بالإلغاء أو بعد الحفظ.
// ٣) الإرسال كان تنقّلاً، فأي فشل يخرج من الصفحة. الحل: fetch مع FormData،
//    والفشل يبقى داخل الصفحة برسالة عربية وزر إعادة محاولة.
(function () {
  'use strict';

  var TARGET = 250 * 1024;
  // سقف يُفحص قبل أي تحويل: ملف ٤٠ ميجابايت لا يُقرأ في الذاكرة أصلاً.
  // رقم واحد مع الخادم: ٢ ميجابايت. كان ١٥ هنا و٢ في الخادم و٢ في نص المساعدة،
  // فيقرأ المستخدم ١٥ ثم يُرفض عند ٢. التصغير هنا تجربة لا حماية؛ الحماية فحص الخادم.
  var MAX_BYTES = 2 * 1024 * 1024;
  var EN = (document.documentElement.lang || 'ar').indexOf('en') === 0;
  var L = EN
    ? {
      done: 'Compressed before upload', before: 'before', after: 'after',
      failed: 'This image could not be compressed under 250 KB. Try a smaller one.',
      unreadable: 'This photo could not be read from the device. Pick it again, or choose another one.',
      heic: 'This photo is HEIC and this browser cannot open it. Convert it to JPG, or set the camera to take JPG photos (iPhone: Settings - Camera - Formats - Most Compatible).',
      converted: 'Converted to JPG before upload',
      noPreview: 'The preview could not be shown in this browser. The image itself is ready to upload and will appear in the catalogue after saving.',
      tooBig: 'This image is {size} MB and the limit is 2 MB. Resize it and try again.',
      svg: 'SVG files are refused for security: they can carry a script inside. Export the image as JPG or PNG and upload that.',
      notImage: 'The file "{name}" ({kind}) is not an image the browser can show, so nothing was sent. Choose a JPG, PNG, GIF or WebP image.',
      unknown: 'This file is not a JPG, PNG or WebP image. Choose an image in one of these formats.',
      preview: 'This is exactly what the catalogue will show',
      processing: 'Preparing the image…',
      remove: 'Remove',
      use: 'Use this photo', cancel: 'Cancel', same: 'No compression needed',
      retry: 'Try again', saving: 'Saving…', saveFailed: 'Saving failed',
      network: 'The connection dropped before the photo reached the server. Your edits are still here; try again.',
      denied: 'The photo was not accepted. Your edits are still here.',
    }
    : {
      done: 'ضُغطت الصورة قبل الرفع', before: 'قبل', after: 'بعد',
      failed: 'لم نتمكن من ضغط هذه الصورة تحت ٢٥٠ كيلوبايت. جرّب صورة أصغر.',
      unreadable: 'تعذّرت قراءة الصورة من الجهاز. اخترها مرة أخرى أو اختر صورة غيرها.',
      heic: 'صيغة الصورة HEIC غير مدعومة على هذا المتصفح. حوّلها إلى JPG، أو اضبط الكاميرا على JPG (آيفون: الإعدادات ← الكاميرا ← التنسيقات ← الأكثر توافقاً).',
      converted: 'حُوّلت إلى JPG قبل الرفع',
      noPreview: 'تعذّر عرض المعاينة على هذا المتصفح. الصورة نفسها جاهزة للرفع، وستظهر في الكتالوج بعد الحفظ.',
      tooBig: 'حجم الصورة {size} ميجابايت، والحد 2 ميجابايت. صغّرها ثم أعد المحاولة.',
      svg: 'ملف SVG مرفوض لأسباب أمان: قد يحمل سكربتاً داخله. صدّر الصورة JPG أو PNG ثم ارفعها.',
      notImage: 'الملف «{name}» ({kind}) ليس صورة يمكن عرضها، فلم يُرسل إلى الخادم. اختر صورة JPG أو PNG أو GIF أو WebP.',
      unknown: 'هذا الملف ليس صورة JPG أو PNG أو WebP. اختر صورة بإحدى هذه الصيغ.',
      preview: 'هذه هي الصورة كما ستظهر في القائمة تماماً',
      processing: 'تُجهَّز الصورة…',
      remove: 'إزالة',
      use: 'استخدم هذه الصورة', cancel: 'إلغاء', same: 'لا حاجة للضغط',
      retry: 'أعد المحاولة', saving: 'جارٍ الحفظ…', saveFailed: 'تعذّر الحفظ',
      network: 'انقطع الاتصال قبل وصول الصورة إلى الخادم. تعديلاتك باقية في الصفحة، أعد المحاولة.',
      denied: 'لم تُقبل الصورة. تعديلاتك باقية في الصفحة.',
    };

  function kb(n) { return Math.round(n / 1024); }

  // نوع الصورة من بايتاتها، كما يفعله الخادم. منتقي أندرويد يرسل أحياناً نوعاً
  // فارغاً أو يصف HEIC بأنه jpeg؛ البايتات هي الحقيقة، وبها يُبنى الملف.
  function sniff(bytes) {
    var b = new Uint8Array(bytes.slice(0, 16));
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
    if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
      var brand = String.fromCharCode(b[8], b[9], b[10], b[11]).toLowerCase();
      if (['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].indexOf(brand) !== -1) return 'image/heic';
      if (brand === 'avif' || brand === 'avis') return 'image/avif';
    }
    return '';
  }

  // SVG نصّ لا صورة نقطية، ويُرفض لسببه الأمني لا لأنه «غير مدعوم».
  function looksSvg(bytes) {
    var head = '';
    var view = new Uint8Array(bytes.slice(0, 512));
    for (var i = 0; i < view.length; i += 1) head += String.fromCharCode(view[i]);
    return /<svg[\s>]/i.test(head) || (/^\s*<\?xml/i.test(head) && /<svg/i.test(head));
  }

  // اسم نوع الملف كما يفهمه الناس، من بايتاته أو امتداده.
  function kindOf(bytes, fileName) {
    var b = new Uint8Array(bytes.slice(0, 12));
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'PDF';
    if (b[0] === 0x50 && b[1] === 0x4b) return 'ZIP';
    if (b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72) return 'RAR';
    if (b[0] === 0x1f && b[1] === 0x8b) return 'GZIP';
    if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
      var brand = String.fromCharCode(b[8] || 32, b[9] || 32, b[10] || 32, b[11] || 32).toLowerCase();
      if (brand.indexOf('mp4') === 0 || brand === 'isom' || brand === 'qt  ') return 'MP4';
    }
    var ext = String(fileName || '').split('.').pop().toLowerCase();
    if (['pdf', 'zip', 'rar', 'mp4', 'mov', 'txt', 'doc', 'docx', 'xls', 'xlsx', 'csv'].indexOf(ext) !== -1) return ext.toUpperCase();
    return 'ملف غير معروف';
  }

  function note(input, text, bad) {
    var box = input.closest('.repeat-row') || input.closest('.field') || input.parentNode;
    var el = box.querySelector('.photo-note');
    if (!el) {
      el = document.createElement('p');
      el.className = 'photo-note small';
      box.appendChild(el);
    }
    el.classList.toggle('photo-note-bad', Boolean(bad));
    el.textContent = text;
  }

  function encode(bitmap, maxSide, quality) {
    var scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    var w = Math.max(1, Math.round(bitmap.width * scale));
    var h = Math.max(1, Math.round(bitmap.height * scale));
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', quality); });
  }

  // يحاول رسم البايتات في canvas وتصديرها JPG. يعمل حيث يستطيع المتصفح فكّ
  // الصيغة عبر النظام (كثير من جوالات أندرويد تفكّ HEIC في createImageBitmap).
  async function drawToJpeg(bytes) {
    try {
      var bitmap = await createImageBitmap(new Blob([bytes]));
      var scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      var w = Math.max(1, Math.round(bitmap.width * scale));
      var h = Math.max(1, Math.round(bitmap.height * scale));
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, w, h);
      context.drawImage(bitmap, 0, 0, w, h);
      var out = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.9); });
      return out && out.size > 0 ? out : null;
    } catch (error) {
      return null;
    }
  }

  async function compress(blob) {
    var bitmap = await createImageBitmap(blob);
    var out = null;
    var sides = [1600, 1280, 1000, 800];
    for (var i = 0; i < sides.length; i += 1) {
      var q = 0.85;
      while (q >= 0.4) {
        out = await encode(bitmap, sides[i], q);
        if (out && out.size <= TARGET) return out;
        q -= 0.15;
      }
    }
    return out && out.size <= TARGET ? out : null;
  }

  // قصّ مربّع من المنتصف: صورة بطاقة التعريف تُعرض دائرية 1:1، فالقصّ عند
  // الرفع لا عند العرض حتى لا يُقتطع وجه في مكان ويظهر في آخر.
  function squareCrop(width, height) {
    var side = Math.min(width, height);
    return {
      sx: Math.round((width - side) / 2),
      sy: Math.round((height - side) / 2),
      side: side,
    };
  }
  try { window.__ramzSquareCrop = squareCrop; } catch (error) { /* بيئة بلا نافذة */ }

  async function squareJpeg(blob, maxSide) {
    var bitmap = await createImageBitmap(blob);
    var crop = squareCrop(bitmap.width, bitmap.height);
    var out = Math.max(1, Math.min(maxSide, crop.side));
    var canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    var context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, out, out);
    context.drawImage(bitmap, crop.sx, crop.sy, crop.side, crop.side, 0, 0, out, out);
    var jpeg = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.92); });
    return jpeg && jpeg.size > 0 ? jpeg : null;
  }

  // الملف المختار لكل حقل، في الذاكرة: هو ما يُرسل، لا مرجع الجهاز.
  var chosenFiles = new WeakMap();

  // وضع الملف في الحقل نفسه: ما يُرسل هو النسخة التي في الذاكرة، لا مرجع الجهاز.
  function putInInput(input, file) {
    try {
      var dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      return true;
    } catch (error) {
      return false;
    }
  }

  async function handle(input) {
    var picked = input.files && input.files[0];
    if (!picked) return;
    lockForm(input);
    var box = input.closest('.field') || input.parentNode;
    var old = box.querySelector('.chosen-photo');
    if (old) old.remove();
    if (input.dataset.previewUrl) {
      URL.revokeObjectURL(input.dataset.previewUrl);
      delete input.dataset.previewUrl;
    }

    // القراءة الوحيدة: كل ما بعدها من نسخة في الذاكرة.
    var bytes;
    try {
      bytes = await picked.arrayBuffer();
    } catch (error) {
      note(input, L.unreadable, true);
      input.value = '';
      return;
    }
    // الحد قبل أي تحويل: لا نقرأ ما فوقه في الذاكرة لنرفضه بعدها.
    if (bytes.byteLength > MAX_BYTES) {
      note(input, L.tooBig.replace('{size}', (bytes.byteLength / (1024 * 1024)).toFixed(1)), true);
      input.value = '';
      return;
    }
    if (looksSvg(bytes)) {
      note(input, L.svg, true);
      input.value = '';
      return;
    }
    var real = sniff(bytes);
    var name = (picked.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
    var copy;
    var converted = false;
    if (real === 'image/jpeg' || real === 'image/png' || real === 'image/webp') {
      var ext = real === 'image/png' ? '.png' : real === 'image/webp' ? '.webp' : '.jpg';
      // النوع من البايتات لا من تصريح الجهاز: نسخة بنوع خاطئ لا يرسمها المتصفح
      // ويرفضها الخادم، وهذا سبب الصورة المكسورة تماماً.
      copy = new File([bytes], name + ext, { type: real });
    } else {
      // القاعدة: القدرة على الرسم هي الحكم لا امتداد الملف. GIF وHEIC وBMP
      // تُرسم هنا وتُصدَّر JPG، وما لا يُرسم (PDF، نص، فيديو، أرشيف) يُرفض
      // قبل أي طلب شبكة برسالة تسمّي الملف وصيغته.
      var drawn = await drawToJpeg(bytes);
      if (!drawn) {
        var message = (real === 'image/heic' || real === 'image/avif')
          ? L.heic
          : L.notImage.replace('{name}', picked.name || '—').replace('{kind}', kindOf(bytes, picked.name));
        note(input, message, true);
        input.value = '';
        return;
      }
      copy = new File([drawn], name + '.jpg', { type: 'image/jpeg' });
      converted = true;
    }

    // صورة البطاقة تُقصّ مربّعة دائماً، حتى لو كانت صغيرة: العرض دائري 1:1.
    if (input.name === 'photo') {
      try {
        var squared = await squareJpeg(copy, 900);
        if (!squared) {
          note(input, L.failed, true);
          input.value = '';
          return;
        }
        copy = new File([squared], name + '.jpg', { type: 'image/jpeg' });
        converted = true;
      } catch (error) {
        note(input, L.failed, true);
        input.value = '';
        return;
      }
    }

    var chosen = copy;
    var text = (converted ? L.converted : L.same) + ': ' + kb(copy.size) + ' KB';
    try {
      if (copy.size > TARGET) {
        var blob = await compress(copy);
        if (!blob) {
          note(input, L.failed, true);
          input.value = '';
          return;
        }
        chosen = new File([blob], name + '.jpg', { type: 'image/jpeg' });
        text = L.done + ': ' + L.before + ' ' + kb(copy.size) + ' KB ← ' + L.after + ' ' + kb(chosen.size) + ' KB';
      }
    } catch (error) {
      note(input, L.failed, true);
      input.value = '';
      return;
    }
    // الاختيار يثبّت الصورة فوراً: لا خطوة «استخدم هذه الصورة». الملف يُحفظ
    // في الذاكرة ويُضاف إلى النموذج عند الإرسال، لأن كتابة input.files غير
    // مدعومة على سفاري الجوال، وهي السبب الذي جعل الحفظ يمرّ بلا صورة.
    chosenFiles.set(input, chosen);
    try { putInInput(input, chosen); } catch (error) { /* الذاكرة تكفي */ }
    delete input.dataset.pending;
    showThumb(input, chosen, text);
    unlockForm(input);
  }

  // مصغّرة الصورة المختارة مع زر إزالة صغير، في المكان نفسه الذي تُعرض فيه
  // الصورة المحفوظة، فلا يبقى مربّع فارغ ولا بطاقة تأكيد.
  function showThumb(input, file, text) {
    var box = input.closest('.field') || input.parentNode;
    var line = box.querySelector('.item-photo-line') || box;
    var old = line.querySelector('.chosen-photo');
    if (old) old.remove();
    var wrap = document.createElement('span');
    wrap.className = 'chosen-photo';
    var url = URL.createObjectURL(file);
    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'chosen-remove';
    remove.textContent = L.remove;
    wrap.appendChild(remove);
    line.insertBefore(wrap, line.firstChild);
    // الصورة تُضاف بعد فكّها فقط، فلا تظهر أيقونة مكسورة في أي متصفح.
    var img = document.createElement('img');
    img.className = 'item-thumb';
    img.alt = '';
    img.width = 56;
    img.height = 56;
    img.src = url;
    var settle = function (okDecode) {
      if (okDecode) {
        wrap.insertBefore(img, wrap.firstChild);
        return;
      }
      var icon = document.createElement('span');
      icon.className = 'chosen-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/></svg>';
      wrap.insertBefore(icon, wrap.firstChild);
      var hint = document.createElement('span');
      hint.className = 'chosen-note small muted';
      hint.textContent = L.noPreview;
      wrap.appendChild(hint);
    };
    if (typeof img.decode === 'function') {
      img.decode().then(function () { settle(img.naturalWidth > 0); }).catch(function () { settle(false); });
    } else {
      img.onload = function () { settle(true); };
      img.onerror = function () { settle(false); };
    }
    remove.addEventListener('click', function () {
      chosenFiles.delete(input);
      input.value = '';
      URL.revokeObjectURL(url);
      wrap.remove();
      var el = box.querySelector('.photo-note');
      if (el) el.textContent = '';
    });
    note(input, L.preview + ' — ' + text, false);
  }

  function formOf(input) {
    return input.form || (input.closest ? input.closest('form') : null);
  }

  // أثناء تجهيز الصورة يُعطَّل الحفظ بنص صريح، فلا يُحفظ النموذج قبل أن تصير
  // الصورة جاهزة في الذاكرة.
  function lockForm(input) {
    var form = formOf(input);
    if (!form) return;
    var submit = form.querySelector('[type=submit]');
    if (!submit) return;
    if (!submit.dataset.originalText) submit.dataset.originalText = submit.textContent;
    submit.disabled = true;
    submit.textContent = L.processing;
  }

  function unlockForm(input) {
    var form = formOf(input);
    if (!form) return;
    var submit = form.querySelector('[type=submit]');
    if (!submit || !submit.disabled) return;
    submit.disabled = false;
    submit.textContent = submit.dataset.originalText || submit.textContent;
  }

  document.addEventListener('change', function (event) {
    var input = event.target;
    if (!input || input.type !== 'file') return;
    // صور الأصناف باسم item[...][photo]، وصورة البطاقة باسم photo.
    if (!/\[photo\]$/.test(input.name || '') && input.name !== 'photo') return;
    handle(input);
  });

  // ---------------------------------------------------------------- الرفع بلا تنقّل

  function banner(form, text, withRetry) {
    var el = form.querySelector('.upload-banner');
    if (!el) {
      el = document.createElement('div');
      el.className = 'upload-banner alert alert-err';
      el.setAttribute('role', 'alert');
      form.insertBefore(el, form.firstChild);
    }
    el.textContent = '';
    var p = document.createElement('p');
    p.style.margin = '0';
    p.textContent = text;
    el.appendChild(p);
    if (withRetry) {
      var retry = document.createElement('button');
      retry.type = 'submit';
      retry.className = 'btn btn-outline btn-sm';
      retry.style.marginTop = '.5rem';
      retry.textContent = L.retry;
      el.appendChild(retry);
    }
  }

  async function send(form) {
    var submit = form.querySelector('[type=submit]');
    var original = submit ? submit.textContent : '';
    if (submit) { submit.disabled = true; submit.textContent = L.saving; }
    try {
      var data = new FormData(form);
      // الصورة المختارة تُضاف من الذاكرة بالاسم نفسه: ما يُرسل هو النسخة
      // التي عُولجت فعلاً، لا ملف الجهاز ولا حقلاً فارغاً.
      form.querySelectorAll('input[type=file]').forEach(function (input) {
        var file = chosenFiles.get(input);
        if (file) data.set(input.name, file, file.name);
      });
      var response = await fetch(form.action, {
        method: 'POST',
        body: data,
        credentials: 'same-origin',
        redirect: 'follow',
        headers: { 'x-requested-with': 'fetch' },
      });
      // redirect:'follow' يُكمل التحويل بنفسه، فالنجاح يعني أننا وصلنا إلى صفحة
      // الرمز، وresponse.url هو عنوانها النهائي.
      if (response.ok && response.url) { window.location.assign(response.url); return; }
      // رفض من الخادم: تُعرض صفحته (نموذجاً بقيمه ورسالته العربية) داخل الصفحة
      // نفسها، فلا يُفقد شيء ولا يخرج المستخدم من مكانه.
      var html = await response.text();
      if (html && html.indexOf('<form') !== -1) {
        document.open();
        document.write(html);
        document.close();
        return;
      }
      // لا نموذج في الرد: يُستخرج سبب الخادم من نصه ويُعرض كما هو.
      var reason = '';
      var m = html && html.match(/<li>([^<]{3,200})<\/li>/);
      if (m) reason = m[1];
      banner(form, reason || L.denied, true);
    } catch (error) {
      banner(form, L.network, true);
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = original; }
    }
  }

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || !form.querySelector) return;
    if (!form.querySelector('input[type=file]')) return;
    event.preventDefault();
    send(form);
  }, true);
})();
