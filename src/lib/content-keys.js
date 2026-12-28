// مفاتيح المحتوى القابل للتحرير.
//
// كل مفتاح هنا نص يراه زائر: صفحات التسويق، والصفحات المستضافة التي تُفتح لمن
// يمسح الرمز (قائمة، بطاقة، روابط، واي فاي، جهة اتصال)، وصفحات الحالات.
// وجوده في هذه القائمة يعني أن المدير يحرّره من لوحته، وأن له نصاً افتراضياً
// بلغتين حتى لا تظهر صفحة فارغة قبل أن يكتب شيئاً.
//
// المفتاح لا يُحذف بعد نشره: التغيير في النص، لا في الاسم.

export const CONTENT_KEYS = [
  // ---- صفحات التسويق
  { key: 'home.hero.title', group: 'marketing', labelAr: 'العنوان الرئيسي', labelEn: 'Hero title',
    defaultAr: 'رمز واحد، كل ما تحتاجه', defaultEn: 'One code for everything' },
  { key: 'home.hero.sub', group: 'marketing', labelAr: 'شرح تحت العنوان', labelEn: 'Hero subtitle',
    defaultAr: 'أنشئ رموز QR لروابطك وقائمتك وبطاقتك، وعدّل الوجهة في أي وقت.',
    defaultEn: 'Create QR codes for your links, menu and card, and change the destination any time.' },
  { key: 'home.cta.start', group: 'marketing', labelAr: 'زر البدء', labelEn: 'Start button',
    defaultAr: 'ابدأ مجاناً', defaultEn: 'Start free' },
  { key: 'home.cta.pricing', group: 'marketing', labelAr: 'زر الأسعار', labelEn: 'Pricing button',
    defaultAr: 'شوف الأسعار', defaultEn: 'See pricing' },
  { key: 'home.how.title', group: 'marketing', labelAr: 'عنوان كيف يعمل', labelEn: 'How it works title',
    defaultAr: 'كيف يعمل', defaultEn: 'How it works' },
  { key: 'home.features.title', group: 'marketing', labelAr: 'عنوان المزايا', labelEn: 'Features title',
    defaultAr: 'ما تحصل عليه', defaultEn: 'What you get' },

  // ---- الصفحات المستضافة: الإطار
  { key: 'hosted.footer.note', group: 'hosted', labelAr: 'ملاحظة التذييل', labelEn: 'Footer note',
    defaultAr: 'صُنع على رمز', defaultEn: 'Made with Ramz' },
  { key: 'hosted.footer.report', group: 'hosted', labelAr: 'رابط الإبلاغ', labelEn: 'Report link',
    defaultAr: 'أبلغ عن هذه الصفحة', defaultEn: 'Report this page' },

  // ---- الصفحات المستضافة: عنوان كل نوع
  { key: 'hosted.menu.title', group: 'hosted', labelAr: 'عنوان صفحة القائمة', labelEn: 'Menu page title',
    defaultAr: 'القائمة', defaultEn: 'Menu' },
  { key: 'hosted.card.title', group: 'hosted', labelAr: 'عنوان صفحة البطاقة', labelEn: 'Card page title',
    defaultAr: 'بطاقة تعريف', defaultEn: 'Digital card' },
  { key: 'hosted.links.title', group: 'hosted', labelAr: 'عنوان صفحة الروابط', labelEn: 'Links page title',
    defaultAr: 'صفحة روابط', defaultEn: 'Links page' },
  { key: 'hosted.wifi.title', group: 'hosted', labelAr: 'عنوان صفحة الواي فاي', labelEn: 'Wi-Fi page title',
    defaultAr: 'بيانات شبكة الواي فاي', defaultEn: 'Wi-Fi network' },
  { key: 'hosted.vcard.title', group: 'hosted', labelAr: 'عنوان صفحة جهة الاتصال', labelEn: 'Contact page title',
    defaultAr: 'بطاقة جهة اتصال', defaultEn: 'Contact card' },

  // ---- الصفحات المستضافة: وسوم داخل الصفحات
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

  // ---- الصفحات المستضافة: الحالات
  { key: 'hosted.state.disabled.title', group: 'hosted', labelAr: 'عنوان: الرمز غير منشور', labelEn: 'State: unpublished title',
    defaultAr: 'الرمز غير منشور حالياً', defaultEn: 'This code is not published' },
  { key: 'hosted.state.disabled.body', group: 'hosted', labelAr: 'شرح: الرمز غير منشور', labelEn: 'State: unpublished body',
    defaultAr: 'أوقف صاحب الرمز نشره. جرّب لاحقاً أو تواصل معه.', defaultEn: 'The owner has unpublished it. Try again later or contact them.' },
  { key: 'hosted.state.suspended.title', group: 'hosted', labelAr: 'عنوان: الرمز غير متاح', labelEn: 'State: suspended title',
    defaultAr: 'الرمز غير متاح', defaultEn: 'This code is unavailable' },
  { key: 'hosted.state.suspended.body', group: 'hosted', labelAr: 'شرح: الرمز غير متاح', labelEn: 'State: suspended body',
    defaultAr: 'الحساب المرتبط بهذا الرمز موقوف. تواصل مع الدعم.', defaultEn: 'The account behind this code is suspended. Contact support.' },

  { key: 'hosted.state.missing.title', group: 'hosted', labelAr: 'عنوان: الرمز غير موجود', labelEn: 'State: not found title',
    defaultAr: 'الرمز غير موجود', defaultEn: 'Code not found' },
  { key: 'hosted.state.missing.body', group: 'hosted', labelAr: 'شرح: الرمز غير موجود', labelEn: 'State: not found body',
    defaultAr: 'الرابط الذي فتحته لا يطابق أي رمز. تأكد من الرابط أو امسح الرمز مرة أخرى.',
    defaultEn: 'The link you opened does not match any code. Check the link or scan the code again.' },

  // ---- الصفحات القانونية
  { key: 'legal.terms.title', group: 'legal', labelAr: 'عنوان الشروط', labelEn: 'Terms title',
    defaultAr: 'شروط الاستخدام', defaultEn: 'Terms of use' },
  { key: 'legal.privacy.title', group: 'legal', labelAr: 'عنوان الخصوصية', labelEn: 'Privacy title',
    defaultAr: 'سياسة الخصوصية', defaultEn: 'Privacy policy' },
  { key: 'legal.refund.title', group: 'legal', labelAr: 'عنوان الاسترجاع', labelEn: 'Refund title',
    defaultAr: 'سياسة الاسترجاع', defaultEn: 'Refund policy' },
  { key: 'legal.abuse.title', group: 'legal', labelAr: 'عنوان الإبلاغ', labelEn: 'Abuse title',
    defaultAr: 'الإبلاغ عن محتوى', defaultEn: 'Report content' },
];

export const KEY_SET = new Set(CONTENT_KEYS.map((entry) => entry.key));

export const GROUPS = ['marketing', 'hosted', 'legal'];

/** النص الافتراضي لمفتاح بلغة العرض (يُستخدم قبل أن يكتب المدير شيئاً). */
export function defaultFor(key, lang) {
  const entry = CONTENT_KEYS.find((item) => item.key === key);
  if (!entry) return '';
  return lang === 'en' ? (entry.defaultEn || entry.defaultAr) : (entry.defaultAr || entry.defaultEn);
}

export function entriesOfGroup(group) {
  return CONTENT_KEYS.filter((entry) => entry.group === group);
}
