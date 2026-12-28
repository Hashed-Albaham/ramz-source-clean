// تحسينات تدريجية صغيرة: نسخ، تأكيد الحذف، وإضافة صفوف في النماذج.
// كل شيء يعمل بدون هذا الملف، ما عدا إضافة صفوف جديدة.

(function () {
  'use strict';

  let counter = 0;
  function uid(prefix) {
    counter += 1;
    return prefix + Date.now().toString(36).slice(-4) + counter.toString(36);
  }

  // ---------------------------------------------------------------- النسخ

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(area);
      return ok;
    }
  }

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    event.preventDefault();
    const original = button.textContent;
    const ok = await copyText(button.getAttribute('data-copy'));
    button.textContent = ok ? 'تم النسخ' : 'تعذر النسخ';
    window.setTimeout(() => { button.textContent = original; }, 1600);
  });

  // ---------------------------------------------------------------- تأكيد الإجراءات

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    const message = form.getAttribute('data-confirm');
    if (message && !window.confirm(message)) event.preventDefault();
  });

  // ---------------------------------------------------------------- الصفوف المتكررة

  function sectionId(block) {
    const input = block.querySelector('input[name^="section["]');
    if (!input) return null;
    const match = /section\[([^\]]+)\]/.exec(input.name);
    return match ? match[1] : null;
  }

  function addItemRow(block) {
    const template = document.getElementById('tpl-item');
    if (!template || !block) return;
    const id = sectionId(block);
    const container = block.querySelector('[data-items]');
    if (!id || !container) return;
    const html = template.innerHTML
      .replace(/__SEC__/g, id)
      .replace(/__ID__/g, uid('i'));
    container.insertAdjacentHTML('beforeend', html);
    const row = container.lastElementChild;
    const first = row && row.querySelector('input');
    if (first) first.focus();
  }

  function addSection(repeat) {
    const template = document.getElementById('tpl-section');
    if (!template || !repeat) return;
    const id = uid('s');
    const html = template.innerHTML.replace(/__SEC__/g, id);
    const anchor = repeat.querySelector('[data-add-section]');
    if (anchor) anchor.insertAdjacentHTML('beforebegin', html);
    else repeat.insertAdjacentHTML('beforeend', html);
    const blocks = repeat.querySelectorAll('[data-section]');
    addItemRow(blocks[blocks.length - 1]);
  }

  function addSimpleRow(repeat, templateId, prefix) {
    const template = document.getElementById(templateId);
    if (!template || !repeat) return;
    const html = template.innerHTML.replace(/__ID__/g, uid(prefix));
    const anchor = repeat.querySelector('button[data-add-link], button[data-add-social]');
    if (anchor) anchor.insertAdjacentHTML('beforebegin', html);
    else repeat.insertAdjacentHTML('beforeend', html);
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;

    if (button.hasAttribute('data-add-section')) {
      event.preventDefault();
      addSection(button.closest('.repeat'));
      return;
    }

    if (button.hasAttribute('data-add-item')) {
      event.preventDefault();
      addItemRow(button.closest('[data-section]'));
      return;
    }

    if (button.hasAttribute('data-add-link')) {
      event.preventDefault();
      addSimpleRow(button.closest('.repeat'), 'tpl-link', 'l');
      return;
    }

    if (button.hasAttribute('data-add-social')) {
      event.preventDefault();
      addSimpleRow(button.closest('.repeat'), 'tpl-social', 'c');
      return;
    }

    if (button.hasAttribute('data-remove-row')) {
      event.preventDefault();
      const row = button.closest('.repeat-row');
      if (row) {
        row.remove();
        return;
      }
      const block = button.closest('[data-section]');
      if (block) block.remove();
    }
  });

  // ---------------------------------------------------- ورقة المعاينة (الجوال)

  // زر المعاينة على الجوال كان يعلن aria-controls="previewSheet" ولا يفعل شيئاً،
  // وورقة المعاينة كانت بلا قواعد CSS أصلاً. الآن الورقة موجودة بأنماطها، والزر
  // يفتحها ويغلقها ويحدّث aria-expanded، وEsc يغلقها.
  const sheet = document.getElementById('previewSheet');
  const sheetToggle = document.querySelector('[data-sheet-toggle]');
  if (sheet && sheetToggle) {
    const setOpen = (open) => {
      sheet.classList.toggle('is-open', open);
      sheetToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    sheetToggle.addEventListener('click', () => {
      setOpen(!sheet.classList.contains('is-open'));
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && sheet.classList.contains('is-open')) setOpen(false);
    });
  }

  // ---------------------------------------------------- قائمة التنقّل (الإدارة)

  // <select data-nav-select> في ترويسة الإدارة لم يكن له مستمع، فتغييره لا ينقل
  // إلى شيء. الآن التغيير ينقل إلى الصفحة المختارة.
  document.querySelectorAll('[data-nav-select]').forEach((select) => {
    select.addEventListener('change', () => {
      const target = select.value;
      if (target) window.location.href = target;
    });
  });

  // ---------------------------------------------------- معاينة حيّة أثناء الكتابة

  // عناصر data-sync-out تعرض قيمة الحقل نفسه داخل المعاينة، وكانت تُرسم مرة
  // واحدة عند التحميل فلا تتغيّر مع الكتابة. الآن كل حقل يحدّث ما يقابله، وإن
  // فُرّغ الحقل رجع النص الأصلي الذي وُلدت به الصفحة.
  document.querySelectorAll('[data-sync-out]').forEach((node) => {
    const name = node.getAttribute('data-sync-out');
    if (!name) return;
    const input = document.querySelector('#codeForm [name="' + name + '"]') || document.querySelector('[name="' + name + '"]');
    if (!input) return;
    const fallback = node.textContent;
    const render = () => {
      const value = String(input.value || '').trim();
      node.textContent = value || fallback;
    };
    input.addEventListener('input', render);
    input.addEventListener('change', render);
  });

  // ---------------------------------------------------- قائمة الجوال

  // الترويسة كانت بلا أي تنقّل على الهاتف: الروابط موجودة في الترميز لكن CSS
  // يخفيها تحت 820px، ولا زر يفتحها. الزر يفتح القائمة في سطرها داخل الترويسة
  // (لا تغطية للمحتوى)، ويغلقها بـ Escape وبعد اختيار رابط، ويحدّث aria-expanded.
  const navToggle = document.querySelector('[data-nav-toggle]');
  const siteNav = document.getElementById('siteNav');
  if (navToggle && siteNav) {
    const setNavOpen = (open) => {
      siteNav.classList.toggle('is-open', open);
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    navToggle.addEventListener('click', () => {
      const open = !siteNav.classList.contains('is-open');
      // القائمة تُفتح داخل الترويسة وتدفع المحتوى نزولاً. الترويسة لاصقة، فلو
      // كانت الصفحة مُنزلقة لقعدت القائمة فوق المحتوى؛ لذلك نرجع إلى أعلى الصفحة
      // قبل الفتح، فيبقى المحتوى ظاهراً تحتها ولا يُغطّى شيء.
      if (open) window.scrollTo(0, 0);
      setNavOpen(open);
    });
    siteNav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setNavOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && siteNav.classList.contains('is-open')) {
        setNavOpen(false);
        navToggle.focus();
      }
    });
  }
}());

/* تصغير الصور قبل الرفع: الشبكة في المطعم ضعيفة، وصورة جوال 4MB تُرفع ثم
   تُعرض 320px. المتصفح نفسه يعيد الترميز إلى WebP بمقاس أقصى 1600px، فيقلّ
   الحجم 70-90% بلا خدمة مدفوعة ولا معالجة على الخادم. أي فشل يترك الملف كما هو. */
(function () {
  var MAX_SIDE = 1600;
  var QUALITY = 0.82;
  var MIN_BYTES = 300 * 1024;

  function reencode(file) {
    return createImageBitmap(file).then(function (bitmap) {
      var scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      var w = Math.max(1, Math.round(bitmap.width * scale));
      var h = Math.max(1, Math.round(bitmap.height * scale));
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob) return resolve(null);
          var name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.webp';
          resolve(new File([blob], name, { type: 'image/webp' }));
        }, 'image/webp', QUALITY);
      });
    });
  }

  document.addEventListener('change', function (event) {
    var input = event.target;
    if (!input || input.type !== 'file' || !input.files || !input.files[0]) return;
    var file = input.files[0];
    if (!/^image\/(jpeg|png|webp)$/.test(file.type || '')) return;
    if (file.size < MIN_BYTES) return;
    reencode(file).then(function (small) {
      if (!small || small.size >= file.size) return;
      var transfer = new DataTransfer();
      transfer.items.add(small);
      input.files = transfer.files;
      var label = input.parentElement && input.parentElement.querySelector('.file-btn-text');
      if (label) label.textContent = label.textContent.replace(/\s*\(.*\)$/, '') + ' ✓';
    }).catch(function () { /* الصيغة غير مدعومة هنا: يُرفع الأصل */ });
  }, true);
})();
