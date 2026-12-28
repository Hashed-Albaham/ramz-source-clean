/* حقل رقم التواصل: قائمة دولة كاملة (245 منطقة من libphonenumber)، بحث
   بأربعة مداخل، لصق ذكي، وعرض الناتج الدولي مع تحقّق حقيقي.
   المكتبة تُحمَّل هنا فقط وعند أول تفاعل مع الحقل: صفحة الزبون لا تحملها. */
(function () {
  'use strict';

  var search = document.querySelector('[data-phone-search]');
  var select = document.querySelector('[data-phone-country]');
  var national = document.querySelector('[data-phone-national]');
  var preview = document.querySelector('[data-phone-preview]');
  var note = document.querySelector('[data-phone-note]');
  if (!select || !national) return;

  var options = Array.prototype.slice.call(select.options);
  var lib = null;
  var loading = null;

  function loadLib() {
    if (lib || loading) return loading;
    loading = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = '/assets/phone-lib.js?v=1';
      s.onload = function () { lib = window.RamzPhone || null; resolve(lib); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function norm(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/[^0-9a-z\u0600-\u06FF]+/g, ' ')
      .trim();
  }

  function digitsOf(value) { return String(value || '').replace(/[^0-9]/g, ''); }
  function nationalDigits(value) { return digitsOf(value).replace(/^0+/, ''); }

  function dialOf(iso) {
    for (var i = 0; i < options.length; i += 1) if (options[i].value === iso) return options[i].getAttribute('data-dial') || '';
    return '';
  }

  function intlOf(iso, value) {
    var dial = dialOf(iso);
    var nat = nationalDigits(value);
    if (!dial || !nat) return '';
    if (nat.indexOf(dial) === 0 && nat.length > dial.length + 3) nat = nationalDigits(nat.slice(dial.length));
    return dial + nat;
  }

  function draw() {
    var iso = select.value;
    var raw = national.value;
    var intl = '';
    var valid = false;
    if (lib && lib.parsePhoneNumberFromString && nationalDigits(raw)) {
      var parsed = lib.parsePhoneNumberFromString(nationalDigits(raw), iso);
      valid = Boolean(parsed && parsed.isValid());
      intl = valid ? String(parsed.number).replace(/^\+/, '') : '';
    } else {
      intl = intlOf(iso, raw);
      valid = Boolean(intl);
    }
    if (preview) preview.textContent = intl ? '+' + intl : '';
    if (note) {
      note.textContent = !nationalDigits(raw) ? note.getAttribute('data-empty') || note.textContent
        : valid ? note.getAttribute('data-ok') || note.textContent
          : note.getAttribute('data-bad') || note.textContent;
    }
  }

  function parseIntl(raw) {
    var text = String(raw || '');
    var digits = digitsOf(text);
    var prefixed = /^\s*(\+|00)/.test(text);
    if (digits.indexOf('00') === 0) digits = digits.slice(2);
    if (!digits) return null;
    if (!prefixed && digits.length < 11) return null;
    if (lib && lib.parsePhoneNumberFromString) {
      var parsed = lib.parsePhoneNumberFromString('+' + digits);
      if (!parsed || !parsed.country) return null;
      return { iso: parsed.country, national: parsed.nationalNumber };
    }
    var list = options
      .map(function (o) { return { iso: o.value, dial: o.getAttribute('data-dial') || '' }; })
      .filter(function (o) { return o.dial; })
      .sort(function (a, b) { return b.dial.length - a.dial.length; });
    for (var i = 0; i < list.length; i += 1) {
      if (digits.indexOf(list[i].dial) !== 0) continue;
      var rest = nationalDigits(digits.slice(list[i].dial.length));
      if (rest.length < 6) continue;
      return { iso: list[i].iso, national: rest };
    }
    return null;
  }

  national.addEventListener('focus', loadLib);
  select.addEventListener('focus', loadLib);
  if (search) search.addEventListener('focus', loadLib);

  national.addEventListener('paste', function (event) {
    var clip = event.clipboardData ? event.clipboardData.getData('text') : '';
    var parsed = parseIntl(clip);
    if (!parsed) return;
    event.preventDefault();
    select.value = parsed.iso;
    national.value = parsed.national;
    draw();
  });

  national.addEventListener('input', draw);

  if (search) {
    search.addEventListener('input', function () {
      var q = norm(search.value).replace(/^\+/, '');
      var firstVisible = null;
      options.forEach(function (o) {
        var hay = norm(o.getAttribute('data-search') || o.textContent);
        var hit = !q || hay.split(' ').some(function (word) { return word.indexOf(q) === 0; }) || hay.indexOf(q) !== -1;
        o.hidden = !hit;
        if (hit && !firstVisible) firstVisible = o;
      });
      if (q && firstVisible) {
        select.value = firstVisible.value;
        draw();
      }
    });
  }

  draw();
}());
