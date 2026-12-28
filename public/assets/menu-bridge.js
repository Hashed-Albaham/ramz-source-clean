/* جسر بين تصميم صفحة القائمة والسلة الحقيقية: النموذج يعرض العدّاد بنفسه،
   والإضافة تمرّ إلى cart.js بالزر المخفي الذي يستمع إليه، فيبقى الطلب
   والرقم والصورة وPDF كما هي. ولا نغيّر في app.js سطراً. */
(function () {
  'use strict';
  var dataEl = document.getElementById('menu-data');
  if (!dataEl) return;
  var payload;
  try { payload = JSON.parse(dataEl.textContent || '{}'); } catch (error) { return; }
  var D = (window.DATA && (window.DATA.catalog || window.DATA.menu)) || null;
  if (!D) return;

  function idAt(si, ii) {
    var sec = D.items && D.items[si];
    var item = sec && sec.items && sec.items[ii];
    return item && item.id ? String(item.id) : '';
  }
  function clickAdd(id, qty) {
    if (!id) return;
    var btn = document.querySelector('[data-cart-add="' + id + '"]');
    if (!btn) return;
    for (var i = 0; i < qty; i += 1) btn.click();
  }

  // النموذج يكتب مفتاحه بصيغة "si:ii"؛ نحوّله إلى معرّف الصنف الحقيقي.
  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('[data-add]') : null;
    if (!el) return;
    var key = el.getAttribute('data-add') || '';
    var parts = key.split(':');
    if (parts.length !== 2) return;
    clickAdd(idAt(Number(parts[0]), Number(parts[1])), 1);
  }, true);

  // «عرض الطلب» يفتح سلة المنصة نفسها، لا شاشة النموذج.
  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('#cgo') : null;
    if (!el) return;
    var open = document.querySelector('[data-cart-open]');
    if (open) { event.preventDefault(); event.stopPropagation(); open.click(); }
  }, true);

  // الإسناد: التصميم يرسم الصور بعد التحميل، فنضع data-credit بعد كل رسم.
  var credit = {};
  (D.items || []).forEach(function (sec) {
    (sec.items || []).forEach(function (item) { if (item.i) credit[item.i] = item.cr || ''; });
  });
  function applyCredits() {
    var imgs = document.querySelectorAll('img[src]');
    for (var i = 0; i < imgs.length; i += 1) {
      var img = imgs[i];
      if (img.hasAttribute('data-credit')) continue;
      var url = img.getAttribute('src') || '';
      var value = credit[url];
      if (value) img.setAttribute('data-credit', String(value));
    }
  }
  var root = document.querySelector('main') || document.body;
  if (window.MutationObserver) new MutationObserver(applyCredits).observe(root, { childList: true, subtree: true });
  applyCredits();
})();
