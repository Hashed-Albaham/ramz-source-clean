// الترجمة: لغة واحدة افتراضية (العربية) والإنجليزية تحت /en/.
//
// كل نص في الموقع يمر من هنا بمفتاح ثابت. إضافة لغة ثالثة = إضافة عمود في
// القاموس، لا تعديل في القوالب.

export const LOCALES = ['ar', 'en'];

// اللغة الثانية لا تُعرض للزائر قبل أن تكتمل كل الصفحات: نص مكتمل أو لا شيء.
// اقلبها إلى true بعد اكتمال القوالب كلها.
const LIVE = false;

export function i18nLive() {
  return LIVE;
}
export const DEFAULT_LOCALE = 'ar';
// صيغ العدّ العربية كما تُكتب فعلاً: مفرد، مثنى، جمع قليل (3-10)، جمع كثير (11-99)،
// وتمييز المئة. اللصق بسيطة ("2 قسماً") خطأ نحوي يظهر في أول ما يراه العميل.
export const COUNTS = {
  sections: { one: 'قسم واحد', two: 'قسمان', few: 'أقسام', many: 'قسماً', hundred: 'قسم', en: ['section', 'sections'] },
  items: { one: 'صنف واحد', two: 'صنفان', few: 'أصناف', many: 'صنفاً', hundred: 'صنف', en: ['item', 'items'] },
  links: { one: 'رابط واحد', two: 'رابطان', few: 'روابط', many: 'رابطاً', hundred: 'رابط', en: ['link', 'links'] },
  scans: { one: 'مسحة واحدة', two: 'مسحتان', few: 'مسحات', many: 'مسحة', hundred: 'مسحة', en: ['scan', 'scans'] },
  codes: { one: 'رمز واحد', two: 'رمزان', few: 'رموز', many: 'رمزاً', hundred: 'رمز', en: ['code', 'codes'] },
  reports: { one: 'بلاغ واحد', two: 'بلاغان', few: 'بلاغات', many: 'بلاغاً', hundred: 'بلاغ', en: ['report', 'reports'] },
  users: { one: 'حساب واحد', two: 'حسابان', few: 'حسابات', many: 'حساباً', hundred: 'حساب', en: ['account', 'accounts'] },
  requests: { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلباً', hundred: 'طلب', en: ['request', 'requests'] },
  days: { one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يوماً', hundred: 'يوم', en: ['day', 'days'] },
};

export function countText(n, key, locale = 'ar') {
  const forms = COUNTS[key];
  const num = Number(n) || 0;
  if (!forms) return String(num);
  if (locale === 'en') return `${num} ${num === 1 ? forms.en[0] : forms.en[1]}`;
  if (num === 0) return `لا ${forms.few}`;
  if (num === 1) return forms.one;
  if (num === 2) return forms.two;
  if (num <= 10) return `${num} ${forms.few}`;
  if (num <= 99) return `${num} ${forms.many}`;
  return `${num} ${forms.hundred}`;
}



// اللوحات التي اكتمل نصها باللغتين. مبدّل اللغة يظهر عليها وحدها، والزائر الذي
// يطلب /en/ على لوحة لم تكتمل يُعاد إلى نسختها العربية، فلا يرى صفحة نصف مترجمة.
export const BILINGUAL = [/^\/$/, /^\/pricing\/?$/, /^\/terms\/?$/, /^\/privacy\/?$/,
  /^\/acceptable-use\/?$/, /^\/app\/?$/,
  /^\/login\/?$/, /^\/signup\/?$/, /^\/forgot\/?$/, /^\/reset\/[A-Za-z0-9_-]{16,}$/, /^\/verify\/?$/,
  /^\/app\/codes\/\d+$/, /^\/app\/codes\/\d+\/edit$/, /^\/app\/new\/?$/, /^\/app\/new\/(link|menu|card|links|wifi|vcard)$/,
  /^\/account\/?$/, /^\/billing\/?$/, /^\/billing\/upgrade$/,
  /^\/abuse\/?$/, /^\/abuse\/ref\/[A-Za-z0-9-]{6,20}$/];

export function bilingualPath(pathname) {
  return BILINGUAL.some((pattern) => pattern.test(pathname));
}

export function dirFor(locale) {
  return locale === 'en' ? 'ltr' : 'rtl';
}

export function isLocale(value) {
  return LOCALES.includes(value);
}

// ---------------------------------------------------------------- القاموس

export const CATALOG = {
  'hosted.footer.note': { ar: 'صُنع على رمز', en: 'Made with Ramz' },
  'hosted.footer.report': { ar: 'أبلغ عن هذه الصفحة', en: 'Report this page' },
  'design.title': { ar: 'التصميم', en: 'Design' },
  'design.lead': { ar: 'الشكل الذي يخرج به الرمز عند الطباعة، ويظهر في صفحته المستضافة.', en: 'How the code looks when printed, and on its hosted page.' },
  'design.frame': { ar: 'نص الإطار', en: 'Frame text' },
  'design.frameAr': { ar: 'بالعربية', en: 'In Arabic' },
  'design.frameEn': { ar: 'بالإنجليزية', en: 'In English' },
  'design.frameHint': { ar: 'يُطبع أسفل الرمز. اتركه فارغاً فلن يُطبع أي نص.', en: 'Printed under the code. Leave it empty and nothing prints.' },
  'design.frameHintDefault': { ar: 'يُطبع أسفل الرمز. اتركه فارغاً فيأخذ الافتراضي: {text}', en: 'Printed under the code. Leave it empty to use the default: {text}' },
  'design.frameNone': { ar: 'لا يظهر نص', en: 'No text' },
  'design.framePlaceholderEn': { ar: 'e.g. Scan our menu', en: 'e.g. Scan our menu' },
  'design.framePlaceholder': { ar: 'مثال: امسح قائمتنا', en: 'e.g. Scan our menu' },
  'design.colors': { ar: 'الألوان', en: 'Colours' },
  'design.fg': { ar: 'لون الرمز', en: 'Code colour' },
  'design.bg': { ar: 'لون الخلفية', en: 'Background colour' },
  'design.contrastOk': { ar: 'التباين كافٍ: {ratio}:1.', en: 'Contrast is enough: {ratio}:1.' },
  'design.contrastLow': { ar: 'التباين ضعيف: {ratio}:1. بعض الكاميرات لن تقرأ الرمز، فاختر لوناً أغمق أو خلفية أفتح.', en: 'Contrast is low: {ratio}:1. Some cameras will not read it, so pick a darker code or a lighter background.' },
  'design.shapes': { ar: 'الأشكال', en: 'Shapes' },
  'design.dot': { ar: 'شكل المربعات', en: 'Dot shape' },
  'design.corner': { ar: 'شكل الزوايا', en: 'Corner shape' },
  'design.dot.square': { ar: 'مربعة', en: 'Square' },
  'design.dot.rounded': { ar: 'مستديرة الحواف', en: 'Rounded' },
  'design.dot.dots': { ar: 'نقاط', en: 'Dots' },
  'design.corner.square': { ar: 'مربعة', en: 'Square' },
  'design.corner.rounded': { ar: 'دائرية', en: 'Rounded' },
  'design.logo': { ar: 'شعار في الوسط', en: 'Logo in the middle' },
  'design.logoUrl': { ar: 'رابط الشعار', en: 'Logo URL' },
  'design.logoHint': { ar: 'صورة صغيرة واضحة، وتُترك مساحة حولها فلا تغطي المربعات.', en: 'A small clear image, with space around it so it does not cover the modules.' },
  'design.logoSize': { ar: 'حجم الشعار', en: 'Logo size' },
  'design.quiet': { ar: 'الهامش الأبيض', en: 'Quiet zone' },
  'design.quietUnit': { ar: '{n} وحدات', en: '{n} modules' },
  'design.quietHint': { ar: 'أربع وحدات على الأقل، وإلا صعُب على الكاميرا تحديد حدود الرمز.', en: 'At least four modules, or cameras struggle to find the edges.' },
  'design.export': { ar: 'التصدير والطباعة', en: 'Export and print' },
  'design.size': { ar: 'حجم الملف', en: 'File size' },
  'design.sizeOption': { ar: '{px} بكسل، أي {cm} سم عند 300 نقطة/إنش', en: '{px} px, which is {cm} cm at 300 dpi' },
  'design.scanDistance': { ar: 'يُقرأ من مسافة تصل إلى نحو {m} متر عند هذا العرض.', en: 'Readable from about {m} m at this width.' },
  'design.tooSmall': { ar: 'أصغر من 2 سم: لا يُطبع بهذا الحجم. كبّر العرض أو اطبع أكبر.', en: 'Under 2 cm: do not print at this size. Choose a bigger width or print larger.' },
  'design.svg': { ar: 'SVG متجهي، يكبر بلا فقدان جودة، وهو الأفضل للمطبعة.', en: 'Vector SVG, scales without losing quality and is best for a print shop.' },
  // PNG لا يحمل نص الإطار: لا مُحرّك خطوط داخل العامل، وتشكيل العربية لا يُقلَّد
  // بخط نقطي. نقولها في اللوحة بدل أن نُظهر نصاً لا يصل إلى الملف.
  'design.pngNoText': { ar: 'ملف PNG يحمل الرمز وحده بلا نص الإطار. النص يُطبع من ملف SVG.', en: 'The PNG carries the code alone, without the frame text. The frame text prints from the SVG.' },
  'design.save': { ar: 'حفظ التصميم', en: 'Save the design' },
  'design.pending': { ar: 'الحفظ يُفتح مع التحديث القادم. الاختيارات هنا تُحفظ مع الرمز فور تفعيله.', en: 'Saving arrives with the next build. These choices are stored with the code as soon as it is switched on.' },
  'design.current': { ar: 'التصميم الحالي', en: 'Current design' },
  'design.plain': { ar: 'أسود على أبيض، الشكل الافتراضي.', en: 'Black on white, the default shape.' },

  'code.back': { ar: 'لوحتي', en: 'Dashboard' },
  'code.editContent': { ar: 'تعديل المحتوى', en: 'Edit content' },
  'code.pause': { ar: 'إيقاف النشر', en: 'Pause publishing' },
  'code.publish': { ar: 'نشر الرمز', en: 'Publish the code' },
  'code.delete': { ar: 'حذف', en: 'Delete' },
  'code.deleteConfirm': { ar: 'حذف الرمز نهائياً؟ لا يمكن التراجع.', en: 'Delete this code for good? This cannot be undone.' },
  'code.published': { ar: 'منشور', en: 'Live' },
  'code.paused': { ar: 'موقوف', en: 'Paused' },
  'code.createdAt': { ar: 'أُنشئ {date}', en: 'Created {date}' },
  'code.scanHint': { ar: 'امسحه بكاميرا الهاتف للتأكد قبل الطباعة.', en: 'Scan it with a phone camera before you print.' },
  'code.downloadPng': { ar: 'تنزيل PNG', en: 'Download PNG' },
  'code.indexLabel': { ar: 'اسمح لمحركات البحث بفهرسة صفحة هذا الرمز', en: 'Let search engines index this code page' },
  'code.indexSave': { ar: 'حفظ قرار الفهرسة', en: 'Save indexing choice' },
  'code.indexNote': { ar: 'مفهرسة الآن', en: 'Indexable now' },
  'code.indexOff': { ar: 'غير مفهرسة', en: 'Not indexable' },
  'code.downloadSvg': { ar: 'تنزيل SVG', en: 'Download SVG' },
  'code.shortLink': { ar: 'الرابط القصير', en: 'Short link' },
  'code.copy': { ar: 'نسخ', en: 'Copy' },
  'code.openPage': { ar: 'فتح الصفحة في تبويب جديد ↗', en: 'Open the page in a new tab ↗' },
  'code.content': { ar: 'المحتوى', en: 'Content' },
  'code.summary': { ar: 'الملخص', en: 'Summary' },
  'code.created': { ar: 'أُنشئ', en: 'Created' },
  'code.updated': { ar: 'آخر تحديث', en: 'Last updated' },
  'code.totalScans': { ar: 'إجمالي المسحات', en: 'Total scans' },
  'code.last7': { ar: 'آخر 7 أيام', en: 'Last 7 days' },
  'code.todayScans': { ar: 'مسحات اليوم', en: 'Today' },
  'code.last30': { ar: 'آخر ٣٠ يوماً', en: 'Last 30 days' },
  'code.byDevice': { ar: 'أعلى الأجهزة', en: 'Top devices' },
  'code.bySource': { ar: 'أعلى المصادر', en: 'Top sources' },
  'code.aggregateNote': { ar: 'أرقام مجمّعة يومياً: عدد المسحات لكل جهاز ولكل مصدر، لا سطر لكل مسحة.', en: 'Daily aggregates: scan counts per device and per source, not one row per scan.' },
  'code.aggregateFree': { ar: 'الإجمالي ظاهر في كل الخطط. تفصيل الأجهزة والمصادر في الخطط المدفوعة.', en: 'Totals are shown on every plan. Device and source breakdowns are on paid plans.' },
  'code.recentScans': { ar: 'أحدث المسحات', en: 'Recent scans' },
  'code.noScans': { ar: 'لا مسحات بعد. امسح الرمز بكاميرا الهاتف وجرّب.', en: 'No scans yet. Scan the code with a phone camera to try it.' },
  'code.noCounts': { ar: 'هذا النوع لا يُحصي المسحات: الرمز يحمل البيانات داخله ويعمل بدون إنترنت، فلا يمر عبر خدمتنا.', en: 'This type does not count scans: the data lives inside the code, so it works offline and never passes through our service.' },
  'code.payload': { ar: 'محتوى الرمز', en: 'Code payload' },
  'code.copyPayload': { ar: 'نسخ المحتوى', en: 'Copy the payload' },
  'code.colTime': { ar: 'الوقت', en: 'Time' },
  'code.colDevice': { ar: 'الجهاز', en: 'Device' },
  'code.colSource': { ar: 'المصدر', en: 'Source' },
  'code.metaDesc': { ar: 'تفاصيل رمز QR.', en: 'QR code details.' },

  'ed.usedOfLimit': { ar: '{used} من {limit} رمز', en: '{used} of {limit} codes' },
  'ed.typeOnce': { ar: 'النوع يُحدَّد مرة واحدة عند الإنشاء؛ يمكنك بعدها تعديل كل المحتوى والوجهة.', en: 'The type is set once when you create the code; after that you can change all the content and the destination.' },
  'ed.sectionPh': { ar: 'مثال: المقبلات', en: 'For example: starters' },
  'ed.sectionPh2': { ar: 'مثال: المشروبات', en: 'For example: drinks' },
  'ed.social': { ar: 'روابط التواصل', en: 'Social links' },
  'ed.socialPh': { ar: 'مثال: إنستقرام', en: 'For example: Instagram' },
  'ed.hiddenNetwork': { ar: 'شبكة مخفية', en: 'Hidden network' },
  'ed.wifiNote': { ar: 'الرمز يُنشأ بصيغة WIFI القياسية، فتتصل الهواتف مباشرة بلا كتابة كلمة مرور. هذا النوع لا يُحصي المسحات.', en: 'The code uses the standard WIFI format, so phones connect without typing the password. This type does not count scans.' },
  'ed.vcardNote': { ar: 'الرمز يحتوي بيانات جهة الاتصال نفسها، فيعمل بدون إنترنت. هذا النوع لا يُحصي المسحات.', en: 'The code carries the contact details inside it, so it works offline. This type does not count scans.' },
  'ed.previewTitle': { ar: 'معاينة الصفحة المنشورة', en: 'Preview of the live page' },
  'ed.qrAlt': { ar: 'رمز QR', en: 'QR code' },
  'ed.qrAfter': { ar: 'يظهر الرمز بعد الإنشاء', en: 'The code appears after you create it' },
  'cur.SAR': { ar: 'ريال سعودي', en: 'Saudi riyal' },
  'cur.YER': { ar: 'ريال يمني', en: 'Yemeni riyal' },
  'cur.AED': { ar: 'درهم إماراتي', en: 'UAE dirham' },
  'cur.USD': { ar: 'دولار', en: 'US dollar' },
  'cur.EUR': { ar: 'يورو', en: 'Euro' },
  'acct.title': { ar: 'الحساب', en: 'Account' },
  'acct.metaDesc': { ar: 'إعدادات حسابك.', en: 'Your account settings.' },
  'acct.details': { ar: 'البيانات', en: 'Your details' },
  'acct.name': { ar: 'الاسم', en: 'Name' },
  'acct.emailLocked': { ar: 'تغيير البريد غير متاح حالياً.', en: 'Changing the email is not available yet.' },
  'acct.save': { ar: 'حفظ', en: 'Save' },
  'acct.password': { ar: 'كلمة المرور', en: 'Password' },
  'acct.currentPassword': { ar: 'كلمة المرور الحالية', en: 'Current password' },
  'acct.newPassword': { ar: 'كلمة المرور الجديدة', en: 'New password' },
  'acct.changePassword': { ar: 'تغيير كلمة المرور', en: 'Change the password' },
  'acct.passwordNote': { ar: 'تغيير كلمة المرور يُنهي الجلسات الأخرى المفتوحة على حسابك.', en: 'Changing the password ends the other sessions open on your account.' },
  'acct.plan': { ar: 'الخطة', en: 'Plan' },
  'acct.usedOf': { ar: 'الرموز المستخدمة: {used} من {limit}', en: 'Codes used: {used} of {limit}' },
  'acct.pausedTitle': { ar: 'رموز موقوفة بسبب حدّ الخطة', en: 'Codes paused by your plan limit' },
  'acct.pausedBody': { ar: 'لديك {n} من رموزك موقوفة لأنك تجاوزت حدّ خطتك. بياناتها محفوظة، وتعود بالترقية أو بحذف رمز.', en: '{n} of your codes are paused because you are over your plan limit. Their data is kept; they return when you upgrade or delete a code.' },
  'acct.graceTitle': { ar: 'مهلة السماح', en: 'Grace period' },
  'acct.graceBody': { ar: 'مهلة السماح تنتهي في {date}، ويبقى منها {days}. بعدها تُخفى صورك وتبقى بياناتك محفوظة.', en: 'Your grace period ends on {date}, {days} left. After that your images are hidden and your data stays saved.' },
  'acct.graceEnded': { ar: 'انتهت مهلة السماح في {date}. بياناتك محفوظة وتعود بالترقية.', en: 'Your grace period ended on {date}. Your data is saved and returns when you upgrade.' },
  'acct.dayOne': { ar: 'يوم واحد', en: '1 day' },
  'acct.dayTwo': { ar: 'يومان', en: '2 days' },
  'acct.dayFew': { ar: '{n} أيام', en: '{n} days' },
  'acct.dayMany': { ar: '{n} يوماً', en: '{n} days' },
  'code.pausedByPlanWhy': { ar: 'هذا الرمز موقوف لأن حسابك تجاوز حدّ خطته. بياناته محفوظة، ويعود بالترقية أو بحذف رمز آخر.', en: 'This code is paused because your account is over its plan limit. Its data is kept; it returns when you upgrade or delete another code.' },
  'code.pausedGraceLine': { ar: 'مهلة السماح تنتهي في {date}، ويبقى منها {days}.', en: 'Grace period ends on {date}, {days} left.' },
  'acct.managePlan': { ar: 'لإدارة الخطة أو طلب الترقية: {link}.', en: 'To manage the plan or request an upgrade, open the {link}.' },
  'acct.planLink': { ar: 'صفحة الخطة', en: 'plan page' },
  'bill.title': { ar: 'الخطة', en: 'Plan' },
  'bill.metaDesc': { ar: 'خطتك واستخدامها.', en: 'Your plan and how much of it you use.' },
  'bill.current': { ar: 'خطتك الحالية: {plan}', en: 'Your current plan: {plan}' },
  'bill.reqTitle': { ar: 'طلبك', en: 'Your request' },
  'bill.reqLine': { ar: '{plan} — {period} — {price}', en: '{plan} — {period} — {price}' },
  'bill.reqPending': { ar: 'الطلب مُرسل وبانتظار الموافقة. الخطوة التالية إتمامه في واتساب.', en: 'The request is sent and awaiting approval. The next step is finishing it on WhatsApp.' },
  'bill.reqContinue': { ar: 'أكمل الطلب في واتساب', en: 'Finish the request on WhatsApp' },
  'bill.reqNoContact': { ar: 'لا يوجد رقم تواصل مضبوط الآن. اطلب من المشغّل ضبطه، أو أرسل طلبك من صفحة التواصل.', en: 'No contact number is configured right now. Ask the operator to set one, or send your request from the contact page.' },
  'bill.reqNone': { ar: 'لا طلب مفتوح الآن.', en: 'No open request right now.' },
  'bill.reqChoose': { ar: 'اختر خطة', en: 'Choose a plan' },
  'bill.used': { ar: 'استخدمت {used} من {limit} رمز.', en: 'You have used {used} of {limit} codes.' },
  'bill.meter': { ar: 'الرموز المستخدمة', en: 'Codes used' },
  'bill.cancelTitle': { ar: 'الانتقال إلى الخطة المجانية', en: 'Move to the free plan' },
  'bill.cancelLead': {
    ar: 'الدفع بالبطاقة غير مُفعّل في هذه النسخة، فالانتقال طلب يصل المشغّل ويُنفَّذ يدوياً. تبقى خطتك الحالية كما هي حتى يُنفَّذ الطلب. الرموز القائمة تبقى تعمل، لكنك لا تُنشئ رموزاً جديدة فوق حد الخطة المجانية.',
    en: 'Card payment is not enabled in this release, so moving plans is a request the operator processes by hand. Your current plan stays as it is until it is processed. Existing codes keep working, but you cannot create new ones above the free plan limit.',
  },
  'bill.cancelSend': { ar: 'أرسل طلب الانتقال إلى المجانية', en: 'Request the move to free' },
  'bill.cancelNotePh': { ar: 'سبب اختياري', en: 'Optional reason' },
  'bill.cancelPending': { ar: 'طلب الانتقال إلى الخطة المجانية وصل المشغّل وهو قيد التنفيذ.', en: 'Your request to move to the free plan has reached the operator and is being processed.' },
  'bill.pending': { ar: 'طلب الترقية إلى الخطة الاحترافية قيد المراجعة. سيُفعَّل بعد تأكيد الدفع.', en: 'Your upgrade request is under review. It activates once payment is confirmed.' },
  'bill.request': { ar: 'طلب الترقية إلى الاحترافية', en: 'Request the Pro upgrade' },
  'bill.howPay': { ar: 'كيف يتم الدفع', en: 'How payment works' },
  'bill.howPayBody': { ar: 'لا نحتفظ بأي بيانات بطاقات ولا نطلبها داخل الموقع. ترسل طلب الترقية من هذه الصفحة، ويُبلَّغ فريق التشغيل به، وتُفعَّل الخطة بعد تأكيد الدفع.', en: 'We never store card details and never ask for them on this site. You send the upgrade request from this page, the operator is told, and the plan activates once payment is confirmed.' },
  'bill.requestFormTitle': { ar: 'طلب الترقية', en: 'Request the upgrade' },
  'bill.requestFormLead': { ar: 'الخطة الاحترافية {price} شهرياً. أرسل الطلب، ويصلك تأكيد بالبريد المسجّل بعد مراجعة الدفع.', en: 'The Pro plan is {price} a month. Send the request and a confirmation reaches your registered email once payment is reviewed.' },
  'bill.pendingRef': { ar: 'طلبك رقم {ref} قيد المراجعة، أُرسل في {date}.', en: 'Request {ref} is under review, sent on {date}.' },
  'bill.upgradeLink': { ar: 'تفاصيل الخطة والحدود', en: 'Plan details and limits' },
  'bill.upgradeTitle': { ar: 'ترقية إلى {plan}', en: 'Upgrade to {plan}' },
  'bill.summary': { ar: 'ملخص الطلب', en: 'Request summary' },
  'bill.planRow': { ar: 'الخطة', en: 'Plan' },
  'bill.priceRow': { ar: 'السعر', en: 'Price' },
  'bill.limitRow': { ar: 'حد الرموز', en: 'Code limit' },
  'bill.methodRow': { ar: 'طريقة الدفع', en: 'Payment method' },
  'bill.notConnected': { ar: 'غير موصولة ببوابة إلكترونية', en: 'Not connected to an online gateway' },
  'bill.notLive': { ar: 'الدفع الإلكتروني غير مفعّل في هذه النسخة. إرسال الطلب يُبلغ الإدارة، وتُفعَّل الخطة يدوياً بعد تأكيد الدفع.', en: 'Card payment is not switched on in this build. Sending the request tells the operator, and the plan is activated by hand once payment is confirmed.' },
  'bill.note': { ar: 'ملاحظة للإدارة', en: 'A note for the operator' },
  'bill.notePh': { ar: 'مثال: أريد الترقية لثلاثة أشهر، وسأدفع تحويلاً.', en: 'For example: I want three months, and I will pay by transfer.' },
  'bill.send': { ar: 'أرسل طلب الترقية', en: 'Send the upgrade request' },
  'bill.cancel': { ar: 'إلغاء', en: 'Cancel' },
  'abuse.resultSubject': { ar: 'نتيجة بلاغك {ref}', en: 'The outcome of your report {ref}' },
  'abuse.resultPaused': { ar: 'راجعنا بلاغك رقم {ref}. أُوقف الرمز المُبلَّغ عنه. شكراً لمساعدتك.', en: 'We reviewed your report {ref}. The reported code has been stopped. Thank you for helping.' },
  'abuse.resultUnfounded': { ar: 'راجعنا بلاغك رقم {ref}. لم نجد مخالفة، والرمز باقٍ كما هو. شكراً لك.', en: 'We reviewed your report {ref}. We found no violation, so the code stays as it is. Thank you.' },
  'abuse.mailSubject': { ar: 'استلمنا بلاغك رقم {ref}', en: 'We received your report {ref}' },
  'abuse.mailBody': { ar: 'شكراً لك. وصلنا بلاغك ورقمه {ref}، وهو قيد المراجعة الآن. سنراجع الرابط والدليل، والقرار يصلك على هذا البريد.\n\nرقم البلاغ: {ref}\nحالته: قيد المراجعة', en: 'Thank you. We received your report {ref} and it is now under review. We will look at the link and the evidence, and the decision will reach you at this address.\n\nReport reference: {ref}\nStatus: under review' },
  'ab.title': { ar: 'الإبلاغ عن إساءة', en: 'Report abuse' },
  'ab.lead': { ar: 'أبلغ عن رمز أو رابط على {site} يقود إلى تصيّد أو احتيال أو محتوى محظور. البلاغ لا يحتاج حساباً.', en: 'Report a code or link on {site} that leads to phishing, fraud or prohibited content. Reporting needs no account.' },
  'ab.operator': { ar: 'رمز خدمة يشغّلها مطوّر مستقل فرد من اليمن. بريد البلاغات الرسمي: {email}', en: 'Ramz is run by an independent developer, sole operator, in Yemen. The abuse address: {email}' },
  'ab.slugLabel': { ar: 'الرابط أو معرّف الرمز', en: 'The link or the code id' },
  'ab.slugHint': { ar: 'الصق الرابط كما ظهر لك، أو اكتب المعرّف القصير وحده.', en: 'Paste the link as you saw it, or type the short id on its own.' },
  'ab.category': { ar: 'نوع المخالفة', en: 'What kind of abuse' },
  'ab.details': { ar: 'التفاصيل', en: 'Details' },
  'ab.detailsPh': { ar: 'ماذا رأيت؟ إن كان الرابط ليس من منصتنا، ضع عنوانه الكامل هنا.', en: 'What did you see? If the link is not from this platform, put its full address here.' },
  'ab.emailLabel': { ar: 'بريدك للرد', en: 'Your email for a reply' },
  'ab.emailHint': { ar: 'إن أدخلته، نستطيع سؤالك عن تفاصيل تساعدنا. لا نستخدمه لغير هذا البلاغ.', en: 'If you give it, we can ask you for details that help. We use it for this report only.' },
  'ab.submit': { ar: 'إرسال البلاغ', en: 'Send the report' },
  'ab.after': { ar: 'ماذا يحدث بعد الإرسال', en: 'What happens after you send it' },
  'ab.after1': { ar: 'يصدر لك رقم بلاغ فوراً، ويظهر في الصفحة التالية. احتفظ به للمتابعة.', en: 'You get a report number at once, on the next page. Keep it for follow-up.' },
  'ab.after2': { ar: 'نراجع البلاغ، ونفحص الوجهة التي يقود إليها الرمز.', en: 'We review the report and check where the code leads.' },
  'ab.after3': { ar: 'إن ثبتت المخالفة: نوقف الرمز فيعيد رابطه رمز الحالة 410، أو نحجب المضيف فيتوقف كل رمز يشير إليه.', en: 'If the abuse is established, the code is stopped and its link answers with a 410, or the host is blocked and every code pointing at it stops.' },
  'ab.after4': { ar: 'إن لم تثبت، يُرفض البلاغ ويُسجَّل السبب.', en: 'If it is not established, the report is dismissed and the reason is recorded.' },
  'ab.afterNote': { ar: 'نستهدف مراجعة بلاغات التصيّد والاحتيال في أقرب وقت، وأولوية البلاغات التي تمس بيانات دخول أو دفعاً. الإبلاغ لا يمنح تعويضاً ولا ينشئ علاقة تعاقدية.', en: 'We aim to review phishing and fraud reports as soon as we can, and reports touching sign-in details or payment come first. Reporting grants no compensation and creates no contract.' },
  'ab.ownerTitle': { ar: 'إن كنت صاحب الرمز', en: 'If you own the code' },
  'ab.ownerBody': { ar: 'إن أُوقف رمزك وترى أن ذلك خطأ، أرسل استئنافاً من النموذج نفسه واذكر بريد حسابك ورقم البلاغ إن كان لديك. راجع {aup} لتعرف الحدود قبل الاستئناف.', en: 'If your code was stopped and you believe that is wrong, send an appeal through the same form with your account email and the report number if you have it. Read the {aup} to see the limits before you appeal.' },
  'ab.noReplyTitle': { ar: 'إن لم يصلك رد', en: 'If you hear nothing back' },
  'ab.noReplyBody': { ar: 'إن لم يصلك رد خلال مدة معقولة، أرسل تذكيراً إلى {email} واذكر رقم بلاغك إن كان لديك. كل بلاغ يصل يُقرأ ويُسجَّل، والقرار يصل على البريد الذي تكتبه في النموذج.', en: 'If nothing arrives in reasonable time, send a reminder to {email} with your report number if you have it. Every report is read and recorded, and the decision goes to the address you put in the form.' },
  'ab.metaDesc': { ar: 'الإبلاغ عن رمز أو رابط مخالف على منصة {site}: تصيّد، احتيال، انتحال، أو محتوى محظور.', en: 'Report a code or link on {site} that is phishing, fraud, impersonation or prohibited content.' },
  'ab.receiptTitle': { ar: 'تم استلام بلاغك', en: 'We have your report' },
  'ab.ref': { ar: 'رقم البلاغ', en: 'Report number' },
  'ab.date': { ar: 'التاريخ', en: 'Date' },
  'ab.type': { ar: 'النوع', en: 'Type' },
  'ab.status': { ar: 'الحالة', en: 'Status' },
  'ab.reviewing': { ar: 'قيد المراجعة', en: 'Under review' },
  'ab.keep': { ar: 'احتفظ برقم البلاغ للمتابعة أو للاستئناف. لا حاجة إلى إرسال البلاغ مرة أخرى.', en: 'Keep the number for follow-up or an appeal. There is no need to send the report again.' },
  'ab.another': { ar: 'بلاغ آخر', en: 'Report something else' },
  'ab.receiptMetaDesc': { ar: 'إيصال بلاغ إساءة.', en: 'An abuse report receipt.' },
  'ab.warnEyebrow': { ar: 'قبل أن تنتقل', en: 'Before you continue' },
  'ab.warnTitle': { ar: 'هذا الرمز ينقلك إلى موقع خارج {site}', en: 'This code takes you outside {site}' },
  'ab.warnDest': { ar: 'الوجهة التي سيفتحها هذا الرمز:', en: 'The address this code will open:' },
  'ab.warnNote': { ar: 'نتحقق من أن الرابط قصير ونحجب المضيفين المُبلَّغ عنهم، لكننا لا نتحقق من محتوى كل وجهة. إن كان هذا الرابط وصلك بلا سياق، أو يطلب كلمة مرور أو بيانات بطاقة أو رمز تحقق، فتوقف.', en: 'We check that the link is short and block reported hosts, but we do not check the content of every destination. If this link arrived with no context, or asks for a password, card details or a verification code, stop.' },

  'ab.warnAuto': { ar: 'ستُنقَل تلقائياً إلى الوجهة بعد ثانيتين. إن لم تُنقَل، اضغط «متابعة».', en: 'You will be taken to the destination in two seconds. If not, press Continue.' },
  'ab.warnContinue': { ar: 'متابعة إلى {host}', en: 'Continue to {host}' },
  'ab.cancel': { ar: 'إلغاء', en: 'Cancel' },
  'ab.reportLink': { ar: 'أبلغ عن هذا الرابط', en: 'Report this link' },
  'ab.warnMetaTitle': { ar: 'تحقّق قبل المتابعة', en: 'Check before you continue' },
  'ab.warnMetaDesc': { ar: 'صفحة تحذير قبل الانتقال إلى وجهة الرمز.', en: 'A warning page before the code opens its destination.' },
  'ab.cat.phishing': { ar: 'تصيّد أو سرقة بيانات دخول', en: 'Phishing or stolen sign-in details' },
  'ab.cat.malware': { ar: 'برمجيات خبيثة أو تنزيل ضار', en: 'Malware or a harmful download' },
  'ab.cat.impersonation': { ar: 'انتحال جهة أو علامة تجارية', en: 'Impersonating a brand or an organisation' },
  'ab.cat.fraud': { ar: 'احتيال أو صفحة دفع مزيفة', en: 'Fraud or a fake payment page' },
  'ab.cat.illegal': { ar: 'محتوى أو سلع غير قانونية', en: 'Illegal content or goods' },
  'ab.cat.minors': { ar: 'محتوى جنسي يمس القُصّر', en: 'Sexual content involving minors' },
  'ab.cat.misleading': { ar: 'وجهة مضللة أو مخفية', en: 'A misleading or hidden destination' },
  'ab.cat.other': { ar: 'أمر آخر', en: 'Something else' },
  'ab.st.actioned': { ar: 'تم الإجراء', en: 'Actioned' },
  'ab.st.dismissed': { ar: 'مرفوض', en: 'Dismissed' },
  'adm.admin': { ar: 'الإدارة', en: 'Admin' },
  'adm.adminNav': { ar: 'أقسام الإدارة', en: 'Admin sections' },
  'adm.section': { ar: 'القسم', en: 'Section' },
  'adm.overview': { ar: 'نظرة عامة', en: 'Overview' },
  'adm.overviewTitle': { ar: 'نظرة عامة على الخدمة', en: 'Service overview' },
  'adm.users': { ar: 'المستخدمون', en: 'Users' },
  'adm.codes': { ar: 'الرموز', en: 'Codes' },
  'adm.scans': { ar: 'المسحات', en: 'Scans' },
  'adm.requests': { ar: 'طلبات الترقية', en: 'Upgrade requests' },
  'adm.reports': { ar: 'البلاغات', en: 'Reports' },
  'adm.blocklist': { ar: 'قائمة الحجب', en: 'Blocklist' },
  'adm.outbox': { ar: 'صندوق البريد', en: 'Outbox' },
  'adm.settings': { ar: 'الإعدادات', en: 'Settings' },
  'adm.audit': { ar: 'السجل', en: 'Audit log' },
  'adm.auditTitle': { ar: 'سجل الإدارة', en: 'Audit log' },
  'adm.backDash': { ar: 'لوحتي', en: 'Dashboard' },
  'adm.metaDesc': { ar: 'لوحة إدارة الخدمة.', en: 'The service admin panel.' },
  'adm.user': { ar: 'المستخدم', en: 'User' },
  'adm.plan': { ar: 'الخطة', en: 'Plan' },
  'adm.note': { ar: 'الملاحظة', en: 'Note' },
  'adm.noteShort': { ar: 'ملاحظة', en: 'Note' },
  'adm.date': { ar: 'التاريخ', en: 'Date' },
  'adm.action': { ar: 'إجراء', en: 'Action' },
  'adm.actions': { ar: 'إجراءات', en: 'Actions' },
  'adm.email': { ar: 'البريد', en: 'Email' },
  'adm.status': { ar: 'الحالة', en: 'Status' },
  'adm.scanCapHit': { ar: 'تجاوز سقف المسحات', en: 'Scan cap exceeded' },
  'adm.joined': { ar: 'التسجيل', en: 'Joined' },
  'adm.name': { ar: 'الاسم', en: 'Name' },
  'adm.type': { ar: 'النوع', en: 'Type' },
  'adm.owner': { ar: 'المالك', en: 'Owner' },
  'adm.plans': { ar: 'الخطط', en: 'Plans' },
  'adm.r.title': { ar: 'البلاغات ({n} مفتوح)', en: 'Reports ({n} open)' },
  'adm.r.ref': { ar: 'الرقم', en: 'Ref' },
  'adm.r.time': { ar: 'الوقت', en: 'Time' },
  'adm.r.reported': { ar: 'المُبلَّغ عنه', en: 'Reported' },
  'adm.r.code': { ar: 'الرمز', en: 'Code' },
  'adm.r.noCode': { ar: 'لا رمز بهذا المعرّف', en: 'No code with this id' },
  'adm.r.destination': { ar: 'الوجهة', en: 'Destination' },
  'adm.r.published': { ar: 'منشور', en: 'Published' },
  'adm.r.paused': { ar: 'موقوف', en: 'Paused' },
  'adm.r.owner': { ar: 'صاحب الرمز', en: 'Owner' },
  'adm.r.accountActive': { ar: 'حساب نشط', en: 'Account active' },
  'adm.r.accountSuspended': { ar: 'حساب موقوف', en: 'Account suspended' },
  'adm.r.reportsOnAccount': { ar: 'بلاغات على الحساب', en: 'reports on this account' },
  'adm.r.type': { ar: 'النوع', en: 'Type' },
  'adm.r.noticeFailed': { ar: 'لم يُرسل إشعار المُبلِّغ', en: 'Reporter notice failed' },
  'adm.r.reporter': { ar: 'المبلّغ', en: 'Reporter' },
  'adm.r.description': { ar: 'الوصف', en: 'Description' },
  'adm.r.show': { ar: 'عرض', en: 'Show' },
  'adm.r.action': { ar: 'إجراء', en: 'Action' },
  'adm.r.confirmDisable': { ar: 'إيقاف الرمز الآن؟ رابطه القصير وصفحته سيعيدان 410.', en: 'Disable this code now? Its short link and page will return 410.' },
  'adm.r.confirmSuspend': { ar: 'إيقاف الحساب؟ تتوقف كل رموزه.', en: 'Suspend this account? All its codes stop working.' },
  'adm.r.disableCode': { ar: 'إيقاف الرمز', en: 'Disable code' },
  'adm.r.severity': { ar: 'درجة المخالفة', en: 'Severity' },
  'adm.r.sevCritical': { ar: 'خطرة', en: 'Critical' },
  'adm.r.sevPolicy': { ar: 'مخالفة سياسة', en: 'Policy' },
  'adm.r.warnOwner': { ar: 'تنبيه بلا إيقاف', en: 'Warn only' },
  'adm.r.warnNote': { ar: 'ملخص الشكوى (يصل المشترك)', en: 'Complaint summary (sent to owner)' },
  'adm.r.disableReason': { ar: 'سبب الإيقاف (يُحفظ ويُذكر للمشترك)', en: 'Reason for the stop (saved and shown to the owner)' },
  'adm.r.enforced': { ar: 'موقوف بقرار', en: 'Stopped by decision' },
  'adm.locked': { ar: 'موقوف بقرار', en: 'Locked by decision' },
  'adm.unlock': { ar: 'رفع الإيقاف', en: 'Lift the stop' },
  'adm.unlockReason': { ar: 'سبب رفع الإيقاف', en: 'Reason for lifting' },
  'adm.unlockConfirm': { ar: 'رفع الإيقاف؟ يعود الرمز للعمل إن كان الحساب نشطاً وضمن حدّ خطته.', en: 'Lift the stop? The code works again if the account is active and within its plan limit.' },
  'dash.enforced': { ar: 'موقوف من الإدارة', en: 'Stopped by operator' },
  'code.enforced': { ar: 'موقوف من الإدارة', en: 'Stopped by operator' },
  'code.enforcedTitle': { ar: 'هذا الرمز موقوف بقرار إداري', en: 'This code is stopped by an operator decision' },
  'code.enforcedBody': { ar: 'لا يمكنك نشره أو تعديله من حسابك. {why}للاستئناف راسل المشغّل من صفحة البلاغات واذكر معرّف الرمز.', en: 'You cannot publish or edit it from your account. {why}To appeal, contact the operator from the report page and quote the code id.' },
  'adm.r.suspendAccount': { ar: 'إيقاف الحساب', en: 'Suspend account' },
  'adm.r.rejectReason': { ar: 'سبب الرفض', en: 'Reason for rejection' },
  'adm.r.reject': { ar: 'رفض', en: 'Reject' },
  'adm.r.status': { ar: 'الحالة', en: 'Status' },
  'adm.r.note': { ar: 'الملاحظة', en: 'Note' },
  'adm.r.noAutoTitle': { ar: 'لا إجراء تلقائي.', en: 'No automatic action.' },
  'adm.r.noAutoBody': { ar: 'البلاغ لا يوقف رمزاً ولا يحجب مضيفاً ولا يوقف حساباً. أنت تقرأ البلاغ والدليل، ثم تختار: إيقاف الرمز، أو إيقاف الحساب، أو الرفض بسبب مكتوب. كل قرار يُسجَّل بالوقت في سجل التدقيق.', en: 'A report does not disable a code, block a host or suspend an account by itself. You read the report and the evidence, then choose: disable the code, suspend the account, or reject with a written reason. Every decision is recorded with its time in the audit log.' },
  'adm.r.exportReports': { ar: 'تصدير سجل البلاغات (CSV)', en: 'Export the reports log (CSV)' },
  'adm.r.exportAudit': { ar: 'تصدير سجل التدقيق (CSV)', en: 'Export the audit log (CSV)' },
  'adm.r.exportWhy': { ar: 'هذا السجل هو دليلك على خطوات ملموسة أمام مزوّد الاستضافة.', en: 'This log is your evidence of concrete steps before your hosting provider.' },
  'adm.r.openHeading': { ar: 'بلاغات مفتوحة', en: 'Open reports' },
  'adm.r.closedHeading': { ar: 'بلاغات مُعالجة', en: 'Handled reports' },
  'adm.r.noOpen': { ar: 'لا بلاغات مفتوحة.', en: 'No open reports.' },
  'adm.r.noClosed': { ar: 'لا بلاغات مُعالجة.', en: 'No handled reports.' },
  'adm.content': { ar: 'المحتوى', en: 'Content' },
  'adm.created': { ar: 'أُنشئ', en: 'Created' },
  'adm.time': { ar: 'الوقت', en: 'Time' },
  'adm.code': { ar: 'الرمز', en: 'Code' },
  'adm.device': { ar: 'الجهاز', en: 'Device' },
  'adm.source': { ar: 'المصدر', en: 'Source' },
  'adm.actor': { ar: 'الفاعل', en: 'Actor' },
  'adm.target': { ar: 'الهدف', en: 'Target' },
  'adm.details': { ar: 'التفاصيل', en: 'Details' },
  'adm.save': { ar: 'حفظ', en: 'Save' },
  'adm.activate': { ar: 'تنشيط', en: 'Activate' },
  'adm.suspend': { ar: 'إيقاف', en: 'Suspend' },
  'adm.search': { ar: 'بحث', en: 'Search' },
  'adm.planFor': { ar: 'خطة {email}', en: 'Plan for {email}' },
  'adm.searchPh': { ar: 'ابحث بالبريد أو الاسم', en: 'Search by email or name' },
  'adm.approve': { ar: 'موافقة', en: 'Approve' },
  'adm.reject': { ar: 'رفض', en: 'Reject' },
  'adm.resetLink': { ar: 'رابط إعادة تعيين', en: 'Reset link' },
  'adm.scansToday': { ar: 'مسحات اليوم', en: 'Scans today' },
  'adm.scansTotal': { ar: 'إجمالي المسحات', en: 'Total scans' },
  'adm.scanTotals': { ar: 'إحصاء المسحات', en: 'Scan totals' },
  'adm.total': { ar: 'الإجمالي', en: 'Total' },
  'adm.recentScans': { ar: 'أحدث المسحات', en: 'Recent scans' },
  'adm.recentUsers': { ar: 'أحدث المستخدمين', en: 'Newest users' },
  'adm.pendingRequests': { ar: 'طلبات ترقية قيد المراجعة', en: 'Upgrade requests under review' },
  'adm.allCodes': { ar: 'كل الرموز ({n})', en: 'All codes ({n})' },
  'adm.usersCount': { ar: 'المستخدمون ({n})', en: 'Users ({n})' },
  'adm.openReports': { ar: 'بلاغات مفتوحة تحتاج مراجعة: {n}', en: 'Open reports needing review: {n}' },
  'adm.openQueue': { ar: 'افتح طابور البلاغات', en: 'Open the report queue' },
  'adm.approveNote': { ar: 'الموافقة تُفعّل الخطة فوراً على حساب المستخدم.', en: 'Approving activates the plan on the account at once.' },
  'adm.outboxNote': { ar: 'لا يوجد مزوّد بريد موصول بهذه النسخة. الرسائل الصادرة مثل روابط إعادة تعيين كلمة المرور تُحفظ هنا، وتستطيع نسخ الرابط وإرساله يدوياً.', en: 'No email provider is connected in this build. Outgoing messages, such as password reset links, are kept here so you can copy the link and send it yourself.' },
  'adm.emptyOutbox': { ar: 'الصندوق فارغ.', en: 'The outbox is empty.' },
  'adm.noResults': { ar: 'لا نتائج.', en: 'No results.' },
  'adm.noCodes': { ar: 'لا رموز.', en: 'No codes.' },
  'adm.noScans': { ar: 'لا مسحات.', en: 'No scans.' },
  'adm.noLogs': { ar: 'لا سجلات.', en: 'No entries.' },
  'adm.noRequests': { ar: 'لا طلبات.', en: 'No requests.' },
  'adm.noPending': { ar: 'لا طلبات قيد المراجعة.', en: 'No requests under review.' },
  'adm.live': { ar: 'منشور', en: 'Live' },
  'adm.paused': { ar: 'موقوف', en: 'Paused' },
  'adm.reviewing': { ar: 'قيد المراجعة', en: 'Under review' },
  'adm.handled': { ar: 'مُعالج', en: 'Handled' },
  'adm.confirmSuspend': { ar: 'إيقاف هذا الحساب؟ ستبقى بياناته لكن رموزه تتوقف عن العمل.', en: 'Suspend this account? Its data stays, but its codes stop working.' },
  'adm.confirmActivate': { ar: 'تنشيط هذا الحساب؟', en: 'Activate this account?' },
  'adm.confirmReset': { ar: 'إنشاء رابط إعادة تعيين كلمة المرور لهذا المستخدم؟', en: 'Create a password reset link for this user?' },
  'pub.enlarge': { ar: 'تكبير الصورة', en: 'Enlarge photo' },
  'pub.menu': { ar: 'كتالوج أصناف', en: 'Items catalogue' },
  'pub.menuTitle': { ar: 'كتالوج أصناف {name}', en: '{name} items catalogue' },
  'pub.call': { ar: 'اتصال', en: 'Call' },
  'pub.email': { ar: 'بريد', en: 'Email' },
  'pub.website': { ar: 'الموقع', en: 'Website' },
  'pub.phone': { ar: 'الهاتف', en: 'Phone' },
  'pub.address': { ar: 'العنوان', en: 'Address' },
  'pub.note': { ar: 'ملاحظة', en: 'Note' },
  'pub.card': { ar: 'بطاقة تعريف', en: 'Digital card' },
  'pub.cardDesc': { ar: 'بطاقة تعريف رقمية', en: 'A digital card' },
  'pub.links': { ar: 'روابط', en: 'Links' },
  'pub.linksDesc': { ar: 'صفحة روابط', en: 'A link page' },
  'pub.noPass': { ar: 'بلا كلمة مرور', en: 'No password' },
  'pub.guestNetwork': { ar: 'شبكة الضيوف', en: 'Guest network' },
  'pub.wifiNote': { ar: 'امسح الرمز بكاميرا الهاتف ليتصل جهازك بالشبكة مباشرة، أو أدخل البيانات يدوياً.', en: 'Scan the code with a phone camera to join the network, or enter the details by hand.' },
  'pub.networkName': { ar: 'اسم الشبكة', en: 'Network name' },
  'bill.waButton': { ar: 'أكمل على واتساب', en: 'Continue on WhatsApp' },
  'bill.photoPurgeWarn': { ar: 'صور رموزك مخفية لأن خطتك لا تتضمن صوراً، وستُمسح في {date} (بعد {days} يوماً). الترقية قبلها تعيدها فوراً وتوقف العدّاد.', en: 'Your item photos are hidden because your plan has no photos. They will be deleted on {date} ({days} days from now). Upgrading before then brings them back and stops the countdown.' },
  'bill.rejectedNotice': { ar: 'طلبك رقم {ref} رُفض في {date}.', en: 'Your request {ref} was declined on {date}.' },
  'bill.rejectedAgain': { ar: 'يمكنك إرسال طلب جديد الآن، أو مراسلتنا على واتساب إن أردت توضيحاً.', en: 'You can send a new request now, or message us on WhatsApp if you want the reason.' },
  'adm.trialStart': { ar: 'تجربة مجانية', en: 'Free trial' },
  'adm.trialDays': { ar: 'أيام التجربة', en: 'Trial days' },
  'adm.trialConfirm': { ar: 'أمنح هذا الحساب تجربة مجانية {days} يوماً؟ التجربة مرة واحدة لكل حساب، وتعود الخطة مجانية تلقائياً عند انتهائها.', en: 'Give this account a {days}-day free trial? One trial per account, and it returns to the free plan automatically when it ends.' },
  'adm.trialUsed': { ar: 'استعمل التجربة', en: 'Trial used' },
  'adm.trialUntil': { ar: 'تجربة حتى {date}', en: 'Trial until {date}' },
  'bill.trialLine': { ar: 'تجربة مجانية حتى {date} ({days} يوماً متبقياً)، ثم تعود الخطة مجانية تلقائياً.', en: 'Free trial until {date} ({days} days left), then the plan returns to free automatically.' },
  'imp.title': { ar: 'استيراد الرموز من ملف', en: 'Import codes from a file' },
  'imp.export': { ar: 'تصدير CSV', en: 'Export CSV' },
  'imp.import': { ar: 'استيراد', en: 'Import' },
  'imp.lead': { ar: 'رموزك الآن {used} من {limit} رمز. الاستيراد ينشئ رموز روابط جديدة دفعة واحدة.', en: 'You have {used} of {limit} codes. Import creates link codes in one go.' },
  'imp.howTitle': { ar: 'كيف يُكتب الملف', en: 'How the file looks' },
  'imp.how': { ar: 'عمودان: الاسم والوجهة. السطر الأول عنوان اختياري، ويمكن إضافة عمود النوع (link). والملف يفتح في Excel بالعربية، وما صدّرته من الموقع يصلح للاستيراد كما هو.', en: 'Two columns: name and destination. The first row is an optional header, and a type column (link) may be added. The file opens in Excel, and what you export from here imports back as is.' },
  'imp.linkOnly': { ar: 'الاستيراد للروابط فقط. الكتالوج والبطاقة وشبكة الواي فاي تحتاج محتوى تفصيلياً، فتُنشأ من صفحة كل نوع، وأي صف من نوع آخر يُتخطّى ويُذكر سببه.', en: 'Import covers links only. Catalogues, cards and Wi-Fi need detailed content, so they are created from their own pages; any other type is skipped with its reason listed.' },
  'imp.paste': { ar: 'الصق محتوى CSV هنا', en: 'Paste CSV content here' },
  'imp.file': { ar: 'أو اختر ملف CSV', en: 'Or choose a CSV file' },
  'imp.submit': { ar: 'استورد', en: 'Import' },
  'imp.done': { ar: 'أُنشئ {created} رمزاً، وتُخطّي {skipped}.', en: 'Created {created} codes, skipped {skipped}.' },
  'imp.reasonLine': { ar: '{count} بسبب: {reason}', en: '{count}: {reason}' },
  'imp.reason.unsupported': { ar: 'نوع غير مدعوم في الاستيراد', en: 'type not supported by import' },
  'imp.reason.badDestination': { ar: 'وجهة غير صالحة (تبدأ بـ http أو https)', en: 'invalid destination (must start with http or https)' },
  'imp.reason.planLimit': { ar: 'بلغت حدّ خطتك', en: 'plan limit reached' },
  'imp.reason.tooMany': { ar: 'تجاوز حدّ 500 صف في المرة', en: 'over the 500-row limit per import' },
  'imp.empty': { ar: 'لم يصل أي محتوى: الصق نص CSV أو اختر ملفاً.', en: 'Nothing arrived: paste CSV text or choose a file.' },
  'imp.backToCodes': { ar: 'عُد إلى رموزك', en: 'Back to your codes' },
  'bill.chosen': { ar: 'اختيارك', en: 'Your choice' },
  'bill.currentBadge': { ar: 'خطتك الحالية', en: 'Your current plan' },
  'bill.chooseFree': { ar: 'اختر المجانية', en: 'Choose Free' },
  'bill.askPlan': { ar: 'اطلب هذه الخطة', en: 'Request this plan' },
  'bill.pendingBadge': { ar: 'قيد المراجعة', en: 'Pending review' },
  'bill.pendingShort': { ar: 'لديك طلب معلّق', en: 'You have a pending request' },
  'bill.cancelRequest': { ar: 'إلغاء الطلب', en: 'Cancel the request' },
  'bill.policy': { ar: 'قاعدة التخفيض: يبقى الأقدم عاملاً، والزائد يُوقف مؤقتاً ولا يُحذف، ولك مهلة {grace} مرة واحدة في السنة.', en: 'Downgrade rule: your oldest codes keep working, any extra codes are paused rather than deleted, and you get one {grace} grace period per year.' },
  'dash.pausedByPlan': { ar: 'موقوف بسبب الخطة', en: 'Paused by plan' },
  'code.pausedByPlan': { ar: 'موقوف بسبب الخطة', en: 'Paused by plan' },
  'bill.waHint': { ar: 'الدفع موقوف حالياً. الزر يفتح واتساب برسالة جاهزة تحمل خطتك وسعرها وبريد حسابك ورقم طلبك.', en: 'Payments are paused. The button opens WhatsApp with a ready message carrying your plan, its price, your account email and your request number.' },
  'pr.chooseThenLogin': { ar: 'سنحفظ اختيارك، وبعد الدخول تكمل الطلب في صفحة حسابك.', en: 'We keep your choice, and after signing in you finish the request on your account page.' },
  'pr.waHint': { ar: 'الدفع موقوف حالياً: نكمل الترقية على واتساب.', en: 'Payments are paused: the upgrade continues on WhatsApp.' },
  'pub.wifiQrAlt': { ar: 'رمز الدخول إلى الشبكة', en: 'Network join code' },
  'pub.wifiQrHint': { ar: 'امسح هذا الرمز من جهاز آخر ليدخل الشبكة مباشرة.', en: 'Scan this code from another device to join the network.' },
  'pub.password': { ar: 'كلمة المرور', en: 'Password' },
  'pub.copy': { ar: 'نسخ', en: 'Copy' },
  'pub.encryption': { ar: 'التشفير', en: 'Encryption' },
  'pub.wifiTitle': { ar: 'شبكة {ssid}', en: '{ssid} network' },
  'pub.wifiDesc': { ar: 'بيانات شبكة الواي فاي', en: 'Wi-Fi network details' },
  'pub.saveContact': { ar: 'حفظ جهة الاتصال', en: 'Save the contact' },
  'pub.sections': { ar: 'أقسام الكتالوج', en: 'Catalogue sections' },
  'pub.emptyMenu': { ar: 'لا أصناف في هذا الكتالوج بعد.', en: 'No items in this catalogue yet.' },
  'pub.vcardDesc': { ar: 'بطاقة جهة اتصال', en: 'A contact card' },
  'pub.contact': { ar: 'جهة اتصال', en: 'Contact' },
  'pub.offlineNote': { ar: 'الرمز نفسه يحتوي البيانات، فيعمل بدون إنترنت.', en: 'The code carries the data itself, so it works offline.' },
  'pub.unavail.rate_limited.title': { ar: 'محاولات كثيرة على هذا الرمز', en: 'Too many attempts on this code' },
  'pub.unavail.rate_limited.body': { ar: 'جرّب بعد ثوانٍ.', en: 'Try again in a few seconds.' },
  'scan.capMailSubject': {
    ar: 'تجاوزت سقف المسحات العادل — رموزك تعمل',
    en: 'You passed your fair scan cap - your codes still work',
  },
  'scan.capMailBody': {
    ar: 'بلغت رموزك سقف المسحات الشهري ({count} مسحة). لم يتوقف شيء: رموزك تعمل، والعدّ مستمر، ولا حاجة لفعل شيء الآن.\n\nلرفع السقف راجع الخطط: {url}\n\nرمز',
    en: 'Your codes passed the monthly scan cap ({count} scans). Nothing stopped: your codes work, counting continues, and you do not need to do anything now.\n\nTo raise the cap see the plans: {url}\n\nRamz',
  },
  'pub.unavail.disabled.title': { ar: 'الرمز غير منشور حالياً', en: 'This code is not published right now' },
  'pub.unavail.plan_limit.title': { ar: 'الرمز موقوف مؤقتاً', en: 'This code is paused for now' },
  'pub.unavail.plan_limit.body': { ar: 'خفّض صاحب الرمز خطته، وهذا الرمز فوق حدّها. بياناته محفوظة ويعود فور الترقية.', en: 'The owner moved to a smaller plan and this code is above its limit. Its data is saved and it returns as soon as they upgrade.' },
  'pub.unavail.disabled.body': { ar: 'أوقف صاحب الرمز نشره. جرّب لاحقاً أو تواصل معه.', en: 'The owner has paused it. Try again later or get in touch with them.' },
  'pub.unavail.enforced.title': { ar: 'أوقف المشغّل هذا الرابط', en: 'The operator stopped this link' },
  'pub.unavail.enforced.body': { ar: 'أوقفه المشغّل بعد بلاغ عن محتواه، فلا يعمل الآن. إن كنت صاحبه وتظن أن الإيقاف خطأ، راسل المشغّل من صفحة البلاغات واذكر معرّف الرمز.', en: 'The operator stopped it after a report about its content, so it does not work now. If you own it and believe the stop is wrong, contact the operator from the report page and quote the code id.' },
  'pub.unavail.suspended.title': { ar: 'الرمز غير متاح', en: 'This code is unavailable' },
  'pub.unavail.suspended.body': { ar: 'الحساب المرتبط بهذا الرمز موقوف. تواصل مع الدعم.', en: 'The account behind this code is suspended. Contact the operator.' },
  'pub.unavail.missing.title': { ar: 'الرمز غير موجود', en: 'This code does not exist' },
  'pub.unavail.missing.body': { ar: 'الرابط الذي فتحته لا يطابق أي رمز. تأكد من الرابط أو امسح الرمز مرة أخرى.', en: 'The link you opened matches no code. Check the link or scan the code again.' },
  'pub.unavail.page_missing.title': { ar: 'الصفحة غير موجودة', en: 'This page does not exist' },
  'pub.unavail.page_missing.body': { ar: 'الرابط الذي فتحته لا يطابق أي صفحة. تأكد من العنوان، أو اطلب الرابط الصحيح ممن أرسله إليك.', en: 'The link you opened matches no page. Check the address, or ask whoever sent it for the right link.' },
  'ed.newCode': { ar: 'رمز جديد', en: 'New code' },
  'ed.chooseType': { ar: 'اختر نوع الرمز.', en: 'Choose the code type.' },
  'ed.chooseLead': { ar: 'كل نوع يُنشئ صفحة مستضافة عندك ورمزاً قابلاً للتنزيل.', en: 'Each type creates a hosted page for you and a code you can download.' },
  'ed.counts': { ar: 'يُحصي المسحات', en: 'Counts scans' },
  'ed.noCounts': { ar: 'لا يُحصي المسحات', en: 'No scan counting' },
  'ed.cardPhoto': { ar: 'صورة الشخص', en: 'Photo' },
  'ed.menuTitle': { ar: 'اسم كتالوج الأصناف', en: 'Catalogue name' },
  'ed.menuTitlePh': { ar: 'مطعم البيت', en: 'The House Restaurant' },
  'ed.subtitle': { ar: 'سطر تعريفي', en: 'One-line description' },
  'ed.subtitlePh': { ar: 'مأكولات يمنية · صنعاء', en: 'Yemeni food · Sanaa' },
  'ed.orderPhone': { ar: 'رقم واتساب للطلب (اختياري)', en: 'Order WhatsApp number (optional)' },
  'ed.orderPhonePh': { ar: '+967773180974', en: '+967773180974' },
  'ed.orderPhoneHint': { ar: 'أرقام وعلامة + فقط، من 8 إلى 15 رقماً. عند تعبئته يظهر زر «اطلب عبر واتساب» أسفل صفحة الكتالوج على الجوال.', en: 'Digits and + only, 8 to 15 digits. When set, an "Order on WhatsApp" bar appears at the bottom of the catalogue on phones.' },
  'ed.orderPhoneMissing': { ar: 'أضف رقم تواصل ليصلك الطلب. بدونه يرسل الزبون الطلب بلا رقم تستقبله عليه.', en: 'Add a contact number so orders can reach you. Without it the customer sends the order with no number for you to receive it on.' },
  'ed.orderPhoneNeedsCountry': { ar: 'رقمك يحتاج مفتاح الدولة ليصل الطلب مباشرة. اكتبه بصيغة دولية مثل 967773180974.', en: 'Your number needs a country code so orders reach you directly. Write it in international form, like 967773180974.' },
  'ed.phoneInvalid': { ar: 'الرقم غير صالح — تحقّق من طوله. الحفظ مسموح، لكن رابط واتساب لن يُبنى على رقم غير صالح.', en: 'That number is not valid — check its length. Saving is allowed, but no WhatsApp link is built for an invalid number.' },
  'ed.phoneCountry': { ar: 'الدولة', en: 'Country' },
  'ed.phoneSearchPh': { ar: 'ابحث: اليمن، Yemen، 967، +967', en: 'Search: Yemen, اليمن, 967, +967' },
  'ed.cartOn': { ar: 'فعّل سلة الطلبات', en: 'Enable the order cart' },
  'ed.cartOnHint': { ar: 'تُضاف الأصناف وتُجمع الفاتورة في متصفح الزبون، بلا حساب ولا حفظ على الخادم.', en: 'Customers pick items and get an invoice in their browser, with no account and nothing stored on the server.' },
  'ed.askCustomer': { ar: 'اطلب اسم الزبون ورقمه في الفاتورة', en: 'Ask for the customer name and number' },
  'ed.askCustomerHint': { ar: 'حقلان اختياريان يظهران داخل السلة.', en: 'Two optional fields inside the cart.' },
  'ed.currency': { ar: 'العملة', en: 'Currency' },
  'ed.fullName': { ar: 'الاسم الكامل', en: 'Full name' },
  'ed.jobTitle': { ar: 'المسمى الوظيفي', en: 'Job title' },
  'ed.jobTitlePh': { ar: 'مدير تطوير', en: 'Product manager' },
  'ed.company': { ar: 'جهة العمل', en: 'Company' },
  'ed.phone': { ar: 'الهاتف', en: 'Phone' },
  'ed.email': { ar: 'البريد الإلكتروني', en: 'Email' },
  'ed.emailShort': { ar: 'البريد', en: 'Email' },
  'ed.website': { ar: 'الموقع', en: 'Website' },
  'ed.pageTitle': { ar: 'اسم الصفحة', en: 'Page name' },
  'ed.ssid': { ar: 'اسم الشبكة (SSID)', en: 'Network name (SSID)' },
  'ed.password': { ar: 'كلمة المرور', en: 'Password' },
  'ed.passwordHint': { ar: 'اتركها فارغة إذا اخترت «بلا كلمة مرور».', en: 'Leave it empty if you choose “no password”.' },
  'ed.encryption': { ar: 'نوع التشفير', en: 'Encryption' },
  'ed.encNone': { ar: 'بلا كلمة مرور', en: 'No password' },
  'ed.encLabel': { ar: 'التشفير', en: 'Encryption' },
  'ed.address': { ar: 'العنوان', en: 'Address' },
  'ed.note': { ar: 'ملاحظة', en: 'Note' },
  'ed.notePh': { ar: 'سطر تعريفي قصير', en: 'A short line' },
  'ed.destination': { ar: 'الوجهة', en: 'Destination' },
  'ed.destinationHint': { ar: 'الرابط الكامل الذي سيُفتح عند مسح الرمز.', en: 'The full address that opens when the code is scanned.' },
  'ed.wifiShort': { ar: 'واي', en: 'Wi' },
  'ed.itemFallback': { ar: 'صنف', en: 'Item' },
  'ed.linkFallback': { ar: 'رابط', en: 'Link' },
  'ed.backTypes': { ar: 'أنواع الرموز', en: 'Code types' },
  'ed.codeShort': { ar: 'الرمز', en: 'The code' },
  'ed.codeName': { ar: 'اسم الرمز', en: 'Code name' },
  'ed.codeNamePh': { ar: 'مثال: منيو الفرع الرئيسي', en: 'For example: main branch menu' },
  'ed.codeNameHint': { ar: 'اسم داخلي يظهر لك فقط في لوحة التحكم.', en: 'An internal name only you see in the dashboard.' },
  'ed.limitReached': { ar: 'وصلت إلى حدّ خطتك: {used} من {limit} رمز. لا يمكن إنشاء رمز جديد قبل الترقية أو حذف رمز قائم.', en: 'You have reached your plan limit: {used} of {limit} codes. Create a new code after upgrading or deleting one.' },
  'ed.limitUpgrade': { ar: 'اطّلع على الخطط', en: 'See the plans' },
  'ed.basics': { ar: 'الأساسيات', en: 'Basics' },
  'ed.sections': { ar: 'الأقسام والأصناف', en: 'Sections and items' },
  'ed.sectionName': { ar: 'اسم القسم', en: 'Section name' },
  'ed.removeSection': { ar: 'حذف القسم', en: 'Remove the section' },
  'ed.addItem': { ar: '+ إضافة صنف', en: '+ Add an item' },
  'ed.addSection': { ar: '+ إضافة قسم', en: '+ Add a section' },
  'ed.itemName': { ar: 'الصنف', en: 'Item' },
  'ed.itemNamePh': { ar: 'اسم الصنف', en: 'Item name' },
  'ed.itemDesc': { ar: 'الوصف', en: 'Description' },
  'ed.itemDescPh': { ar: 'وصف مختصر', en: 'A short description' },
  'ed.itemPrice': { ar: 'السعر', en: 'Price' },
  'ed.itemImage': { ar: 'صورة (رابط)', en: 'Photo (link)' },
  'ed.remove': { ar: 'حذف', en: 'Remove' },
  'ed.photosPaid': { ar: 'الصور في الخطط المدفوعة.', en: 'Photos are on the paid plans.' },
  'ed.upgrade': { ar: 'ترقية الخطة', en: 'Upgrade' },
  'ed.upload': { ar: 'رفع صورة', en: 'Upload a photo' },
  'ed.links': { ar: 'الروابط', en: 'Links' },
  'ed.linkTitlePh': { ar: 'عنوان الرابط', en: 'Link title' },
  'ed.addLink': { ar: '+ إضافة رابط', en: '+ Add a link' },
  'ed.contact': { ar: 'التواصل', en: 'Contact' },
  'ed.network': { ar: 'الشبكة', en: 'Network' },
  'ed.preview': { ar: 'المعاينة', en: 'Preview' },
  'ed.publishedPage': { ar: 'الصفحة المنشورة', en: 'The live page' },
  'ed.beforeCreate': { ar: 'قبل الإنشاء', en: 'Before it exists' },
  'ed.previewAfter': { ar: 'معاينة الصفحة بعد الإنشاء', en: 'The page previews after you create it' },
  'ed.shortAuto': { ar: 'رابط قصير يُنشأ تلقائياً', en: 'A short link is created automatically' },
  'ed.qrAfter': { ar: 'يظهر الرمز بعد الإنشاء', en: 'The code appears after you create it' },
  'ed.emptyMenu': { ar: 'أضف الأقسام والأصناف لتظهر هنا', en: 'Add sections and items to see them here' },
  'ed.emptyLinks': { ar: 'أضف الروابط لتظهر هنا', en: 'Add links to see them here' },
  'ed.emptyContact': { ar: 'أضف بيانات التواصل لتظهر هنا', en: 'Add contact details to see them here' },
  'ed.emptyItems': { ar: 'اكتب اسم الصنف وسعره ليظهرا هنا', en: 'Type an item name and price to see them here' },
  'ed.emptyLinkRow': { ar: 'أضف عنوان رابط ليظهر هنا', en: 'Add a link title to see it here' },
  'ed.emptyContactRow': { ar: 'أضف هاتفاً أو بريداً ليظهر هنا', en: 'Add a phone or an email to see it here' },
  'ed.publishedNow': { ar: 'هذه الصفحة المنشورة الآن. تعديلاتك تظهر بعد الحفظ.', en: 'This is the page as it is live now. Your changes appear after you save.' },
  'ed.tips': { ar: 'قبل أن تنشر', en: 'Before you publish' },
  'ed.tip1': { ar: 'جرّب الرمز بكاميرا الهاتف قبل الطباعة.', en: 'Try the code with a phone camera before printing.' },
  'ed.tip2': { ar: 'عدّل المحتوى لاحقاً دون إعادة طباعة الرمز.', en: 'Change the content later without printing again.' },
  'ed.tip3': { ar: 'اترك مساحة بيضاء حول الرمز عند التصميم.', en: 'Leave white space around the code in your design.' },
  'ed.save': { ar: 'حفظ التعديلات', en: 'Save changes' },
  'ed.create': { ar: 'إنشاء الرمز', en: 'Create the code' },
  'ed.cancel': { ar: 'إلغاء', en: 'Cancel' },
  'ed.openCode': { ar: 'فتح الرمز', en: 'Open the code' },
  'ed.newOfType': { ar: 'رمز {type} جديد', en: 'New {type} code' },
  'ed.editNamed': { ar: 'تعديل {name}', en: 'Edit {name}' },
  'ed.metaDesc': { ar: 'نموذج إنشاء رمز QR.', en: 'The QR code form.' },

  // ---------------- الدخول والتسجيل
  'auth.email': { ar: 'البريد الإلكتروني', en: 'Email' },
  'auth.password': { ar: 'كلمة المرور', en: 'Password' },
  'auth.newPassword': { ar: 'كلمة المرور الجديدة', en: 'New password' },
  'auth.confirmPassword': { ar: 'تأكيد كلمة المرور', en: 'Confirm password' },
  'auth.name': { ar: 'الاسم', en: 'Name' },
  'auth.optional': { ar: 'اختياري', en: 'optional' },
  'auth.pwHint': { ar: '{n} أحرف على الأقل.', en: 'At least {n} characters.' },

  'auth.login.expired': { ar: 'انتهت جلستك. سجّل الدخول من جديد ونعيدك إلى الصفحة التي كنت فيها.', en: 'Your session ended. Sign in again and we will take you back to the page you were on.' },
  'auth.login.title': { ar: 'تسجيل الدخول', en: 'Sign in' },
  'auth.login.sub': { ar: 'أدخل بريدك وكلمة المرور للمتابعة.', en: 'Enter your email and password to continue.' },
  'auth.login.subGoogle': { ar: 'ادخل بحساب جوجل، أو ببريدك وكلمة المرور.', en: 'Continue with Google, or with your email and password.' },
  'auth.login.submit': { ar: 'دخول', en: 'Sign in' },
  'auth.login.forgot': { ar: 'نسيت كلمة المرور؟', en: 'Forgot your password?' },
  'auth.login.noAccount': { ar: 'ليس لديك حساب؟', en: 'No account yet?' },
  'auth.login.create': { ar: 'أنشئ حساباً مجاناً', en: 'Create one free' },
  'auth.login.metaDesc': { ar: 'سجّل الدخول إلى حسابك في رمز لإدارة رموز QR وصفحاتها.', en: 'Sign in to your Ramz account to manage your QR codes and their pages.' },
  'auth.login.sideTitle': { ar: 'رموزك في مكان واحد', en: 'Your codes, all in one place' },
  'auth.login.side1': { ar: 'عدّاد مسحات لكل رمز، وسجل بالوقت والجهاز.', en: 'A scan counter for every code, with the time and device.' },
  'auth.login.side2': { ar: 'عدّل المحتوى بعد الطباعة دون إعادة توليد الرمز.', en: 'Change the content after printing without regenerating the code.' },
  'auth.login.side3': { ar: 'تنزيل PNG و SVG جاهز للطباعة في أي وقت.', en: 'Download print-ready PNG and SVG whenever you like.' },

  'home.ctaClosed': { ar: 'التسجيل مغلق مؤقتاً', en: 'Registration is closed for now' },
  'contact.waAccount': { ar: 'اطلب حساباً على واتساب', en: 'Request an account on WhatsApp' },
  'contact.waMsgAccount': { ar: 'مرحباً، أريد إنشاء حساب على رمز.', en: 'Hi, I would like to create a Ramz account.' },
  'contact.waUpgrade': { ar: 'اطلب الترقية على واتساب', en: 'Request the upgrade on WhatsApp' },
  'contact.waMsgUpgrade': { ar: 'مرحباً، أريد الاشتراك في الخطة الاحترافية على رمز.', en: 'Hi, I would like the Pro plan on Ramz.' },
  'home.ctaClosedHint': { ar: 'لديك حساب؟ سجّل الدخول', en: 'Already have an account? Sign in' },
  'auth.signup.title': { ar: 'إنشاء حساب', en: 'Create your account' },
  'auth.signup.sub': { ar: 'الخطة المجانية تبدأ فوراً، بثلاثة رموز وكل الأنواع.', en: 'The free plan starts right away: three codes, all six types.' },
  'auth.signup.verifyNote': { ar: 'بعد إنشاء الحساب نرسل كوداً من ستة أرقام إلى بريدك لتأكيده.', en: 'After you create the account we send a six-digit code to your email to confirm it.' },
  'auth.signup.noVerifyNote': { ar: 'لا نطلب تأكيد البريد في هذه النسخة: الحساب يعمل بمجرد إنشائه.', en: 'This build does not ask you to confirm your email: the account works as soon as it is created.' },
  'auth.signup.submit': { ar: 'إنشاء الحساب', en: 'Create account' },
  'auth.signup.agree': { ar: 'بإنشائك حساباً فإنك توافق على {terms} و{privacy} و{aup}.', en: 'By creating an account you agree to the {terms}, the {privacy} and the {aup}.' },
  'auth.signup.hasAccount': { ar: 'لديك حساب؟', en: 'Already have an account?' },
  'auth.signup.signin': { ar: 'تسجيل الدخول', en: 'Sign in' },
  'auth.signup.metaDesc': { ar: 'أنشئ حساباً مجانياً في رمز: ثلاثة رموز QR بكل الأنواع الستة، وصفحات مستضافة، وعدّاد مسحات.', en: 'Create a free Ramz account: three QR codes in all six types, hosted pages and scan counting.' },
  'auth.signup.sideTitle': { ar: 'من الفكرة إلى رمز مطبوع في دقائق', en: 'From an idea to a printed code in minutes' },
  'auth.signup.side1': { ar: 'ثلاثة رموز مجاناً بكل الأنواع الستة، بلا بطاقة بنكية.', en: 'Three free codes in all six types, no card needed.' },
  'auth.signup.side2': { ar: 'صفحة مستضافة لكل رمز، تُعدّلها متى شئت.', en: 'A hosted page for every code, editable whenever you like.' },
  'auth.signup.side3': { ar: 'عدّاد مسحات يبدأ من أول مسحة.', en: 'A scan counter that starts at the first scan.' },

  'auth.forgot.title': { ar: 'نسيت كلمة المرور', en: 'Reset your password' },
  'auth.forgot.sub': { ar: 'أدخل بريدك، وسيُنشأ رابط إعادة تعيين صالح لمدة ساعة.', en: 'Enter your email and we create a reset link that lasts an hour.' },
  'auth.forgot.submit': { ar: 'أرسل رابط إعادة التعيين', en: 'Send the reset link' },
  'auth.forgot.back': { ar: 'العودة لتسجيل الدخول', en: 'Back to sign in' },
  'auth.forgot.metaDesc': { ar: 'إعادة تعيين كلمة المرور في رمز.', en: 'Reset your Ramz password.' },
  'auth.forgot.sideTitle': { ar: 'رابط واحد، وصلاحية محدودة', en: 'One link, a short window' },
  'auth.forgot.side1': { ar: 'الرابط صالح ساعة واحدة ثم ينتهي.', en: 'The link works for one hour, then expires.' },
  'auth.forgot.side2': { ar: 'إن لم يكن البريد مسجّلاً، لا نكشف ذلك في الصفحة.', en: 'If the address is not registered, the page does not reveal it.' },

  'auth.forgot.mailOff': { ar: 'إرسال البريد غير موصول في هذه النسخة، فلن يصل رابط تلقائي. اطلب من المشغّل رابط إعادة تعيين، أو راسل {email}', en: 'Email sending is not connected in this build, so no link arrives on its own. Ask the operator for a reset link, or write to {email}' },
  'auth.forgot.subNoMail': { ar: 'أدخل بريدك، ويُنشأ رابط إعادة تعيين يرسله المشغّل إليك.', en: 'Enter your email and a reset link is created for the operator to send you.' },
  'auth.reset.title': { ar: 'كلمة مرور جديدة', en: 'Choose a new password' },
  'auth.reset.sub': { ar: 'اختر كلمة مرور قوية لم تستخدمها في مكان آخر.', en: 'Pick a strong password you have not used anywhere else.' },
  'auth.reset.submit': { ar: 'حفظ كلمة المرور', en: 'Save the password' },
  'auth.reset.metaDesc': { ar: 'تعيين كلمة مرور جديدة.', en: 'Set a new password.' },

  'auth.verify.title': { ar: 'تأكيد بريدك', en: 'Confirm your email' },
  'auth.verify.sub': { ar: 'أرسلنا كوداً من ستة أرقام إلى بريدك. أدخله لإكمال الحساب.', en: 'We sent a six-digit code to your email. Enter it to finish setting up the account.' },
  'auth.verify.codeLabel': { ar: 'الكود المكوّن من ستة أرقام', en: 'The six-digit code' },
  'auth.verify.hint': { ar: 'وصل الكود في رسالة إلى {email}، وصلاحيته عشر دقائق.', en: 'The code went to {email} and expires in ten minutes.' },
  'auth.verify.submit': { ar: 'تأكيد البريد', en: 'Confirm the email' },
  'auth.verify.resend': { ar: 'أرسل كوداً جديداً', en: 'Send a new code' },
  'auth.verify.resendHint': { ar: 'لا يمكن طلب كود جديد قبل {n} ثانية من الكود السابق، وبحد خمس رسائل في الساعة.', en: 'You can ask for another code {n} seconds after the last one, up to five messages an hour.' },
  'auth.verify.switch': { ar: 'الخروج واستخدام حساب آخر', en: 'Sign out and use another account' },
  'auth.verify.metaTitle': { ar: 'تأكيد البريد', en: 'Confirm your email' },
  'auth.verify.metaDesc': { ar: 'أدخل كود التحقق لإكمال إنشاء حسابك في رمز.', en: 'Enter the verification code to finish creating your Ramz account.' },
  'auth.verify.infoSent': { ar: 'أرسلنا كوداً جديداً إلى بريدك.', en: 'We sent a new code to your email.' },

  'auth.mailOff.title': { ar: 'البريد غير موصول بهذه النسخة', en: 'Email is not connected in this build' },
  'auth.mailOff.body': { ar: 'لا يوجد مزوّد بريد مُعدّ على هذا الموقع، فلا يمكن إرسال كود تحقق إلى {email} الآن.', en: 'No email provider is set up on this site, so a verification code cannot be sent to {email} right now.' },
  'auth.mailOff.note': { ar: 'الحساب يعمل، ويمكنك استخدامه. التحقق بالبريد يُطلب تلقائياً بعد ربط مزوّد بريد.', en: 'The account works and you can use it. Email verification starts being required once an email provider is connected.' },
  'auth.mailOff.cta': { ar: 'متابعة إلى لوحتي', en: 'Go to my dashboard' },
  'auth.mailOff.metaDesc': { ar: 'التحقق بالبريد غير متاح في هذه النسخة.', en: 'Email verification is not available in this build.' },

  'auth.googleOff.title': { ar: 'دخول جوجل غير مُفعّل بعد', en: 'Google sign-in is not switched on yet' },
  'auth.googleOff.body': { ar: 'هذه النسخة لا تحمل معرّف عميل جوجل، فلا يمكن بدء الدخول بجوجل.', en: 'This build has no Google client id, so Google sign-in cannot start.' },
  'auth.googleOff.note': { ar: 'الدخول بالبريد وكلمة المرور يعمل كما هو.', en: 'Signing in with email and password works as before.' },
  'auth.googleOff.cta': { ar: 'الدخول بالبريد', en: 'Sign in with email' },
  'auth.googleOff.metaDesc': { ar: 'دخول جوجل غير مُعدّ في هذه النسخة.', en: 'Google sign-in is not set up in this build.' },

  'auth.googleFail.title': { ar: 'لم يكتمل الدخول بجوجل', en: 'Google sign-in did not finish' },
  'auth.googleFail.back': { ar: 'العودة لتسجيل الدخول', en: 'Back to sign in' },
  'auth.googleFail.metaDesc': { ar: 'تعذر إكمال الدخول بجوجل.', en: 'Google sign-in could not be completed.' },
  'auth.googleFail.state_invalid': { ar: 'انتهت صلاحية محاولة الدخول أو أنها لا تخصّ هذا المتصفح. ابدأ من جديد.', en: 'The sign-in attempt expired or belongs to another browser. Start again.' },
  'auth.googleFail.exchange_failed': { ar: 'تعذر إكمال الدخول مع جوجل. أعد المحاولة.', en: 'Google sign-in could not be completed. Try again.' },
  'auth.googleFail.identity_invalid': { ar: 'تعذر التحقق من هوية جوجل. أعد المحاولة.', en: 'Google could not be verified. Try again.' },
  'auth.googleFail.email_unverified': { ar: 'بريد حساب جوجل غير مُتحقَّق منه، فلا يمكن استخدامه هنا.', en: 'That Google account has an unverified email, so it cannot be used here.' },
  'auth.googleFail.linked_elsewhere': { ar: 'هذا البريد مرتبط بحساب جوجل آخر. سجّل الدخول بالطريقة السابقة.', en: 'That email is linked to another Google account. Sign in the way you did before.' },
  'auth.googleFail.suspended': { ar: 'هذا الحساب موقوف. تواصل مع الإدارة.', en: 'This account is suspended. Contact the operator.' },
  'auth.googleFail.not_configured': { ar: 'دخول جوجل غير مُفعّل في هذه النسخة.', en: 'Google sign-in is not enabled in this build.' },
  'auth.googleFail.cancelled': { ar: 'أُلغيت محاولة الدخول بجوجل.', en: 'The Google sign-in attempt was cancelled.' },
  'auth.googleFail.default': { ar: 'تعذر إكمال الدخول بجوجل. أعد المحاولة.', en: 'Google sign-in could not be completed. Try again.' },

  'auth.google.existingOnly': { ar: 'دخول جوجل هنا للحسابات القائمة فقط، والتسجيل مغلق حالياً.', en: 'Google sign-in here is for existing accounts only; registration is currently closed.' },
  'auth.google.login': { ar: 'الدخول بحساب جوجل', en: 'Continue with Google' },
  'auth.google.signup': { ar: 'التسجيل بحساب جوجل', en: 'Sign up with Google' },
  'auth.google.or': { ar: 'أو بالبريد وكلمة المرور', en: 'or with your email and password' },

  'verify.err.invalid_code': { ar: 'أدخل ستة أرقام.', en: 'Enter six digits.' },
  'verify.err.wrong_code': { ar: 'الكود غير صحيح. راجع الأرقام وأعد المحاولة.', en: 'That code is not right. Check the digits and try again.' },
  'verify.err.expired': { ar: 'انتهت صلاحية الكود. اطلب كوداً جديداً.', en: 'The code has expired. Ask for a new one.' },
  'verify.err.too_many_attempts': { ar: 'محاولات كثيرة على هذا الكود، فأُبطل. اطلب كوداً جديداً.', en: 'Too many attempts on this code, so it was cancelled. Ask for a new one.' },
  'verify.err.no_code': { ar: 'لا يوجد كود فعّال لهذا الحساب. اطلب كوداً جديداً.', en: 'There is no active code for this account. Ask for a new one.' },
  'verify.err.rate_limited': { ar: 'محاولات كثيرة في وقت قصير. انتظر ربع ساعة ثم أعد المحاولة.', en: 'Too many attempts in a short time. Wait fifteen minutes and try again.' },
  'verify.err.cooldown': { ar: 'انتظر دقيقة قبل طلب كود جديد.', en: 'Wait a minute before asking for another code.' },
  'verify.err.email_limit': { ar: 'تجاوزت عدد الرسائل المسموح لهذا البريد في الساعة. حاول بعد قليل.', en: 'This address has had its messages for the hour. Try again shortly.' },
  'verify.err.ip_limit': { ar: 'تجاوزت عدد الرسائل المسموح من شبكتك في الساعة. حاول بعد قليل.', en: 'Your network has had its messages for the hour. Try again shortly.' },
  'verify.err.send_failed': { ar: 'تعذر إرسال البريد الآن. حاول بعد قليل.', en: 'The email could not be sent just now. Try again shortly.' },
  'verify.err.mail_not_configured': { ar: 'البريد غير موصول بهذه النسخة، فلا يمكن إرسال كود.', en: 'Email is not connected in this build, so no code can be sent.' },
  'verify.err.suspended': { ar: 'هذا الحساب موقوف. تواصل مع الإدارة.', en: 'This account is suspended. Contact the operator.' },
  'verify.err.no_session': { ar: 'انتهت جلستك. سجّل الدخول من جديد.', en: 'Your session ended. Sign in again.' },
  'verify.err.default': { ar: 'تعذر إكمال التحقق. أعد المحاولة.', en: 'Verification could not be completed. Try again.' },
  // ---------------- الهيكل العام
  'hosted.footer.label': { ar: 'صُنع على رمز', en: 'Made with Ramz' },
  'hosted.footer.made': { ar: 'صُنع على رمز', en: 'Made with Ramz' },
  'hosted.footer.report': { ar: 'أبلغ عن هذه الصفحة', en: 'Report this page' },
  'brand.name': { ar: 'رمز', en: 'Ramz' },
  'site.tagline': { ar: 'رموز QR ديناميكية وصفحات مستضافة', en: 'Dynamic QR codes and hosted pages' },
  'site.description': {
    ar: 'رمز منصة رموز QR ديناميكية: روابط، قوائم طعام للمطاعم، بطاقات تعريف، صفحات روابط، شبكات واي فاي، وملفات جهات اتصال. أنشئ الرمز، وانشر صفحته، وتابع كل مسحة.',
    en: 'Ramz is a dynamic QR platform: links, items catalogues, digital cards, link pages, guest Wi-Fi and contact files. Create a code, publish its page, and watch every scan.',
  },
  'nav.types': { ar: 'الأنواع', en: 'Code types' },
  'nav.features': { ar: 'المزايا', en: 'Features' },
  'nav.pricing': { ar: 'الأسعار', en: 'Pricing' },
  'nav.faq': { ar: 'الأسئلة', en: 'FAQ' },
  'nav.dashboard': { ar: 'لوحتي', en: 'Dashboard' },
  'nav.plan': { ar: 'الخطة', en: 'Plan' },
  'nav.account': { ar: 'الحساب', en: 'Account' },
  'nav.admin': { ar: 'الإدارة', en: 'Admin' },
  'nav.logout': { ar: 'خروج', en: 'Sign out' },
  'nav.login': { ar: 'دخول', en: 'Sign in' },
  'nav.start': { ar: 'ابدأ مجاناً', en: 'Start free' },
  'nav.newCode': { ar: 'رمز جديد', en: 'New code' },
  'nav.home': { ar: 'رمز، الصفحة الرئيسية', en: 'Ramz, home' },
  'nav.menu': { ar: 'القائمة', en: 'Menu' },
  'nav.main': { ar: 'التنقل الرئيسي', en: 'Main navigation' },
  'a11y.skip': { ar: 'تخطَّ إلى المحتوى', en: 'Skip to content' },
  'nav.language': { ar: 'اللغة', en: 'Language' },
  'lang.switch': { ar: 'English', en: 'العربية' },
  'lang.switchLabel': { ar: 'عرض الموقع بالإنجليزية', en: 'View the site in Arabic' },
  'skip.link': { ar: 'تخطَّ إلى المحتوى', en: 'Skip to content' },

  // ---------------- التذييل
  'footer.productLine': {
    ar: 'رموز QR ديناميكية وصفحات مستضافة، بالعربية ومن اليمين إلى اليسار. اطبع الرمز مرة، وعدّل ما يقود إليه في أي وقت.',
    en: 'Dynamic QR codes with hosted pages. Print the code once, change where it points whenever you like.',
  },
  'footer.product': { ar: 'المنتج', en: 'Product' },
  'footer.account': { ar: 'الحساب', en: 'Account' },
  'footer.legal': { ar: 'قانوني', en: 'Legal' },
  'footer.types': { ar: 'الأنواع الستة', en: 'The six types' },
  'footer.how': { ar: 'كيف يعمل', en: 'How it works' },
  'footer.faq': { ar: 'الأسئلة الشائعة', en: 'FAQ' },
  'footer.signup': { ar: 'حساب جديد', en: 'Create account' },
  'footer.login': { ar: 'تسجيل الدخول', en: 'Sign in' },
  'footer.forgot': { ar: 'نسيت كلمة المرور', en: 'Forgot password' },
  'footer.terms': { ar: 'شروط الاستخدام', en: 'Terms of use' },
  'footer.privacy': { ar: 'سياسة الخصوصية', en: 'Privacy policy' },
  'footer.aup': { ar: 'الاستخدام المقبول', en: 'Acceptable use' },
  'footer.abuse': { ar: 'الإبلاغ عن إساءة', en: 'Report abuse' },
  'footer.rights': { ar: '© {year} {site}. جميع الحقوق محفوظة.', en: '© {year} {site}. All rights reserved.' },
  'footer.langLabel': { ar: 'العربية', en: 'English' },

  // ---------------- الرسائل العامة
  'flash.welcome': { ar: 'تم إنشاء حسابك. ابدأ بأول رمز لك.', en: 'Your account is ready. Start with your first code.' },
  'flash.login_ok': { ar: 'تم تسجيل الدخول.', en: 'Signed in.' },
  'flash.logged_out': { ar: 'تم تسجيل الخروج.', en: 'Signed out.' },
  'flash.code_created': { ar: 'تم إنشاء الرمز.', en: 'Code created.' },
  'flash.code_updated': { ar: 'تم تحديث الرمز.', en: 'Code updated.' },
  'flash.code_deleted': { ar: 'تم حذف الرمز.', en: 'Code deleted.' },
  'flash.code_enabled': { ar: 'الرمز منشور الآن.', en: 'The code is live again.' },
  'flash.code_disabled': { ar: 'تم إيقاف نشر الرمز.', en: 'The code is paused.' },
  'flash.profile_saved': { ar: 'تم حفظ بيانات الحساب.', en: 'Account details saved.' },
  'flash.password_changed': { ar: 'تم تغيير كلمة المرور، وأُغلقت الجلسات الأخرى.', en: 'Password changed. Other sessions were signed out.' },
  'flash.reset_sent': { ar: 'إذا كان البريد مسجّلاً فسيصل رابط إعادة التعيين. الرابط صالح ساعة واحدة.', en: 'If that email is registered, a reset link is on its way. It is valid for one hour.' },
  'flash.reset_done': { ar: 'تم تعيين كلمة المرور. سجّل الدخول من جديد.', en: 'Password set. Please sign in again.' },
  'flash.plan_requested': { ar: 'تم إرسال طلب الترقية. سيُفعَّل بعد المراجعة.', en: 'Upgrade requested. It activates after review.' },
  'flash.admin_plan_set': { ar: 'تم تحديث خطة المستخدم.', en: 'User plan updated.' },
  'flash.admin_user_suspended': { ar: 'تم إيقاف الحساب، ورموزه توقفت.', en: 'Account suspended. Its codes stopped working.' },
  'flash.admin_user_activated': { ar: 'تم تنشيط الحساب.', en: 'Account reactivated.' },
  'flash.unknown_action': { ar: 'إجراء غير معروف: لم يتغيّر شيء.', en: 'Unknown action: nothing changed.' },
  'flash.confirm_mismatch': { ar: 'التأكيد لا يطابق بريد الحساب: لم يتغيّر شيء.', en: 'The confirmation does not match the account email: nothing changed.' },
  'flash.admin_request_approved': { ar: 'تمت الموافقة وتفعيل الخطة.', en: 'Request approved and plan activated.' },
  'flash.admin_request_rejected': { ar: 'تم رفض الطلب.', en: 'Request rejected.' },
  'flash.admin_password_reset': { ar: 'أُنشئ رابط إعادة تعيين. تجده في صندوق البريد.', en: 'A reset link was created. It is in the mail outbox.' },
  'flash.setup_done': { ar: 'تم إنشاء حساب الإدارة. سجّل الدخول.', en: 'Admin account created. Please sign in.' },
  'flash.email_verified': { ar: 'تم تأكيد بريدك. الحساب مكتمل الآن.', en: 'Email confirmed. Your account is complete.' },
  'flash.code_sent': { ar: 'أرسلنا كوداً جديداً إلى بريدك.', en: 'We sent a new code to your email.' },
  'flash.google_ok': { ar: 'تم الدخول بحساب جوجل.', en: 'Signed in with Google.' },
  'adm.r.ticketsHeading': { ar: 'تذاكر الدعم', en: 'Support tickets' },
  'adm.r.noTickets': { ar: 'لا تذاكر.', en: 'No tickets.' },
  'adm.r.ticketOpen': { ar: 'قيد المراجعة', en: 'Open' },
  'adm.r.ticketAnswered': { ar: 'مُجاب', en: 'Answered' },
  'adm.r.ticketReply': { ar: 'الرد', en: 'Reply' },
  'adm.r.ticketReplyPh': { ar: 'نص الرد (يُرسل بالبريد)', en: 'Reply text (emailed)' },
  'adm.r.ticketSend': { ar: 'أرسل الرد', en: 'Send reply' },
  'adm.r.ticketClose': { ar: 'وأغلق التذكرة', en: 'and close it' },
  'adm.accountPage': { ar: 'صفحة الحساب', en: 'Account page' },
  'adm.users': { ar: 'المستخدمون', en: 'Users' },
  'adm.codesCount': { ar: '{n} رمزاً', en: '{n} codes' },
  'adm.active': { ar: 'منشور', en: 'Published' },
  'adm.paused': { ar: 'موقوف', en: 'Paused' },
  'adm.suspendTitle': { ar: 'إيقاف الحساب', en: 'Suspend the account' },
  'adm.suspendWhy': { ar: 'إيقاف الحساب يعطّل كل رموزه فوراً ويبقى محفوظاً. اكتب بريد الحساب نفسه للتأكيد؛ لا يكفي زر.', en: 'Suspending disables every code at once and keeps the data. Type the account email to confirm; a single click is not enough.' },
  'adm.suspendConfirm': { ar: 'اكتب بريد الحساب للتأكيد', en: 'Type the account email to confirm' },
  'adm.r.appealsHeading': { ar: 'التظلّمات', en: 'Appeals' },
  'adm.r.noAppeals': { ar: 'لا تظلّمات.', en: 'No appeals.' },
  'adm.r.appealOpen': { ar: 'قيد المراجعة', en: 'Open' },
  'adm.r.appealAccepted': { ar: 'مقبول', en: 'Accepted' },
  'adm.r.appealRejected': { ar: 'مرفوض', en: 'Rejected' },
  'adm.r.appealAccept': { ar: 'قبول وإعادة النظر', en: 'Accept' },
  'adm.r.appealReject': { ar: 'رفض التظلّم', en: 'Reject' },
  'adm.r.appealHint': { ar: 'القبول يمر بالشروط الأربعة: إن سقط شرط بقي الرمز موقوفاً وأُبلغ المشترك بالسبب.', en: 'Accepting re-checks the four conditions: if one fails the code stays paused and the subscriber is told why.' },
  'adm.r.decision': { ar: 'القرار', en: 'Decision' },
  'adm.r.decPolicy': { ar: 'مخالفة سياسة → يوقف الرمز', en: 'Policy breach -> pause the code' },
  'adm.r.decCritical': { ar: 'خطر مؤكد → يوقف الرمز نهائياً', en: 'Confirmed danger -> pause the code for good' },
  'adm.r.decCommercial': { ar: 'شكوى تجارية → إشعار بلا إيقاف', en: 'Commercial complaint -> warn only' },
  'adm.r.decUnfounded': { ar: 'بلاغ كيدي → رفض البلاغ', en: 'Bad-faith report -> dismiss it' },
  'adm.r.decideHint': { ar: 'الإيقاف نهائي ولا يرفعه المشترك. الإشعار لا يوقف شيئاً.', en: 'A pause is final and the subscriber cannot lift it. A warning changes nothing.' },
  'adm.r.decisionNote': { ar: 'سبب القرار (مطلوب للرفض)', en: 'Reason (required to dismiss)' },
  'adm.r.runDecision': { ar: 'تنفيذ القرار', en: 'Run decision' },
  'flash.report_actioned': { ar: 'تم إيقاف الرمز بعد البلاغ.', en: 'The code was paused after the report.' },
  'flash.report_dismissed': { ar: 'تم رفض البلاغ.', en: 'Report dismissed.' },
  'flash.block_added': { ar: 'أُضيف النمط إلى قائمة الحجب.', en: 'Pattern added to the blocklist.' },
  'flash.block_removed': { ar: 'رُفع الحجب عن النمط.', en: 'Pattern removed from the blocklist.' },

  'err.invalid_credentials': { ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', en: 'That email or password is not correct.' },
  'err.invalid_email': { ar: 'صيغة البريد الإلكتروني غير صحيحة.', en: 'That email address is not valid.' },
  'err.email_taken': { ar: 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول.', en: 'That email is already registered. Try signing in.' },
  'err.email_rate_limited': { ar: 'محاولات كثيرة على هذا البريد. انتظر ساعة ثم جرّب مرة أخرى.', en: 'Too many attempts on this email. Wait an hour and try again.' },
  'err.weak_password': { ar: 'كلمة المرور قصيرة: 8 أحرف على الأقل.', en: 'Password is too short: at least 8 characters.' },
  'err.password_mismatch': { ar: 'كلمتا المرور غير متطابقتين.', en: 'The two passwords do not match.' },
  'err.limit': { ar: 'وصلت إلى حد خطتك. احذف رمزاً أو اطلب الترقية.', en: 'You reached your plan limit. Delete a code or request an upgrade.' },
  'err.not_found': { ar: 'العنصر المطلوب غير موجود.', en: 'That item does not exist.' },
  'err.invalid_token': { ar: 'الرابط غير صالح أو منتهي الصلاحية.', en: 'That link is invalid or has expired.' },
  'err.suspended': { ar: 'هذا الحساب موقوف. تواصل مع الإدارة.', en: 'This account is suspended. Contact support.' },
  'err.rate_limited': { ar: 'محاولات كثيرة في وقت قصير. انتظر قليلاً ثم أعد المحاولة.', en: 'Too many attempts in a short time. Wait a moment and try again.' },
  'err.same_password': { ar: 'كلمة المرور الجديدة مطابقة للحالية.', en: 'The new password is the same as the current one.' },
  'err.bad_request': { ar: 'الطلب غير مكتمل.', en: 'The request is incomplete.' },
  'err.setup_closed': { ar: 'الإعداد تم بالفعل. سجّل الدخول.', en: 'Setup is already done. Please sign in.' },
  'err.verify_required': { ar: 'أكّد بريدك أولاً لإكمال الحساب.', en: 'Confirm your email first to finish setting up.' },
  'err.google_unavailable': { ar: 'دخول جوجل غير مُفعّل في هذه النسخة.', en: 'Google sign-in is not enabled in this version.' },
  'err.google_cancelled': { ar: 'أُلغيت محاولة الدخول بجوجل.', en: 'Google sign-in was cancelled.' },
  'err.report_note_required': { ar: 'رفض البلاغ يحتاج سبباً مكتوباً.', en: 'Dismissing a report needs a written reason.' },
  'err.block_invalid': { ar: 'النمط غير صالح: المضيف يحتاج نقطة على الأقل، وبداية العنوان تبدأ بـ http.', en: 'Invalid pattern: a host needs at least one dot, and a URL prefix starts with http.' },

  // ---------------- صفحات الخطأ
  'error.400': { ar: 'الطلب غير مكتمل أو غير صالح.', en: 'The request is incomplete or invalid.' },
  'error.403': { ar: 'انتهت صلاحية النموذج أو أن الطلب غير مصرّح به. أعد تحميل الصفحة وحاول مرة أخرى.', en: 'The form expired or the request is not allowed. Reload the page and try again.' },
  'error.404': { ar: 'الرابط الذي فتحته غير موجود. ربما حُذف الرمز أو تغيّر عنوانه.', en: 'That page does not exist. The code may have been deleted or renamed.' },
  'error.405': { ar: 'هذه الطريقة غير مدعومة على هذا الرابط.', en: 'That method is not allowed here.' },
  'error.413': { ar: 'الطلب كبير جداً.', en: 'That request is too large.' },
  'error.429': { ar: 'محاولات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.', en: 'Too many attempts. Wait a minute and try again.' },
  'error.500': { ar: 'حدث خطأ غير متوقع. إعادة المحاولة قد تنجح.', en: 'Something went wrong. Trying again may work.' },
  'error.fallback': { ar: 'حدث خطأ.', en: 'Something went wrong.' },
  'error.home': { ar: 'العودة للرئيسية', en: 'Back to home' },
  'error.404.title': { ar: 'الصفحة غير موجودة', en: 'Page not found' },
  'error.403.title': { ar: 'غير مصرّح', en: 'Not allowed' },
  'error.500.title': { ar: 'خطأ في الخدمة', en: 'Server error' },
};


// ---------------- الأنواع الستة
Object.assign(CATALOG, {
  'type.link.name': { ar: 'رابط', en: 'Link' },
  'type.link.blurb': { ar: 'رابط واحد يفتح مباشرة عند المسح.', en: 'One link that opens the moment it is scanned.' },
  'type.menu.name': { ar: 'كتالوج أصناف', en: 'Items catalogue' },
  'type.menu.blurb': { ar: 'كتالوج أصناف بأقسام وأسعار وصور، تُستضاف عندك.', en: 'An items catalogue with sections, prices and photos, hosted for you.' },
  'type.card.name': { ar: 'بطاقة تعريف', en: 'Digital card' },
  'type.card.blurb': { ar: 'بطاقة أعمال رقمية: اتصال وبريد وروابط بضغطة.', en: 'A digital business card: call, email and links in one tap.' },
  'type.links.name': { ar: 'صفحة روابط', en: 'Link page' },
  'type.links.blurb': { ar: 'صفحة روابط متعددة، للمتجر أو صانع المحتوى.', en: 'A page of links for a shop or a creator.' },
  'type.wifi.name': { ar: 'شبكة واي فاي', en: 'Guest Wi-Fi' },
  'type.wifi.blurb': { ar: 'يدخل الضيف على الشبكة بمسح واحد، بلا كتابة كلمة مرور.', en: 'Guests join the network with one scan, no password typing.' },
  'type.vcard.name': { ar: 'بطاقة جهة اتصال', en: 'Contact card' },
  'type.vcard.blurb': { ar: 'ملف جهة اتصال يُضاف إلى هاتف من يمسح الرمز.', en: 'A contact file that lands in the scanner phone.' },
  'type.counts': { ar: 'يُحصي المسحات', en: 'Tracks scans' },
  'type.noCounts': { ar: 'لا يُحصي المسحات', en: 'No scan tracking' },

  'home.eyebrow': { ar: 'منصة رموز QR عربية', en: 'The QR platform, built in Arabic first' },
  'home.title': { ar: 'رمز QR واحد، وستة أشياء يستطيع أن يكونها', en: 'One QR code, six things it can be' },
  'home.lead': {
    ar: 'أنشئ رمزاً واحداً واختر ما يفعله: رابط، كتالوج أصناف، بطاقة تعريف، صفحة روابط، شبكة واي فاي، أو جهة اتصال. اطبعه مرة، وعدّل ما يقود إليه في أي وقت.',
    en: 'Create one code and decide what it does: a link, an items catalogue, a digital card, a page of links, guest Wi-Fi, or a contact card. Print it once, change where it points any time.',
  },
  'home.ctaStart': { ar: 'ابدأ مجاناً', en: 'Start free' },
  'home.ctaPricing': { ar: 'شوف الأسعار', en: 'See pricing' },
  'home.trust1': { ar: '{count} رموز مجاناً', en: '{count} codes free' },
  'home.trust2': { ar: 'بلا بطاقة بنكية', en: 'No card needed' },
  'home.trust3': { ar: 'تنزيل PNG و SVG', en: 'PNG and SVG downloads' },
  'home.showcase.slug': { ar: 'ramz.page/r/demomenu', en: 'ramz.page/r/demomenu' },
  'home.showcase.code': { ar: 'منيو الفرع الرئيسي', en: 'Main branch menu' },
  'home.showcase.published': { ar: 'منشور', en: 'Live' },
  'home.showcase.scans': { ar: 'مسحة', en: 'scans' },
  'home.showcase.week': { ar: 'هذا الأسبوع', en: 'this week' },
  'home.showcase.sections': { ar: 'أقسام', en: 'sections' },
  'home.showcase.hint': { ar: 'امسح الرمز بكاميرا هاتفك، يفتح صفحة القائمة', en: 'Scan it with your phone camera and the menu opens' },
  'home.trust.types': { ar: 'ستة أنواع', en: 'Six code types' },
  'home.trust.typesSub': { ar: 'بنموذج واحد وسياسة نشر واحدة', en: 'One form, one publishing model' },
  'home.trust.hosted': { ar: 'صفحة مستضافة لكل رمز', en: 'A hosted page per code' },
  'home.trust.hostedSub': { ar: 'تُفتح في المتصفح بلا تطبيق', en: 'Opens in the browser, no app' },
  'home.trust.scans': { ar: 'عدّاد مسحات', en: 'Scan counting' },
  'home.trust.scansSub': { ar: 'الوقت والجهاز والمصدر لكل مسحة', en: 'Time, device and source for every scan' },
  'home.trust.export': { ar: 'PNG و SVG', en: 'PNG and SVG' },
  'home.trust.exportSub': { ar: 'للشاشات والطباعة بلا فقدان جودة', en: 'For screens and print, no quality loss' },
  'home.types.kicker': { ar: 'الأنواع', en: 'Code types' },
  'home.types.title': { ar: 'ستة أنواع، منصة واحدة', en: 'Six types, one platform' },
  'home.types.sub': { ar: 'كل نوع يُنشئ صفحة مستضافة عندك ورمزاً قابلاً للتنزيل. نفس القشرة: إنشاء، نشر، تنزيل، عدّاد.', en: 'Every type creates a hosted page and a downloadable code. The same shell: create, publish, download, count.' },
  'home.how.kicker': { ar: 'الطريقة', en: 'The flow' },
  'home.how.title': { ar: 'كيف يعمل', en: 'How it works' },
  'home.how.sub': { ar: 'ثلاث خطوات، بلا مبرمج وبلا تطبيق.', en: 'Three steps, no developer, no app.' },
  'home.how.s1t': { ar: 'أنشئ حساباً', en: 'Create an account' },
  'home.how.s1d': { ar: 'بريد وكلمة مرور فقط. الخطة المجانية تبدأ فوراً.', en: 'An email and a password. The free plan starts immediately.' },
  'home.how.s2t': { ar: 'اختر النوع واملأ المحتوى', en: 'Pick a type and fill it in' },
  'home.how.s2d': { ar: 'كتالوج أصناف، بطاقة تعريف، روابط، شبكة واي فاي، أو جهة اتصال.', en: 'An items catalogue, a card, links, guest Wi-Fi, or a contact card.' },
  'home.how.s3t': { ar: 'نزّل واطبع', en: 'Download and print' },
  'home.how.s3d': { ar: 'PNG للشاشات أو SVG للطباعة، وتعدّل المحتوى لاحقاً دون إعادة طباعة.', en: 'PNG for screens or SVG for print. Edit the content later without reprinting.' },
  'home.features.kicker': { ar: 'المزايا', en: 'Features' },
  'home.features.title': { ar: 'ما تحصل عليه', en: 'What you get' },
  'home.features.sub': { ar: 'أدوات عملية لرموز تُطبع مرة واحدة وتُدار كل مرة.', en: 'Practical tools for codes you print once and manage forever.' },
  'home.feat1t': { ar: 'وجهة قابلة للتغيير', en: 'A destination you can change' },
  'home.feat1d': { ar: 'اطبع الرمز مرة واحدة، وعدّل المحتوى في أي وقت. المطبوع لا يُعاد.', en: 'Print the code once and edit the content whenever you like. The print stays good.' },
  'home.feat2t': { ar: 'عدّاد مسحات لكل رمز', en: 'Scans counted per code' },
  'home.feat2d': { ar: 'كل مسحة تُسجَّل بالوقت والجهاز والمصدر، ويظهر المجموع في لوحة التحكم.', en: 'Every scan is logged with time, device and source, and the total shows on your dashboard.' },
  'home.feat3t': { ar: 'صور جاهزة للطباعة', en: 'Files ready to print' },
  'home.feat3d': { ar: 'PNG بدقة عالية أو SVG متجهي، ونسخ الرابط بضغطة.', en: 'High-resolution PNG or vector SVG, and one-tap link copying.' },
  'home.feat4t': { ar: 'واي فاي و vCard بلا إنترنت', en: 'Wi-Fi and vCards work offline' },
  'home.feat4d': { ar: 'هذان النوعان يحملان البيانات داخل الرمز، فيعملان حتى دون اتصال.', en: 'These two carry the data inside the code, so they work without a connection.' },
  'home.feat5t': { ar: 'إيقاف فوري', en: 'Pause instantly' },
  'home.feat5d': { ar: 'أوقف أي رمز بضغطة إذا انتهت الحملة أو تغيّر المحتوى، ويعود بالضغطة نفسها.', en: 'Pause any code in one tap when a campaign ends, and bring it back the same way.' },
  'home.feat6t': { ar: 'واجهة عربية وإنجليزية', en: 'Arabic and English' },
  'home.feat6d': { ar: 'من اليمين إلى اليسار ومن اليسار إلى اليمين، بمصطلحات واضحة، وبدون قوائم مخفية.', en: 'Right to left and left to right, in plain words, with no hidden menus.' },
  'home.pricing.kicker': { ar: 'الأسعار', en: 'Pricing' },
  'home.pricing.title': { ar: 'ابدأ مجاناً، وارتقِ عندما تحتاج', en: 'Start free, upgrade when you need to' },
  'pr.always': { ar: 'دائماً', en: 'always' },
  'pr.perMonth': { ar: 'شهرياً', en: 'per month' },
  'pr.perYear': { ar: 'سنوياً', en: 'per year' },
  'pr.annualBadge': { ar: 'ثلاثة أشهر مجاناً', en: '3 months free' },
  'pr.annualSave': { ar: 'توفير {months} أشهر في السنة', en: 'Saves {months} months a year' },
  'pr.billingLabel': { ar: 'مدة الدفع', en: 'Billing period' },
  'home.pricing.sub': { ar: '{plans} فقط. لا حدود خفية، والحدود تُطبَّق على الخادم.', en: '{plans}. No hidden limits, and the limits are enforced on the server.' },
  'home.pricing.compare': { ar: 'مقارنة كاملة بين الخطط ({count}) ←', en: 'Compare all {count} plans →' },
  'schema.codeLimit': { ar: 'حتى {count} رمز QR', en: 'Up to {count} QR codes' },
  // بلا اسم العلامة: page() يضيف « | رمز» بنفسه، فكتابته هنا تُكرّره.
  'home.metaTitle': { ar: 'رموز QR ديناميكية مع تحليلات المسح', en: 'Dynamic QR codes for menus, cards and links' },
  'faq.metaTitle': { ar: 'الأسئلة الشائعة عن رموز QR', en: 'QR code questions, answered' },
  'home.faq.title': { ar: 'الأسئلة الشائعة', en: 'Frequently asked' },
  'home.faq.q1': { ar: 'هل يمكنني تغيير وجهة الرمز بعد طباعته؟', en: 'Can I change where the code points after printing?' },
  'home.faq.a1': { ar: 'نعم. الرمز يشير إلى رابط قصير ثابت، وتغيّر الوجهة أو محتوى الصفحة من لوحة التحكم في أي وقت.', en: 'Yes. The code points at a fixed short link, and you change the destination or the page content from your dashboard whenever you like.' },
  'home.faq.q2': { ar: 'ما أنواع الرموز التي تدعمها المنصة؟', en: 'Which code types are supported?' },
  'home.faq.a2': { ar: 'ستة: رابط، كتالوج أصناف، بطاقة تعريف رقمية، صفحة روابط، شبكة واي فاي، وبطاقة جهة اتصال vCard.', en: 'Six: link, items catalogue, digital card, link page, guest Wi-Fi and vCard contact.' },
  'home.faq.q3': { ar: 'هل يحتاج كتالوج الأصناف إلى تطبيق؟', en: 'Does an items catalogue need an app?' },
  'home.faq.a3': { ar: 'لا. تنزّل صورة الرمز وتطبعها، ومن يمسحها يفتح صفحة كتالوج الأصناف في المتصفح مباشرة.', en: 'No. Download the code image, print it, and whoever scans it gets the items catalogue in their browser.' },
  'home.faq.q4': { ar: 'كم عدد الرموز في الخطة المجانية؟', en: 'How many codes are free?' },
  'home.faq.a4': { ar: '{count} رموز. الحد يُطبَّق على الخادم، فلا يمكن تجاوزه باستدعاء النموذج مباشرة.', en: '{count} codes. The limit is enforced on the server, so it cannot be bypassed by posting the form directly.' },
  'home.faq.q5': { ar: 'أين تُحفظ بياناتي؟', en: 'Where is my data stored?' },
  'home.faq.a5': { ar: 'في حسابك على المنصة. نستعين بمزوّدين لتشغيل الخدمة: استضافة المنتج، وقاعدة البيانات، وتخزين الصور، وإرسال البريد. لا نبيع بياناتك ولا نشاركها لأغراض تسويقية، ولا نستخدمها في إعلانات. الأسماء والتفاصيل في سياسة الخصوصية.', en: 'In your account on the platform. We rely on providers to run the service: hosting, database, image storage and email delivery. We do not sell your data, share it for marketing, or use it for advertising. The names and details are in the privacy policy.' },
  'home.faq.q6': { ar: 'كيف أفعّل الخطة الاحترافية؟', en: 'How do I activate the Pro plan?' },
  'home.faq.a6': { ar: 'ترسل طلب ترقية من صفحة الخطة داخل حسابك، أو تراسلنا على واتساب من صفحة الأسعار، ويُفعَّل الاشتراك بعد تأكيد الدفع. الدفع الإلكتروني المباشر غير مفعّل بعد، والتفعيل يجري بالتواصل.', en: 'Request the upgrade from the plan page inside your account, or message us on WhatsApp from the pricing page; the plan activates once payment is confirmed. Direct online payment is not enabled yet, so activation happens through contact.' },
  'faq.pageTitle': { ar: 'الأسئلة الشائعة', en: 'Frequently asked questions' },
  'faq.pageSub': { ar: 'كل ما يُسأل عن الرموز والخطط والحساب في مكان واحد. إن لم تجد جوابك، راسلنا.', en: 'Everything asked about codes, plans and the account in one place. If your answer is not here, write to us.' },
  'faq.all': { ar: 'كل الأسئلة', en: 'All questions' },
  'home.faq.q7': { ar: 'ماذا يحدث لرموزي إن توقفت خطتي المدفوعة؟', en: 'What happens to my codes if my paid plan stops?' },
  'home.faq.a7': { ar: 'لا يُحذف شيء فوراً: تعمل الرموز كما هي مدة مهلة {grace}، وتصلك رسالة قبل انتهائها. بعد المهلة تُوقف الرموز الزائدة عن حدّ الخطة، وتبقى بياناتها محفوظة وتعود بالترقية.', en: 'Nothing is deleted at once: your codes keep working for a grace period of {grace}, and you are told before it ends. After it, codes above the plan limit are paused; their data is kept and comes back when you upgrade.' },
  'home.faq.q8': { ar: 'هل تُحذف صوري إن أُوقفت الرموز؟', en: 'Are my photos deleted if codes are paused?' },
  'home.faq.a8': { ar: 'الإيقاف إخفاء لا حذف: تبقى الصور والمحتوى في حسابك. الصور تُخفى من الصفحات المنشورة بعد الإيقاف، وتُمحى نهائياً بعد {purge} من الإخفاء إن لم تُعد الخطة.', en: 'Pausing hides, it does not delete: photos and content stay in your account. Photos are hidden from published pages once paused, and are permanently removed {purge} after hiding if the plan is not restored.' },
  'home.faq.q9': { ar: 'كيف تُحتسب المسحات؟', en: 'How are scans counted?' },
  'home.faq.a9': { ar: 'كل فتح للرابط القصير أو للصفحة المستضافة يُحتسب مسحة واحدة. أنواع الواي فاي وبطاقة جهة الاتصال لا تُحصي مسحات لأنها لا تفتح صفحة على المنصة.', en: 'Each open of the short link or the hosted page counts as one scan. Wi-Fi and vCard codes do not count scans because they do not open a page on the platform.' },
  'home.faq.q10': { ar: 'هل هناك تجربة مجانية للخطط المدفوعة؟', en: 'Is there a free trial of the paid plans?' },
  'home.faq.a10': { ar: 'نعم، لكنها تُمنح من الإدارة عند الطلب وليست زراً في حسابك: مرة واحدة لكل حساب، وبلا بطاقة. بعد انتهائها تعود خطتك السابقة تلقائياً، ولا تُحذف رموزك.', en: 'Yes, but it is granted by the operator on request rather than a button in your account: once per account, with no card. When it ends your previous plan returns automatically and your codes are not deleted.' },
  'home.faq.q11': { ar: 'ما الفرق بين الخطط؟', en: 'What is the difference between the plans?' },
  'home.faq.a11': { ar: 'الفرق في ثلاثة: عدد الرموز، وعدد الصور في الكتالوج، وحدّ المسحات. التفصيل الكامل في صفحة الأسعار مع جدول يقارن كل بند.', en: 'Three things differ: the number of codes, the number of photos in a catalogue, and the scan limit. The full breakdown is on the pricing page with a row-by-row comparison.' },  'home.cta.title': { ar: 'جاهز لأول رمز؟', en: 'Ready for your first code?' },
  'home.cta.lead': { ar: 'التسجيل دقيقة واحدة، والخطة المجانية لا تحتاج بطاقة.', en: 'Signing up takes a minute, and the free plan needs no card.' },
  'home.cta.button': { ar: 'أنشئ حساباً مجانياً', en: 'Create a free account' },

  'dash.title': { ar: 'لوحتي', en: 'Dashboard' },
  'dash.greeting': { ar: 'مرحباً {name}، هذه رموزك ومسحاتها.', en: 'Hello {name}. Here are your codes and their scans.' },
  'dash.newCode': { ar: 'رمز جديد', en: 'New code' },
  'dash.codes': { ar: 'الرموز', en: 'Codes' },
  'dash.totalScans': { ar: 'إجمالي المسحات', en: 'Total scans' },
  'dash.allCodes': { ar: 'مجموع كل الرموز', en: 'Across all codes' },
  'dash.plan': { ar: 'الخطة', en: 'Plan' },
  'dash.managePlan': { ar: 'إدارة الخطة', en: 'Manage plan' },
  'dash.published': { ar: 'منشور', en: 'Live' },
  'dash.paused': { ar: 'موقوف', en: 'Paused' },
  'dash.codesUsed': { ar: 'الرموز المستخدمة من الحد', en: 'Codes used out of the limit' },
  'dash.qrAlt': { ar: 'رمز QR لـ {name}', en: 'QR code for {name}' },
  'dash.scans': { ar: 'مسحة', en: 'scans' },
  'dash.noCounter': { ar: 'بلا عدّاد', en: 'No counter' },
  'dash.open': { ar: 'فتح', en: 'Open' },
  'dash.edit': { ar: 'تعديل', en: 'Edit' },
  'dash.empty.title': { ar: 'لا توجد رموز بعد', en: 'No codes yet' },
  'dash.empty.text': { ar: 'ابدأ برمز رابط، أو كتالوج أصناف، أو بطاقة تعريف. كل نوع له صفحة مستضافة عندك.', en: 'Start with a link, an items catalogue, or a digital card. Every type gets its own hosted page.' },
  'dash.empty.cta': { ar: 'أنشئ أول رمز', en: 'Create your first code' },
  'dash.limit.title': { ar: 'وصلت إلى حد خطتك ({used} من {limit} رمز).', en: 'You reached your plan limit ({used} of {limit} codes).' },
  'dash.limit.text': { ar: 'احذف رمزاً غير مستخدم، أو اطلب ترقية الخطة لإنشاء المزيد.', en: 'Delete a code you no longer use, or request an upgrade to create more.' },
  'dash.limit.cta': { ar: 'اطلب الترقية', en: 'Request upgrade' },
  'dash.limit.details': { ar: 'تفاصيل الخطة', en: 'Plan details' },
  'dash.pending': { ar: 'طلب الترقية إلى الخطة {plan} قيد المراجعة. سيُفعَّل بعد تأكيد الدفع.', en: 'Your upgrade to {plan} is under review. It activates once payment is confirmed.' },
});


Object.assign(CATALOG, {
  'pr.kicker': { ar: 'الأسعار', en: 'Pricing' },
  'pr.title': { ar: 'خطط واضحة، بلا مفاجآت', en: 'Clear plans, no surprises' },
  'pr.sub': { ar: 'ابدأ مجاناً، وارتقِ عندما يكبر استخدامك. الحدود تُطبَّق على الخادم، والترقية تُطلب من داخل حسابك أو من مسار التواصل.', en: 'Start free and move up as your use grows. Limits are enforced on the server, and upgrades are requested from inside your account or from the contact path.' },
  'pr.mostPicked': { ar: 'الأكثر اختياراً', en: 'Most picked' },
  'pr.compareTitle': { ar: 'مقارنة تفصيلية', en: 'Full comparison' },
  'pr.limitCodes': { ar: 'الرموز لكل حساب', en: 'Codes per account' },
  'pr.limitScans': { ar: 'المسحات شهرياً', en: 'Scans per month' },
  'pr.limitItems': { ar: 'الأصناف لكل رمز', en: 'Items per code' },
  'pr.limitPhotos': { ar: 'الصور لكل حساب', en: 'Photos per account' },
  'pr.limitPhotoSize': { ar: 'حجم الصورة', en: 'Image size' },
  'pr.photoSizeValue': { ar: 'حتى {mb} ميجابايت', en: 'Up to {mb} MB' },
  'pr.unlimited': { ar: 'بلا حد', en: 'Unlimited' },
  'pr.noPhotos': { ar: 'لا صور', en: 'No photos' },
  'pr.colFeature': { ar: 'الميزة', en: 'Feature' },
  'pr.r1.f': { ar: 'عدد الرموز', en: 'Codes per account' },
  'pr.r1.a': { ar: 'حتى 3', en: 'Up to 3' },
  'pr.r1.b': { ar: 'حتى 100', en: 'Up to 100' },
  'pr.r2.f': { ar: 'الأنواع الستة', en: 'All six code types' },
  'pr.r2.a': { ar: 'نعم', en: 'Yes' },
  'pr.r2.b': { ar: 'نعم', en: 'Yes' },
  'pr.r3.f': { ar: 'صفحات مستضافة', en: 'Hosted pages' },
  'pr.r3.a': { ar: 'نعم', en: 'Yes' },
  'pr.r3.b': { ar: 'نعم', en: 'Yes' },
  'pr.r4.f': { ar: 'تغيير المحتوى بعد الطباعة', en: 'Change the content after printing' },
  'pr.r4.a': { ar: 'نعم', en: 'Yes' },
  'pr.r4.b': { ar: 'نعم', en: 'Yes' },
  'pr.r5.f': { ar: 'عدّاد مسحات لكل رمز', en: 'Scan counter per code' },
  'pr.r5.a': { ar: 'نعم', en: 'Yes' },
  'pr.r5.b': { ar: 'نعم', en: 'Yes' },
  'pr.r6.f': { ar: 'صور لأصناف القائمة', en: 'Photos for menu items' },
  'pr.r6.a': { ar: 'حتى 2 ميجابايت', en: 'Up to 2 MB' },
  'pr.r6.b': { ar: 'حتى 2 ميجابايت', en: 'Up to 2 MB' },
  'pr.r7.f': { ar: 'تنزيل PNG و SVG', en: 'PNG and SVG downloads' },
  'pr.r7.a': { ar: 'نعم', en: 'Yes' },
  'pr.r7.b': { ar: 'نعم', en: 'Yes' },
  'pr.r8.f': { ar: 'الدعم', en: 'Support' },
  'pr.r8.a': { ar: 'مراسلة المشغّل على البريد', en: 'Write to the operator by email' },
  'pr.r8.b': { ar: 'مراسلة المشغّل على البريد', en: 'Write to the operator by email' },
  'pr.noteTitle': { ar: 'كيف تُفعَّل الاحترافية', en: 'How Pro is activated' },
  'pr.note': { ar: 'ترسل طلب الترقية من صفحة الخطة داخل حسابك، ويُبلَّغ فريق التشغيل بالطلب، ثم تُفعَّل الخطة بعد تأكيد الدفع. لا تُطلب أي بيانات بطاقة داخل الموقع.', en: 'You send the upgrade request from the plan page inside your account, the operations team is notified, and the plan is activated once payment is confirmed. No card details are ever requested on the site.' },
  'pr.faqTitle': { ar: 'أسئلة عن الخطط', en: 'Questions about the plans' },
  'pr.q1': { ar: 'هل تنتهي الرموز إذا توقفت عن الدفع؟', en: 'Do my codes stop working if I stop paying?' },
  'pr.a1': { ar: 'لا تُحذف. عند التخفيض أو الانتهاء تبقى كل رموزك تعمل {grace}، وهي مهلة تُمنح مرة واحدة في السنة. بعدها يُوقَف الزائد عن حد خطتك الجديدة ويبقى محفوظاً، ويعود فوراً عند الترقية.', en: 'They are not deleted. On a downgrade or expiry every code keeps working for {grace}, and that grace is granted once a year. After it, anything above your new plan limit is paused, stays saved, and returns the moment you upgrade.' },
  'pr.q2': { ar: 'هل هناك رسوم إعداد أو التزام سنوي؟', en: 'Is there a setup fee or an annual commitment?' },
  'pr.a2': { ar: 'لا رسوم إعداد. الاشتراك شهري أو سنوي كما تختار، والسنوي فيه ثلاثة أشهر مجاناً. والتفعيل الآن عبر واتساب بعد إرسال الطلب.', en: 'No setup fee. The subscription is monthly or yearly as you choose, and the yearly plan includes three months free. Activation is currently done on WhatsApp after you send the request.' },
  'pr.q3': { ar: 'ماذا يحدث للصور عند التخفيض؟', en: 'What happens to my photos on a downgrade?' },
  'pr.a3': { ar: 'تبقى ظاهرة {grace}، ثم تُخفى وتبقى القائمة تعمل، وملفاتك محفوظة؛ وتُمسح بعد {purge} من غير اشتراك مدفوع.', en: 'They stay visible for {grace}, then are hidden while your page keeps working and your files stay saved; they are deleted after {purge} without a paid subscription.' },
  'pr.q4': { ar: 'هل أستطيع تغيير النوع بعد الإنشاء؟', en: 'Can I change a code\u2019s type after creating it?' },
  'pr.a4': { ar: 'النوع يُحدَّد عند الإنشاء لأنه يحدد شكل الصفحة المستضافة. يمكنك تعديل كل المحتوى والوجهة داخل النوع نفسه، أو إنشاء رمز جديد بنوع آخر.', en: 'The type is fixed at creation because it decides the shape of the hosted page. You can edit all the content and the destination inside the same type, or create a new code of another type.' },
  'pr.metaTitle': { ar: 'الأسعار', en: 'Pricing' },
  'pr.metaDesc': { ar: 'خطة مجانية بثلاثة رموز QR وخطة احترافية حتى مئة رمز، بكل الأنواع الستة. مقارنة كاملة للحدود والمزايا.', en: 'A free plan with three QR codes and a Pro plan up to a hundred, with all six types. A full comparison of limits and features.' },
  'plan.free.name': { ar: 'المجانية', en: 'Free' },
  'plan.free.period': { ar: 'دائماً', en: 'forever' },
  'plan.free.blurb': { ar: 'للتجربة والاستخدام الشخصي.', en: 'For trying it out and personal use.' },
  'plan.free.f1': { ar: 'حتى 3 رموز QR', en: 'Up to 3 QR codes' },
  'plan.free.f2': { ar: 'الأنواع الستة كلها', en: 'All six code types' },
  'plan.free.f3': { ar: 'وجهة قابلة للتغيير لكل رمز', en: 'A changeable destination per code' },
  'plan.free.f4': { ar: 'عدّاد مسحات ولوحة تحكم', en: 'Scan counting and a dashboard' },
  'plan.free.f5': { ar: 'تنزيل PNG و SVG', en: 'PNG and SVG downloads' },
  'plan.free.cta': { ar: 'ابدأ مجاناً', en: 'Start free' },
  'plan.pro.name': { ar: 'الاحترافية', en: 'Pro' },
  'plan.pro.period': { ar: 'شهرياً', en: 'per month' },
  'plan.pro.blurb': { ar: 'للمطاعم والمتاجر والحملات.', en: 'For restaurants, shops and campaigns.' },
  'plan.pro.f1': { ar: 'حتى 100 رمز QR', en: 'Up to 100 QR codes' },
  'plan.pro.f2': { ar: 'كل مزايا الخطة المجانية', en: 'Everything in Free' },
  'plan.pro.f3': { ar: 'سجل مسحات مفصّل لكل رمز', en: 'Detailed scan history per code' },
  'plan.pro.f4': { ar: 'مراسلة المشغّل على البريد', en: 'Write to the operator by email' },
  'plan.pro.cta': { ar: 'اطلب الترقية', en: 'Request upgrade' },
  'plan.featured': { ar: 'الأكثر اختياراً', en: 'Most chosen' },
});

// ---------------------------------------------------------------- الدوال

function featureKeys(t, p) {
  const out = [];
  for (let n = 1; n <= 8; n += 1) {
    const value = t(`plan.${p}.f${n}`);
    if (!value || value === `plan.${p}.f${n}`) break;
    out.push(value);
  }
  return out;
}

// عدد الخطط بالعربية الصحيحة: ١ خطة واحدة، ٢ خطتان، ٣-١٠ خطط، ١١ فأكثر خطة.
// مصدر واحد للرئيسية وشاشة الإدارة، فلا يخالف نصٌّ عددَ الصفوف المنشورة.
export function plansCountLabel(count, locale = 'ar') {
  const n = Number(count) || 0;
  if (locale === 'en') return n === 1 ? 'One plan' : `${n} plans`;
  if (n === 1) return 'خطة واحدة';
  if (n === 2) return 'خطتان';
  if (n >= 3 && n <= 10) return `${n} خطط`;
  return `${n} خطة`;
}

export function planText(t, key) {
  const lang = t && t.lang === 'en' ? 'en' : 'ar';
  const plan = currentPlan(key);
  const has = (k) => {
    const value = t(k);
    return Boolean(value) && value !== k;
  };
  // اسم الخطة ومزاياه من الجدول أولاً، فلا يصير تعديل الإدارة زينة.
  const dbName = plan ? (lang === 'en' ? plan.nameEn : plan.name) : '';
  const dbBlurb = plan ? (lang === 'en' ? plan.blurbEn : plan.blurb) : '';
  const dbFeatures = plan ? (lang === 'en' ? plan.featuresEn : plan.features) : [];
  return {
    name: dbName || (has(`plan.${key}.name`) ? t(`plan.${key}.name`) : key),
    period: has(`plan.${key}.period`) ? t(`plan.${key}.period`) : (lang === 'en' ? 'monthly' : 'شهرياً'),
    blurb: dbBlurb || (has(`plan.${key}.blurb`) ? t(`plan.${key}.blurb`) : ''),
    features: Array.isArray(dbFeatures) && dbFeatures.length ? dbFeatures : featureKeys(t, key === 'pro' ? 'pro' : 'free'),
    cta: has(`plan.${key}.cta`) ? t(`plan.${key}.cta`) : (lang === 'en' ? 'Choose' : 'اختر'),
  };
}

import { currentPlan } from './plans.js';

export function makeT(locale) {
  const lang = isLocale(locale) ? locale : DEFAULT_LOCALE;
  const translate = function t(key, vars) {
    const entry = CATALOG[key];
    let value = entry ? (entry[lang] || entry[DEFAULT_LOCALE] || key) : key;
    if (vars) {
      for (const [name, replacement] of Object.entries(vars)) {
        value = value.split(`{${name}}`).join(String(replacement));
      }
    }
    return value;
  };
  // اللغة تُحمَل على الدالة نفسها: planText تستقبل t وحدها، وتحتاج أن تعرف
  // بأي لغة تُقرأ أسماء الخطط ومزاياها الآتية من قاعدة البيانات.
  translate.lang = lang;
  return translate;
}

// مسار الصفحة باللغة المطلوبة: العربية على الجذر، والإنجليزية تحت /en.
export function localePath(path, locale) {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (locale !== 'en') return clean;
  return clean === '/' ? '/en/' : `/en${clean}`;
}

// المسار نفسه باللغة الأخرى، للتبديل ولوسم hreflang.
export function alternatePath(path, locale) {
  const other = locale === 'en' ? 'ar' : 'en';
  return localePath(path, other);
}

export function splitLocale(pathname) {
  const match = /^\/(ar|en)(\/.*)?$/.exec(pathname);
  if (!match) return { locale: null, path: pathname };
  return { locale: match[1], path: match[2] || '/' };
}

export function localeFromAcceptLanguage(header) {
  if (!header) return DEFAULT_LOCALE;
  const parts = header.split(',').map((chunk) => {
    const [tag, quality] = chunk.trim().split(';q=');
    return { tag: (tag || '').trim().toLowerCase(), q: quality ? Number(quality) : 1 };
  }).filter((item) => item.tag).sort((a, b) => b.q - a.q);
  for (const part of parts) {
    if (part.tag === 'ar' || part.tag.startsWith('ar-')) return 'ar';
    if (part.tag === 'en' || part.tag.startsWith('en-')) return 'en';
  }
  return DEFAULT_LOCALE;
}

export const LANG_COOKIE = 'lang';

// ---- إضافات طبقة المحتوى: نفس قواعد الارتداد التي بُني عليها الكتالوج ----

export const LANGS = ['ar', 'en'];

export const isLang = (value) => LANGS.includes(value);

/**
 * نص بلغة العرض، مع الرجوع إلى اللغة الأخرى إن كان فارغاً.
 * @param {'ar'|'en'} lang
 * @returns {string}
 */
export function pick(lang, ar, en) {
  const arabic = String(ar ?? '').trim();
  const english = String(en ?? '').trim();
  return lang === 'en' ? (english || arabic) : (arabic || english);
}

/** هل النص المعروض بلغته أم رجوعٌ إلى الأخرى؟ تحتاجه الواجهة لإخفاء سمة اللغة. */
export function pickedFrom(lang, ar, en) {
  const arabic = String(ar ?? '').trim();
  const english = String(en ?? '').trim();
  if (lang === 'en') return english ? 'en' : (arabic ? 'ar' : null);
  return arabic ? 'ar' : (english ? 'en' : null);
}

/**
 * قائمة ميزات ثنائية اللغة: [{ar, en}] → نصوص بلغة العرض.
 * تقبل أيضاً قائمة نصوص قديمة (بلا لغتين) فتُعاد كما هي.
 */
export function pickList(lang, items) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      if (typeof item === 'string') return item;
      return pick(lang, item?.ar, item?.en);
    })
    .filter((text) => text !== '');
}

/** صفوف جدول content → خريطة مفتاح ← نص بلغة العرض. */
export function contentMap(lang, rows = []) {
  const out = {};
  for (const row of rows) {
    if (!row || !row.key) continue;
    out[row.key] = pick(lang, row.value_ar, row.value_en);
  }
  return out;
}

/** صفوف footer_links → [{label, url}] بلغة العرض، مع تجاهل غير النشط. */
export function footerLinks(lang, rows = []) {
  return rows
    .filter((row) => row && Number(row.is_active) === 1 && row.url)
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    .map((row) => ({ label: pick(lang, row.label_ar, row.label_en), url: row.url }))
    .filter((link) => link.label !== '');
}

/**
 * التحقق من زوج لغوي قبل الحفظ: يقبل أن تكون إحدى النسختين فارغة،
 * ويرفض أن تكونا فارغتين معاً حين يكون النص مطلوباً.
 */
export function bilingualProblem(ar, en, { required = true, limit = 2000 } = {}) {
  const arabic = String(ar ?? '').trim();
  const english = String(en ?? '').trim();
  if (required && !arabic && !english) return 'النص مطلوب بلغة واحدة على الأقل.';
  if (arabic.length > limit || english.length > limit) return `النص أطول من ${limit} حرفاً.`;
  return null;
}

/**
 * سطر هادئ تحت حقل الإنجليزية حين يكون فارغاً: يقول للمدير إن الصفحة ستعرض
 * العربي حتى يكتب. لا يظهر حين يكون الحقل مملوءاً.
 */
export function englishFallbackHint(ar, en) {
  if (String(en ?? '').trim()) return '';
  return String(ar ?? '').trim()
    ? 'الصفحة ستعرض النص العربي حتى تملأ الحقل الإنجليزي.'
    : 'الحقل فارغ؛ املأ العربي أو الإنجليزي.';
}
