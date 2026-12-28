// تكبير صورة الصنف على صفحة القائمة. الصورة المصغّرة نفسها (المضغوطة، ٢٥٠
// كيلوبايت أو أقل) هي التي تُكبَّر، فلا يُحمَّل أصل أكبر قبل اللمس. تُغلق
// بالنقرة نفسها وبـ Escape، ولا تحبس الصفحة خلفها. ملف خارجي لأن CSP يمنع
// السكربت المضمّن.
(function () {
  'use strict';

  var overlay = null;
  var lastFocus = null;

  function close() {
    if (!overlay) return;
    overlay.remove();
    overlay = null;
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function onKey(event) {
    if (event.key === 'Escape') close();
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest ? event.target.closest('.menu-thumb-btn') : null;
    if (!button) return;
    event.preventDefault();
    close();
    lastFocus = button;
    overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    var image = document.createElement('img');
    image.className = 'lightbox-img';
    image.alt = '';
    image.src = button.getAttribute('data-full');
    overlay.appendChild(image);
    overlay.addEventListener('click', close);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey);
  });
})();
