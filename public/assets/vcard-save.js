/* «حفظ جهة الاتصال» يبني الملف في المتصفح من بيانات الصفحة نفسها: لا طلب شبكة،
   ولا رحلة إلى القاعدة. ومسار /v/<slug>.vcf يبقى صالحاً لمن جاءه من رابط محفوظ. */
(function () {
  'use strict';
  var el = document.getElementById('vcard-data');
  if (!el) return;
  var d;
  try { d = JSON.parse(el.textContent || '{}'); } catch (error) { return; }
  function esc(value) {
    return String(value == null ? '' : value).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function build() {
    var out = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + esc(d.full_name), 'N:' + esc(d.full_name) + ';;;;'];
    if (d.org) out.push('ORG:' + esc(d.org));
    if (d.title) out.push('TITLE:' + esc(d.title));
    if (d.phone) out.push('TEL;TYPE=CELL:' + esc(d.phone));
    if (d.email) out.push('EMAIL;TYPE=INTERNET:' + esc(d.email));
    if (d.website) out.push('URL:' + esc(d.website));
    if (d.address) out.push('ADR;TYPE=WORK:;;' + esc(d.address));
    if (d.note) out.push('NOTE:' + esc(d.note));
    out.push('END:VCARD');
    return out.join('\r\n') + '\r\n';
  }
  document.addEventListener('click', function (event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href$=".vcf"]') : null;
    if (!link) return;
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
    event.preventDefault();
    var blob = new Blob([build()], { type: 'text/vcard;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (d.slug || 'contact') + '.vcf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }, true);
})();
