import re

# ---------- A) catalog: extra hosted labels ----------
p = 'src/lib/content-keys.js'
s = open(p).read()
anchor = "  // ---- الصفحات المستضافة: الحالات"
extra = """  // ---- الصفحات المستضافة: وسوم داخل الصفحات
  { key: 'hosted.card.call', group: 'hosted', labelAr: 'زر الاتصال', labelEn: 'Call button',
    defaultAr: 'اتصال', defaultEn: 'Call' },
  { key: 'hosted.card.email', group: 'hosted', labelAr: 'زر البريد', labelEn: 'Email button',
    defaultAr: 'بريد', defaultEn: 'Email' },
  { key: 'hosted.card.website', group: 'hosted', labelAr: 'زر الموقع', labelEn: 'Website button',
    defaultAr: 'الموقع', defaultEn: 'Website' },
  { key: 'hosted.card.phone', group: 'hosted', labelAr: 'وسم الهاتف', labelEn: 'Phone label',
    defaultAr: 'الهاتف', defaultEn: 'Phone' },
  { key: 'hosted.card.emailLabel', group: 'hosted', labelAr: 'وسم البريد', labelEn: 'Email label',
    defaultAr: 'البريد', defaultEn: 'Email' },
  { key: 'hosted.card.websiteLabel', group: 'hosted', labelAr: 'وسم الموقع', labelEn: 'Website label',
    defaultAr: 'الموقع', defaultEn: 'Website' },
  { key: 'hosted.vcard.save', group: 'hosted', labelAr: 'زر حفظ جهة الاتصال', labelEn: 'Save contact button',
    defaultAr: 'حفظ جهة الاتصال', defaultEn: 'Save contact' },
  { key: 'hosted.vcard.note', group: 'hosted', labelAr: 'وسم الملاحظة', labelEn: 'Note label',
    defaultAr: 'ملاحظة', defaultEn: 'Note' },
  { key: 'hosted.vcard.address', group: 'hosted', labelAr: 'وسم العنوان', labelEn: 'Address label',
    defaultAr: 'العنوان', defaultEn: 'Address' },
  { key: 'hosted.vcard.footnote', group: 'hosted', labelAr: 'حاشية جهة الاتصال', labelEn: 'Contact footnote',
    defaultAr: 'الرمز نفسه يحتوي البيانات، فيعمل بدون إنترنت.',
    defaultEn: 'The code carries the data itself, so it works offline.' },
  { key: 'hosted.wifi.guest', group: 'hosted', labelAr: 'وصف شبكة الضيوف', labelEn: 'Guest network label',
    defaultAr: 'شبكة الضيوف', defaultEn: 'Guest network' },
  { key: 'hosted.wifi.note', group: 'hosted', labelAr: 'شرح صفحة الواي فاي', labelEn: 'Wi-Fi note',
    defaultAr: 'امسح الرمز بكاميرا الهاتف ليتصل جهازك بالشبكة مباشرة، أو أدخل البيانات يدوياً.',
    defaultEn: 'Scan the code with your phone camera to join the network, or enter the details by hand.' },
  { key: 'hosted.wifi.ssid', group: 'hosted', labelAr: 'وسم اسم الشبكة', labelEn: 'Network name label',
    defaultAr: 'اسم الشبكة', defaultEn: 'Network name' },
  { key: 'hosted.wifi.password', group: 'hosted', labelAr: 'وسم كلمة المرور', labelEn: 'Password label',
    defaultAr: 'كلمة المرور', defaultEn: 'Password' },
  { key: 'hosted.wifi.encryption', group: 'hosted', labelAr: 'وسم التشفير', labelEn: 'Encryption label',
    defaultAr: 'التشفير', defaultEn: 'Encryption' },
  { key: 'hosted.wifi.copy', group: 'hosted', labelAr: 'زر النسخ', labelEn: 'Copy button',
    defaultAr: 'نسخ', defaultEn: 'Copy' },
  { key: 'hosted.wifi.open', group: 'hosted', labelAr: 'شبكة بلا كلمة مرور', labelEn: 'Open network',
    defaultAr: 'بلا كلمة مرور', defaultEn: 'No password' },

"""
assert anchor in s
s = s.replace(anchor, extra + anchor, 1)
open(p, 'w').write(s)

# ---------- B) schema ----------
p = 'src/lib/schema.js'
s = open(p).read()
s += """
// لغة الصفحة المستضافة: يختارها صاحب الرمز، فيراها الزائر بلغته أول مرة
// ويستطيع التبديل. عمود على codes لأن القائمة قد تكون عربية والبطاقة إنجليزية.
export const CODE_LANG_SCHEMA = [
  `ALTER TABLE codes ADD COLUMN lang TEXT NOT NULL DEFAULT 'ar'`,
];
"""
open(p, 'w').write(s)

# ---------- C) build script ----------
p = 'scripts/build-migrations.mjs'
s = open(p).read()
s = s.replace(
    "import { BASE_SCHEMA, LATER_SCHEMA, ROLLUP_SCHEMA, SESSION_IDLE_SCHEMA, PRICING_SCHEMA } from '../src/lib/schema.js';",
    "import { BASE_SCHEMA, LATER_SCHEMA, ROLLUP_SCHEMA, SESSION_IDLE_SCHEMA, PRICING_SCHEMA, CODE_LANG_SCHEMA } from '../src/lib/schema.js';")
s = s.replace(
    "console.log('تم تحديث 0001 و0005 و0006 و0007 و0008');",
    """writeFileSync(
  new URL('../migrations/0009_code_lang.sql', import.meta.url),
  `-- ترحيل 0009: لغة الصفحة المستضافة لكل رمز. مولَّد من CODE_LANG_SCHEMA.

${render(CODE_LANG_SCHEMA)}
`,
  'utf8',
);

console.log('تم تحديث 0001 و0005 و0006 و0007 و0008 و0009');""")
open(p, 'w').write(s)
print('catalog + schema + build script updated')
