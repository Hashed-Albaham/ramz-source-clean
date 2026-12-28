p = 'public/assets/site.css'
s = open(p).read()

css = '''
/* ---- حقول النماذج: لا قصّ للنص ولا للأرقام ----
   الحقل يأخذ عرض عموده ويقبل الانكماش، فالسعر 1500 لا يظهر "150(" ولا يُقطع
   زر رفع الصورة إلى "Upload a p...". */
.field { min-width: 0; }
.field .input, .field textarea.input, .field select.input { width: 100%; min-width: 0; box-sizing: border-box; }
.field-pair-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.field-pair-grid > .field { min-width: 0; }
.field input[type="number"], .input-narrow { width: 100%; min-width: 0; }
.file-button, .file-button span, .file-button .file-name {
  min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
@media (max-width: 720px) {
  .field-pair-grid { grid-template-columns: minmax(0, 1fr); }
}

/* ---- لوحة التصميم: مجموعات في عمودين، ولون يُرى، وتنبيه واضح ---- */
.design-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.design-grid > .design-group { min-width: 0; }
@media (max-width: 720px) {
  .design-grid { grid-template-columns: minmax(0, 1fr); }
}

/* حقل اللون يُرسم مربّعاً بلون واضح لا شريطاً رفيعاً */
input[type="color"] {
  -webkit-appearance: none;
  appearance: none;
  inline-size: 100%;
  block-size: 44px;
  padding: 4px;
  border: 1px solid var(--line, #d8dee3);
  border-radius: 10px;
  background: #fff;
  cursor: pointer;
}
input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
input[type="color"]::-webkit-color-swatch { border: none; border-radius: 6px; }
input[type="color"]::-moz-color-swatch { border: none; border-radius: 6px; }

/* تنبيه التباين: سطر التحذير تحت الحقل */
.field-hint.is-warn {
  color: #b45309;
  background: #fff7ed;
  border-inline-start: 3px solid #f59e0b;
  padding: 6px 8px;
  border-radius: 6px;
}
'''

s = s + css
open(p, 'w').write(s)
print('site.css: field widths, designer grid, colour swatch, warning hint')
