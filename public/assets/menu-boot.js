/* التمهيد: سياسة CSP في المنصة تمنع السكربت المضمّن، فنقرأ بيانات الصفحة من
   كتلة JSON ونضعها في window.DATA قبل تحميل app.js (النموذج كما هو). */
(function () {
  'use strict';
  var el = document.getElementById('menu-data');
  if (!el) return;
  var data;
  try { data = JSON.parse(el.textContent || '{}'); } catch (error) { return; }
  window.DATA = { catalog: data, menu: data };
})();
