// معاينة حيّة داخل شاشة التحرير. كانت مضمّنة في الصفحة، وسياسة CSP
// (script-src 'self') تمنع المضمّن، فلم تعمل يوماً. النوع يُقرأ من
// data-kind على النموذج بدل حقنه وقت الرسم.

(function () {
  'use strict';
  var form = document.getElementById('codeForm');
  var list = document.querySelector('.preview-list');
  if (!form || !list) return;
  var KIND = (form.getAttribute('data-kind') || document.documentElement.getAttribute('data-kind') || 'menu');
  var MAX = 4;
  if (KIND === 'wifi') return;

  function price(value) {
    var raw = String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
    if (raw === '') return '';
    var n = Number(raw);
    return isFinite(n) ? n.toFixed(2) : String(value);
  }

  function row(title, value) {
    var div = document.createElement('div');
    div.className = 'preview-row';
    var span = document.createElement('span');
    span.textContent = title || '—';
    var b = document.createElement('b');
    if (value && value.dir === 'ltr') b.setAttribute('dir', 'ltr');
    b.textContent = value && value.text !== undefined ? value.text : (value || '');
    div.appendChild(span);
    div.appendChild(b);
    return div;
  }

  function empty(text) {
    var div = document.createElement('div');
    div.className = 'preview-empty';
    div.textContent = text;
    return div;
  }

  function collect() {
    var out = [];
    if (KIND === 'menu') {
      var names = form.querySelectorAll('input[name^="item["][name$="[name]"]');
      var byItem = [];
      Array.prototype.forEach.call(names, function (input) {
        var match = /^item\[([^\]]+)\]\[([^\]]+)\]\[name\]$/.exec(input.name);
        if (!match) return;
        var priceInput = form.querySelector('input[name="item[' + match[1] + '][' + match[2] + '][price]"]');
        byItem.push([input.value, priceInput ? priceInput.value : '']);
      });
      out = byItem;
    } else if (KIND === 'links') {
      var titles = form.querySelectorAll('input[name^="link["][name$="[title]"]');
      out = Array.prototype.map.call(titles, function (input) { return [input.value, { text: '↗' }]; });
    } else if (KIND === 'card' || KIND === 'vcard') {
      var phone = form.querySelector('input[name="phone"]');
      var email = form.querySelector('input[name="email"]');
      var labels = [t('ed.phone'), t('ed.emailShort')];
      var values = [phone ? phone.value : '', email ? email.value : ''];
      for (var i = 0; i < labels.length; i += 1) {
        if (values[i]) out.push([labels[i], { text: values[i], dir: 'ltr' }]);
      }
      return out;
    }
    return out.filter(function (pair) { return pair[0] || (pair[1] && pair[1].text !== ''); });
  }

  function render() {
    var items = collect().slice(0, MAX);
    list.textContent = '';
    if (!items.length) {
      list.appendChild(empty(KIND === 'menu' ? t('ed.emptyItems')
        : KIND === 'links' ? t('ed.emptyLinkRow')
        : t('ed.emptyContactRow')));
      return;
    }
    items.forEach(function (pair) {
      var value = pair[1];
      if (KIND === 'menu') list.appendChild(row(pair[0], price(value)));
      else list.appendChild(row(pair[0], value));
    });
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
}());

