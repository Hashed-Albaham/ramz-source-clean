// الوثائق القانونية: شروط الاستخدام، سياسة الخصوصية، وسياسة الاستخدام المقبول.
// النص العربي والإنجليزي مكتوبان كوثيقتين مستقلتين على الوقائع نفسها، لا ترجمة
// قالب. الحقول التي يعرفها المشغّل فقط تُحذف من الجملة إن كانت فارغة، فلا تظهر
// خانة ناقصة لزائر. العنوان الوحيد المؤكد اليوم هو بريد البلاغات.

import { raw, esc, page } from '../lib/html.js';
import { LEGAL, SITE, PLANS, plan } from '../lib/config.js';

const CONTACT = LEGAL.contactEmail || LEGAL.abuseEmail || 'abuse@ramz.page';
const ABUSE = LEGAL.abuseEmail || CONTACT;
const CONTACT_LINK = `<a href="mailto:${esc(CONTACT)}" dir="ltr">${esc(CONTACT)}</a>`;
const ABUSE_LINK = `<a href="mailto:${esc(ABUSE)}" dir="ltr">${esc(ABUSE)}</a>`;

// جملة المشغّل: تُبنى من الحقول المتوفرة فقط، وتقرأ كجملة كاملة في كل حالة.
function operatorAr() {
  const { operatorNameAr, entityTypeAr, registrationNumber, address, countryAr } = LEGAL;
  if (!operatorNameAr) return `الخدمة يشغّلها فريق ${SITE.name}.`;
  let line = `الخدمة يشغّلها ${esc(operatorNameAr)}`;
  if (entityTypeAr) line += `، وهو ${esc(entityTypeAr)}`;
  if (countryAr) line += ` من ${esc(countryAr)}`;
  if (registrationNumber) line += `، بسجل تجاري رقم ${esc(registrationNumber)}`;
  if (address) line += `، وعنوانها ${esc(address)}`;
  return line + '.';
}

function operatorEn() {
  const { operatorNameEn, entityTypeEn, registrationNumber, address, countryEn } = LEGAL;
  if (!operatorNameEn) return `The service is run by the ${SITE.nameEn} team.`;
  let line = `The service is run by ${esc(operatorNameEn)}`;
  if (entityTypeEn) line += `, ${esc(entityTypeEn)}`;
  if (countryEn) line += ` based in ${esc(countryEn)}`;
  if (registrationNumber) line += `, registered under number ${esc(registrationNumber)}`;
  if (address) line += `, with its address at ${esc(address)}`;
  return line + '.';
}

function lawAr() {
  if (LEGAL.jurisdictionAr && LEGAL.courts) {
    return `تخضع هذه الشروط لقانون ${esc(LEGAL.jurisdictionAr)}، وتختص محاكم ${esc(LEGAL.courts)} بأي نزاع ينشأ عنها.`;
  }
  if (LEGAL.jurisdictionAr) {
    return `تخضع هذه الشروط لقانون ${esc(LEGAL.jurisdictionAr)}، وتختص محاكمه بأي نزاع ينشأ عنها.`;
  }
  return 'تخضع هذه الشروط للقانون المعمول به في البلد الذي يعمل منه المشغّل، وتختص محاكم ذلك البلد بأي نزاع ينشأ عنها.';
}

function lawEn() {
  if (LEGAL.jurisdictionEn && LEGAL.courts) {
    return `These terms are governed by the law of ${esc(LEGAL.jurisdictionEn)}, and the courts of ${esc(LEGAL.courts)} have jurisdiction over any dispute arising from them.`;
  }
  if (LEGAL.jurisdictionEn) {
    return `These terms are governed by the law of ${esc(LEGAL.jurisdictionEn)}, and its courts have jurisdiction over any dispute arising from them.`;
  }
  return 'These terms are governed by the law of the country from which the operator runs the service, and the courts of that country have jurisdiction over any dispute arising from them.';
}

function operatorLineAr() {
  const { operatorNameAr, countryAr } = LEGAL;
  const parts = [operatorNameAr, countryAr].filter(Boolean).map((v) => esc(v));
  if (!parts.length) return '';
  return `<p class="muted small">المشغّل: ${parts.join(' — ')}.</p>`;
}

function operatorLineEn() {
  const { operatorNameEn, countryEn } = LEGAL;
  const parts = [operatorNameEn, countryEn].filter(Boolean).map((v) => esc(v));
  if (!parts.length) return '';
  return `<p class="muted small">Operator: ${parts.join(' — ')}.</p>`;
}

function dateLabel(locale) {
  const iso = String(LEGAL.updatedAt || '');
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return esc(iso);
  if (locale === 'en') return `${Number(match[3])} ${months[Number(match[2]) - 1]} ${match[1]}`;
  return `${Number(match[3])}/${Number(match[2])}/${match[1]}`;
}

function renderBlocks(blocks, i) {
  return blocks
    .map((block) => {
      if (block.p) return `<p>${block.p[i]}</p>`;
      if (block.ul) return `<ul>${block.ul.map((li) => `<li>${li[i]}</li>`).join('')}</ul>`;
      if (block.raw) return block.raw[i];
      return '';
    })
    .join('\n');
}

function doc(ctx, { title, description, sections, canonicalPath }) {
  const i = ctx.locale === 'en' ? 1 : 0;
  const links =
    i === 1
      ? `<p class="legal-links"><a href="/terms">Terms of use</a> <a href="/privacy">Privacy policy</a> <a href="/acceptable-use">Acceptable use</a> <a href="/abuse">Report abuse</a></p>`
      : `<p class="legal-links"><a href="/terms">شروط الاستخدام</a> <a href="/privacy">سياسة الخصوصية</a> <a href="/acceptable-use">سياسة الاستخدام المقبول</a> <a href="/abuse">الإبلاغ عن إساءة</a></p>`;
  const updated = i === 1 ? `Last updated: ${dateLabel('en')}` : `آخر تحديث: ${dateLabel('ar')}`;
  const body = `<section class="section">
  <div class="container narrow prose">
    <h1>${esc(title)}</h1>
    <p class="muted small">${updated}</p>
    ${sections
      .map((section) => `<h2>${section.h[i]}</h2>\n${renderBlocks(section.b, i)}`)
      .join('\n')}
    ${links}
  </div>
</section>`;
  return page(ctx, { title, description, body: raw(body), canonicalPath });
}

// ---------------------------------------------------------------- شروط الاستخدام

const TERMS = [
  {
    h: ["١. من يشغّل الخدمة", "1. Who runs the service"],
    b: [
      { p: [operatorAr(), operatorEn()] },
      {
        p: [
          "تُقدَّم الخدمة باستخدام مزوّدات بنية تحتية واستضافة من طرف ثالث: تستضيف الصفحات والرموز، وتخزّن البيانات والصور والجلسات على أنظمتها، بصفتها معالجة للبيانات وبالحد الذي يقتضيه تشغيل الخدمة. لا يطّلع أي منها على محتوى صفحاتك أو وجهة رموزك.",
          "The service is provided using third-party infrastructure and hosting providers. They serve the pages and codes, and store the data, images and sessions on their systems, acting as data processors and only as far as running the service requires. None of them reads the content of your pages or the destination of your codes.",
        ],
      },
    ],
  },
  {
    h: ["٢. قبول الشروط", "2. Accepting these terms"],
    b: [
      {
        p: [
          "بإنشائك حساباً، أو بمسحك رمزاً واستخدامك صفحة مستضافة، فإنك تقبل هذه الشروط وسياسة الخصوصية وسياسة الاستخدام المقبول. القبول يسري من أول استخدام، لا من تاريخ الدفع.",
          "By creating an account, or by scanning a code and using a hosted page, you accept these terms, the privacy policy and the acceptable use policy. Acceptance starts at first use, not at the date of payment.",
        ],
      },
    ],
  },
  {
    h: ["٣. من يحق له الاستخدام", "3. Who may use the service"],
    b: [
      {
        ul: [
          ["يجب أن تكون بلغت ثمانية عشر عاماً أو سن الرشد في بلدك، أيهما أعلى.", "You must be at least eighteen, or the age of majority in your country, whichever is higher."],
          ["يجب أن تكون أهلاً للتعاقد قانوناً.", "You must be legally able to enter into a contract."],
          ["إن كنت تستخدم الخدمة لحساب جهة عمل، فأنت تقرّ بأنك مفوَّض بإلزامها بهذه الشروط.", "If you use the service for an employer, you confirm that you are authorised to bind that organisation to these terms."],
        ],
      },
    ],
  },
  {
    h: ["٤. حسابك", "4. Your account"],
    b: [
      {
        ul: [
          ["الحساب بريد إلكتروني وكلمة مرور. أنت مسؤول عن سرية كلمة المرور وعن كل نشاط يجري من حسابك.", "An account is an email address and a password. You are responsible for keeping the password secret and for everything done from your account."],
          ["لا تشارك حسابك مع غيرك، ولا تنشئ حسابات متعددة للتحايل على حدود الخطط أو على إجراء اتُّخذ بحق حساب آخر.", "Do not share your account, and do not create extra accounts to get around plan limits or an action taken against another account."],
          ["إن علمت بأن أحداً دخل حسابك، غيّر كلمة المرور فوراً وأبلغنا من صفحة البلاغات.", "If you learn that someone has entered your account, change the password immediately and tell us through the report page."],
          ["البريد الذي تسجّل به يجب أن يكون بريداً تستطيع استلام الرسائل عليه؛ نحن نستخدمه لإدارة الحساب وللإشعارات المتعلقة به.", "The email you sign up with must be one you can receive mail on. We use it to run the account and to send notices about it."],
        ],
      },
    ],
  },
  {
    h: ["٥. ما تقدّمه الخدمة", "5. What the service does"],
    b: [
      {
        p: [
          "الخدمة تنشئ رموز QR ديناميكية من ستة أنواع: رابط، كتالوج أصناف، بطاقة تعريف، صفحة روابط، شبكة واي فاي، وبطاقة جهة اتصال. لكل رمز رابط قصير ثابت، ولكل نوع صفحة مستضافة عدا نوع الرابط. يمكنك تعديل الوجهة أو المحتوى لاحقاً دون إعادة طباعة الرمز، وتنزيل صورة الرمز بصيغة PNG أو SVG.",
          "The service creates dynamic QR codes in six types: link, items catalogue, digital card, link page, guest Wi-Fi and vCard contact. Every code has a fixed short link, and every type has a hosted page except the link type. You can change the destination or the content later without reprinting the code, and download the code image as PNG or SVG.",
        ],
      },
      {
        p: [
          "الرمز المطبوع يشير إلى رابط قصير على نطاق الخدمة. تغيير الوجهة لا يغيّر الرمز المطبوع، لكنه لا يصلح رمزاً طُبع خطأً أو وُزّع في سياق لا تريده.",
          "A printed code points at a short link on the service domain. Changing the destination does not change the printed code, but it does not repair a code that was printed wrongly or handed out in a context you did not intend.",
        ],
      },
    ],
  },
  {
    h: ["٦. الخطط والحدود", "6. Plans and limits"],
    b: [
      {
        ul: [
          [`الخطة المجانية: ${PLANS.free.codeLimit} رموز، بكل الأنواع، وبلا بطاقة دفع.`, `Free plan: ${PLANS.free.codeLimit} codes, all six types, no card required.`],
          // السعر من سجل الخطة الحيّ لا من الثابت، وإلا خالف ما يعرضه /pricing.
          [`الخطط وأسعارها وحدودها كما هي معروضة في صفحة الأسعار، وقد تتغير بإشعار مسبق. الشروط لا تسعّر الخدمة ولا تثبّت أرقام الخطط.`, `Plans, prices and limits are as shown on the pricing page, and may change with prior notice. These terms do not price the service or fix plan figures.`],
          ["الحدود تُطبَّق على الخادم، ومحاولة تجاوزها باستدعاء النموذج مباشرة مخالفة لهذه الشروط.", "Limits are enforced on the server. Trying to get around them by posting the form directly breaks these terms."],
          ["نطبّق حدوداً على المعدل: عدد الرموز التي تُنشأ في فترة قصيرة، وعدد البلاغات من عنوان واحد، وعدد محاولات الدخول. هذه الحدود لحماية الخدمة، وقد تتغيّر.", "We apply rate limits: how many codes can be created in a short period, how many reports come from one address, and how many sign-in attempts are allowed. These limits protect the service and may change."],
          ["قد نغيّر الأسعار أو مزايا الخطط مستقبلاً، بإشعار مسبق معقول على البريد المسجّل أو في صفحة الأسعار. التغيير لا يسري بأثر رجعي على فترة مدفوعة.", "We may change prices or plan features in future, with reasonable notice by email or on the pricing page. A change never applies retroactively to a period already paid for."],
        ],
      },
    ],
  },
  {
    h: ["٧. مسؤوليتك عن الوجهة والمحتوى", "7. Your responsibility for the destination and the content"],
    b: [
      {
        p: [
          "أنت المسؤول وحدك عن كل وجهة يشير إليها رمزك، وعن كل محتوى تنشره في صفحتك المستضافة، وعن مطابقته للقانون في بلدك وبلد من يمسح الرمز. هذا يشمل الروابط والأسعار وأرقام الهاتف وبيانات الشبكة والصور.",
          "You alone are responsible for every destination your code points at, for everything you publish on your hosted page, and for its lawfulness in your country and in the country of the person scanning the code. That covers links, prices, phone numbers, network details and images.",
        ],
      },
      {
        p: [
          "لا توجّه رمزاً إلى صفحة لا تملك حق نشرها، ولا إلى صفحة تُوهم الزائر بأنه في موقع آخر.",
          "Do not point a code at a page you have no right to publish, and do not point one at a page that makes the visitor believe they are on a different site.",
        ],
      },
    ],
  },
  {
    h: ["٨. الاستخدام المقبول", "8. Acceptable use"],
    b: [
      {
        p: [
          'يُحظر استخدام الخدمة في التصيّد، والبرمجيات الخبيثة، وانتحال الجهات والبنوك والعلامات، والاحتيال، والمحتوى غير القانوني، وإخفاء الوجهة عن من يمسح الرمز. القائمة التفصيلية في <a href="/acceptable-use">سياسة الاستخدام المقبول</a>، وهي جزء من هذه الشروط.',
          'The service may not be used for phishing, malware, impersonating an organisation, bank or brand, fraud, unlawful content, or hiding the destination from the person scanning the code. The detailed list is in the <a href="/acceptable-use">acceptable use policy</a>, which forms part of these terms.',
        ],
      },
    ],
  },
  {
    h: ["٩. الإجراءات عند المخالفة", "9. Action we may take"],
    b: [
      {
        p: [
          "عند وصول بلاغ أو ظهور مخالفة، يجوز لنا بلا إشعار مسبق في حالات التصيّد والاحتيال:",
          "When a report arrives or a breach is found, and without prior notice in cases of phishing or fraud, we may:",
        ],
      },
      {
        ul: [
          ["إظهار صفحة تحذير قبل التحويل، تُسمّي مضيف الوجهة.", "show a warning page before the redirect that names the destination host."],
          ["حجب مضيف أو نمط عنوان في قائمة الحجب، فيتوقف كل رمز يشير إليه.", "block a host or an address pattern, which stops every code pointing at it."],
          ["إيقاف رمز بعينه، فيعيد رابطه القصير وصفحته رمز الحالة 410.", "stop a single code, whose short link and hosted page then return status 410."],
          ["تعليق الحساب، فتتوقف كل رموزه عن العمل.", "suspend the account, which stops all of its codes."],
          ["الاحتفاظ بالأدلة وإبلاغ الجهات المختصة أو مزوّد الاستضافة عند وجود ما يستوجب ذلك قانوناً.", "keep the evidence and notify the authorities or the hosting provider where the law requires it."],
        ],
      },
      {
        p: [
          "الإيقاف لأسباب أمنية لا يُنشئ حقاً في استرداد مقابل، ولا يعفيك من مسؤولية ما نشرته قبل الإيقاف.",
          "A security stop does not create a right to a refund, and it does not release you from responsibility for what you published before it.",
        ],
      },
    ],
  },
];

const TERMS_TAIL = [
  {
    h: ["١٠. ملكية المحتوى", "10. Ownership of content"],
    b: [
      {
        p: [
          "محتواك يبقى ملكك. تمنحنا بإنشائه ترخيصاً محدوداً غير حصري لتخزينه وعرضه وتقديمه للماسحين، بالقدر اللازم لتشغيل الخدمة فقط. هذا الترخيص ينتهي عند حذف المحتوى أو الحساب، عدا ما يلزم الاحتفاظ به لأسباب قانونية أو أمنية.",
          "Your content stays yours. By creating it you give us a limited, non-exclusive licence to store it, display it and serve it to scanners, only as far as running the service requires. That licence ends when the content or the account is deleted, except for what must be kept for legal or security reasons.",
        ],
      },
      {
        p: [
          "اسم الخدمة وشعارها وتصميمها تبقى لنا. لا تستخدمها بما يوحي برعاية أو شراكة غير قائمة.",
          "The service name, mark and design stay ours. Do not use them in a way that suggests a sponsorship or partnership that does not exist.",
        ],
      },
    ],
  },
  {
    h: ["١١. الخدمة كما هي", "11. The service is provided as is"],
    b: [
      {
        p: [
          "نقدّم الخدمة كما هي ومتاحة. لا نضمن أن تعمل بلا انقطاع أو خطأ، ولا أن يبقى أي رابط خارج سيطرتنا عاملاً، ولا تُحذف بياناتك إذا انتهت خطتك: تبقى محفوظة وتعود بالترقية، لكن الرموز الزائدة عن حدّ الخطة تُوقف عن العمل بعد المهلة. لا تستخدم رمزاً في ما لا يمكنك استبداله: بطاقة دخول، أو تذكرة، أو لافتة لا تُطبع مرتين.",
          "We provide the service as is and as available. We do not promise that it runs without interruption or error, or that a link outside our control stays up. If your plan ends your data is not deleted: it is kept and comes back when you upgrade, though codes above the plan limit stop working after the grace period. Do not put a code on anything you cannot replace: an access card, a ticket, or a sign you cannot print twice.",
        ],
      },
    ],
  },
  {
    h: ["١٢. حدود المسؤولية", "12. Limits of liability"],
    b: [
      {
        p: [
          "لا نتحمّل الأضرار غير المباشرة أو التبعية أو العرضية أو الأدبية الناتجة عن استخدام الخدمة أو تعذّره، ولا فوات الأرباح أو فقد البيانات أو فقد العملاء. وفي كل الأحوال لا يتجاوز مجموع مسؤوليتنا ما دفعته لنا فعلاً في الاثني عشر شهراً السابقة للمطالبة، أو مئة دولار، أيهما أقل.",
          "We are not liable for indirect, consequential, incidental or moral damages arising from using the service or being unable to use it, nor for lost profit, lost data or lost customers. In every case our total liability does not exceed what you actually paid us in the twelve months before the claim, or one hundred dollars, whichever is lower.",
        ],
      },
      {
        p: [
          "لا شيء في هذه الشروط يستثني مسؤولية لا يجيز القانون استثناءها، ولا يحدّ من حقوق المستهلك المقررة قانوناً.",
          "Nothing in these terms excludes a liability that the law does not allow to be excluded, or limits a consumer right the law grants you.",
        ],
      },
    ],
  },
  {
    h: ["١٣. التعويض", "13. Indemnity"],
    b: [
      {
        p: [
          "تعوّضنا عن أي مطالبة أو خسارة أو مصروف، بما فيه أتعاب المحاماة المعقولة، تنشأ من محتواك أو وجهاتك أو مخالفتك هذه الشروط أو حقوق طرف ثالث.",
          "You will compensate us for any claim, loss or expense, including reasonable legal fees, that arises from your content, your destinations, your breach of these terms, or the rights of a third party.",
        ],
      },
    ],
  },
  {
    h: ["١٤. الإنهاء", "14. Ending the agreement"],
    b: [
      {
        p: [
          "يمكنك التوقف عن استخدام الخدمة في أي وقت، وحذف رموزك من لوحة التحكم. حذف الرمز يوقف رابطه القصير نهائياً، فانتبه قبل حذف رمز مطبوع ومنشور.",
          "You can stop using the service at any time and delete your codes from the dashboard. Deleting a code ends its short link for good, so think before deleting a code that is printed and in circulation.",
        ],
      },
      {
        p: [
          "يمكننا تعليق حسابك أو إنهاءه عند مخالفة هذه الشروط أو عند إساءة استخدام تهدد الخدمة أو الآخرين. عند الإنهاء لأسباب غير تأديبية، نحتفظ بحقك في تصدير محتواك خلال مدة معقولة إن أمكن.",
          "We may suspend or end your account if you break these terms, or if misuse threatens the service or other people. Where an account is ended for reasons that are not disciplinary, we keep your right to export your content within a reasonable period if that is possible.",
        ],
      },
    ],
  },
  {
    h: ["١٥. تغييرات الشروط", "15. Changes to these terms"],
    b: [
      {
        p: [
          "قد نحدّث هذه الشروط. ننشر النسخة الجديدة في هذه الصفحة بتاريخ تحديث جديد، ونشعرك على البريد المسجّل عند التغيير الجوهري. استمرارك في الاستخدام بعد التحديث يعني قبوله.",
          "We may update these terms. The new version is published on this page with a new date, and we notify you at your registered email when the change is material. Continuing to use the service after an update means you accept it.",
        ],
      },
    ],
  },
  {
    h: ["١٦. القانون الواجب التطبيق والاختصاص", "16. Governing law and jurisdiction"],
    b: [{ p: [lawAr(), lawEn()] }],
  },
  {
    h: ["١٧. التواصل", "17. Contact"],
    b: [
      {
        p: [
          `لأسئلة الشروط: ${CONTACT_LINK}. للإبلاغ عن إساءة: <a href="/abuse">صفحة البلاغات</a>، وهي الطريق الأسرع.`,
          `Questions about these terms: ${CONTACT_LINK}. To report abuse, the <a href="/abuse">report page</a> is the fastest route.`,
        ],
      },
    ],
  },
  {
    h: ["١٨. أحكام عامة", "18. General"],
    b: [
      {
        p: [
          "إن بطل حكم من هذه الشروط، يبقى الباقي نافذاً. عدم ممارستنا حقاً من حقوقنا لا يعني التنازل عنه. هذه الشروط مع سياستي الخصوصية والاستخدام المقبول تشكّل الاتفاق الكامل بيننا بشأن الخدمة.",
          "If one provision of these terms is void, the rest stays in force. Our not exercising a right does not waive it. These terms, with the privacy policy and the acceptable use policy, form the whole agreement between us about the service.",
        ],
      },
    ],
  },
];

export function terms(ctx) {
  return doc(ctx, {
    title: (ctx.texts && ctx.texts['legal.terms.title']) || (ctx.locale === 'en' ? 'Terms of use' : 'شروط الاستخدام'),
    description:
      ctx.locale === 'en'
        ? `Terms for using ${SITE.nameEn}: the account, the plans, your responsibility for the destination, action on misuse, and limits of liability.`
        : `شروط استخدام منصة ${SITE.name} لرموز QR: الحساب، الخطط، مسؤولية المستخدم عن الوجهة، الإجراءات عند المخالفة، وحدود المسؤولية.`,
    sections: [...TERMS, ...TERMS_TAIL],
    canonicalPath: '/terms',
  });
}

// ---------------------------------------------------------------- سياسة الخصوصية

const PRIVACY = [
  {
    h: ["١. ما نجمعه", "1. What we collect"],
    b: [
      {
        p: [
          "هذه السياسة تشرح ما تجمعه منصة رمز من بيانات، ولماذا، وكم تُحفظ، ومن يراها، وكيف تحذفها. مكتوبة لتُقرأ، لا لتُتجاوز.",
          "This policy explains what Ramz collects, why, how long it is kept, who sees it, and how you delete it. It is written to be read, not to be got around.",
        ],
      },
      {
        raw: [
          `<h3>بيانات الحساب</h3><ul>
  <li>البريد الإلكتروني، والاسم إن أدخلته.</li>
  <li>كلمة المرور، محفوظة كبصمة PBKDF2-SHA256 بملح خاص لكل حساب. لا تُحفظ كلمة المرور نفسها ولا يمكن استخراجها من البصمة.</li>
  <li>الخطة، وحالة الحساب، وهل الحساب إداري، وتاريخ التسجيل، وتاريخ آخر دخول.</li>
</ul>`,
          `<h3>Account data</h3><ul>
  <li>Your email address, and your name if you enter one.</li>
  <li>Your password, stored as a PBKDF2-SHA256 hash with a salt unique to the account. The password itself is never stored and cannot be recovered from the hash.</li>
  <li>Your plan, account status, whether the account is an admin, the sign-up date and the last sign-in date.</li>
</ul>`,
        ],
      },
      {
        raw: [
          `<h3>بيانات الرموز</h3><ul>
  <li>نوع الرمز واسمه، والوجهة إن كان رابطاً، ومحتوى الصفحة المستضافة.</li>
  <li>الرابط القصير، وحالة النشر، وعدد المسحات، وتاريخ الإنشاء وآخر تعديل.</li>
  <li>صور أصناف القائمة التي ترفعها، محفوظة لدى مزوّد التخزين الذي تستخدمه الخدمة.</li>
</ul>`,
          `<h3>Code data</h3><ul>
  <li>The code type and name, the destination if it is a link, and the content of the hosted page.</li>
  <li>The short link, publishing state, scan count, creation date and last edit date.</li>
  <li>Menu item photos you upload, stored with the service's storage provider.</li>
</ul>`,
        ],
      },
      {
        raw: [
          `<h3>بيانات المسح</h3><ul>
  <li>وقت المسحة، والجهاز ونظام التشغيل والمتصفح كما يعلنها المتصفح في ترويسة الطلب، والصفحة التي جاء منها الزائر إن أعلنها.</li>
  <li>بصمة غير قابلة للعكس لعنوان IP: نأخذ SHA-256 من العنوان مع سرّ خاص بالخدمة، ونحفظ أول ٣٢ حرفاً من الناتج. لا نحفظ عنوان IP نفسه، ولا يمكن استعادة العنوان من البصمة.</li>
</ul>`,
          `<h3>Scan data</h3><ul>
  <li>The time of the scan, and the device, operating system and browser as the browser declares them in the request header, and the page the visitor came from if they declare it.</li>
  <li>An irreversible fingerprint of the IP address: we take SHA-256 of the address with a secret held by the service and keep the first 32 characters of the result. The address itself is never stored, and it cannot be recovered from the fingerprint.</li>
</ul>`,
        ],
      },
      {
        raw: [
          `<h3>بيانات البلاغات والتشغيل</h3><ul>
  <li>رقم البلاغ، والرابط أو معرّف الرمز المُبلَّغ عنه، والتصنيف، والوصف الذي تكتبه، وبريدك إن اخترت إدخاله، وبصمة IP غير قابلة للعكس.</li>
  <li>سجل تدقيق إداري: من فعل ماذا ومتى، لتتبّع الإجراءات على الحسابات والرموز.</li>
  <li>عدّادات حد المحاولات، مفهرسة ببصمة IP أو بالبريد، لمنع إساءة الاستخدام.</li>
  <li>رسائل الخدمة الصادرة (مثل رابط إعادة تعيين كلمة المرور) محفوظة حتى إرسالها.</li>
</ul>`,
          `<h3>Report and operational data</h3><ul>
  <li>The report number, the link or code identifier reported, the category, the description you write, your email if you choose to give it, and an irreversible IP fingerprint.</li>
  <li>An admin audit log: who did what and when, so actions on accounts and codes can be traced.</li>
  <li>Rate-limit counters, keyed by IP fingerprint or email, to prevent misuse.</li>
  <li>Outgoing service messages, such as a password reset link, kept until they are sent.</li>
</ul>`,
        ],
      },
    ],
  },
  {
    h: ["٢. الدخول بحساب جوجل", "2. Signing in with Google"],
    b: [
      {
        p: [
          "إن اخترت الدخول بحساب جوجل، نستلم من جوجل معرّف حسابك وبريدك واسمك بالقدر الذي تسمح به، ونستخدم البريد لربط الحساب ببريدك المسجّل. لا نستلم كلمة مرورك في جوجل، ولا نطّلع على رسائلك أو جهات اتصالك أو ملفاتك، ولا ننشر شيئاً على حسابك.",
          "If you choose to sign in with Google, we receive your Google account identifier, your email address and your name, as far as you allow them, and we use the email to match the account to your address. We never receive your Google password, we do not read your mail, contacts or files, and we publish nothing to your Google account.",
        ],
      },
      {
        p: [
          "هذا البند صحيح سواء ظهر زر جوجل في صفحة الدخول أم لم يظهر: الخيار يعمل عندما يكون مفعّلاً، والحساب يعمل بالبريد وكلمة المرور وحدها في كل الأحوال. وإن لم تستخدم جوجل، فلا نستلم منها شيئاً.",
          "This section holds whether or not the Google button is shown on the sign-in page: the option works when it is switched on, and the account works with email and password alone in every case. If you never use Google, we receive nothing from it.",
        ],
      },
    ],
  },
  {
    h: ["٣. ما لا نجمعه", "3. What we do not collect"],
    b: [
      {
        ul: [
          ["لا بيانات بطاقات دفع: الدفع الإلكتروني غير موصول، ولا تُجمع أرقام بطاقات.", "No payment card data: no payment gateway is connected, and card numbers are not collected."],
          ["لا أدوات تحليل أو تتبع إعلاني، ولا سكربتات من نطاقات خارجية، ولا صور تتبع.", "No analytics or advertising trackers, no scripts from external domains, and no tracking pixels."],
          ["لا بيانات موقع جغرافي دقيق، ولا جهات اتصال، ولا ملفات من جهازك عدا ما ترفعه بنفسك.", "No precise location data, no contacts, and no files from your device beyond what you upload yourself."],
          ["لا نبيع بياناتك ولا نشاركها لأغراض تسويقية، ولا نستخدم محتواك في تدريب نماذج آلية.", "We do not sell your data, do not share it for marketing, and do not use your content to train machine-learning models."],
        ],
      },
    ],
  },
  {
    h: ["٤. الكوكيز", "4. Cookies"],
    b: [
      {
        p: [
          "نضع كوكيز ضرورية فقط، ولا نضع كوكي تحليلية أو إعلانية، فلا حاجة إلى لافتة موافقة:",
          "We set only essential cookies, never analytics or advertising cookies, so there is no consent banner to click:",
        ],
      },
      {
        ul: [
          ["<code>__Host-sid</code>: جلسة الدخول، HttpOnly، تنتهي بعد ٣٠ يوماً أو عند الخروج أو تغيير كلمة المرور.", "<code>__Host-sid</code>: the sign-in session, HttpOnly, expiring after 30 days or when you sign out or change your password."],
          ["<code>csrf</code>: توكن حماية النماذج من الطلبات المزوّرة، HttpOnly، لجلسة المتصفح.", "<code>csrf</code>: a token that protects forms against forged requests, HttpOnly, lasting for the browser session."],
          ["<code>lang</code>: اللغة التي اخترتها، لتبقى الصفحات على العربية أو الإنجليزية في زيارتك التالية.", "<code>lang</code>: the language you picked, so pages stay in Arabic or English on your next visit."],
        ],
      },
      {
        p: [
          "كوكي الجلسة ضرورية لتسجيل الدخول؛ إيقافها في المتصفح يمنع استخدام لوحة التحكم، ولا يمنع مسح الرموز وفتح الصفحات المستضافة.",
          "The session cookie is needed to sign in. Turning it off in the browser stops you using the dashboard; it does not stop codes from being scanned or hosted pages from opening.",
        ],
      },
    ],
  },
  {
    h: ["٥. لماذا نحتفظ بها", "5. Why we keep it"],
    b: [
      {
        ul: [
          ["تشغيل الخدمة: إنشاء الرموز، عرض الصفحات، توجيه الماسح إلى الوجهة.", "Running the service: creating codes, showing pages, sending the scanner to the destination."],
          ["الأمان: كشف محاولات الدخول المتكررة، ومنع إنشاء الرموز آلياً، ومنع إغراق البلاغات.", "Security: spotting repeated sign-in attempts, stopping automated code creation, and stopping floods of reports."],
          ["الإحصاء لك أنت: عدّاد المسحات وسجلها يظهران في لوحة تحكمك، ولا يُعرضان لغيرك.", "Counting for you: the scan counter and history appear in your dashboard and are shown to no one else."],
          ["الامتثال: الرد على البلاغات والطلبات القانونية المشروعة.", "Compliance: answering reports and lawful requests."],
        ],
      },
    ],
  },
  {
    h: ["٦. مدة الاحتفاظ", "6. How long we keep it"],
    b: [
      {
        ul: [
          ["بيانات الحساب والرموز: ما دام الحساب قائماً.", "Account and code data: for as long as the account exists."],
          ["بيانات المسح: ما دام الرمز موجوداً. حذف الرمز يحذف مسحاته نهائياً.", "Scan data: for as long as the code exists. Deleting the code deletes its scans for good."],
          ["الجلسات: ٣٠ يوماً، أو أقل عند الخروج أو تغيير كلمة المرور.", "Sessions: 30 days, or less when you sign out or change your password."],
          ["روابط إعادة التعيين: ساعة واحدة، وتُعلَّم مستعملة عند الاستخدام.", "Reset links: one hour, and marked used once they are used."],
          ["البلاغات وسجل التدقيق: تبقى للمراجعة ومنع تكرار الإساءة. لا يوجد حذف تلقائي لها اليوم، وتُحذف عند طلب الحذف ما لم يوجد سبب قانوني أو أمني للاحتفاظ بها.", "Reports and the audit log: kept for review and to stop repeat abuse. There is no automatic deletion today; they are deleted on request unless there is a legal or security reason to keep them."],
          ["عدّادات حد المحاولات: صفوف صغيرة تُعاد ضبطها مع كل نافذة زمنية، وتُحذف مع الحساب.", "Rate-limit counters: small rows reset with each time window and removed with the account."],
        ],
      },
    ],
  },
  {
    h: ["٧. من يراها", "7. Who sees it"],
    b: [
      {
        ul: [
          ["أنت: بيانات حسابك ورموزك ومسحاتها من لوحة التحكم.", "You: your account, your codes and their scans, from the dashboard."],
          ["إدارة الخدمة: عند الحاجة لإدارة الحسابات والبلاغات، وبسجل تدقيق يوثّق كل إجراء.", "The service's administration: when accounts and reports need handling, with an audit log recording every action."],
          ["مزوّد الاستضافة والشبكة: يخدم الصفحات والرموز ويبقيها متاحة، بصفتها معالجاً للبيانات.", "The hosting and network provider: serves the pages and codes and keeps them available, acting as a data processor."],
          ["مزوّد قاعدة البيانات: يحفظ بيانات الحساب والرموز والجلسات.", "The database provider: stores account data, codes and sessions."],
          ["مزوّد تخزين الملفات: يحفظ صور أصناف القائمة التي ترفعها.", "The file storage provider: stores the menu item photos you upload."],
          ["مزوّد بريد: عند تفعيل إرسال رسائل الخدمة، ويُستخدم البريد المسجّل لإرسال تلك الرسائل فقط.", "An email provider: when service messages are switched on, used only to send those messages to the registered address."],
          ["السلطات: عند طلب قانوني ملزم، وبالحد الذي يفرضه الطلب.", "The authorities: on a binding legal request, and only to the extent the request requires."],
        ],
      },
      {
        p: [
          "لا يُشارك محتوى صفحتك أو وجهة رمزك مع أي طرف آخر إلا بموجب طلب قانوني أو لحماية الخدمة من إساءة موثقة.",
          "The content of your page or the destination of your code is shared with no one else, except under a legal request or to protect the service from documented abuse.",
        ],
      },
    ],
  },
  {
    h: ["٨. أين تُحفظ", "8. Where it is stored"],
    b: [
      {
        p: [
          "البيانات والصور والجلسات محفوظة على أنظمة مزوّدات البنية التحتية المذكورة في القسم السابع. الجلسات محفوظة مع بيانات الحساب نفسها لا في مخزن منفصل. شبكات هؤلاء المزوّدات موزّعة، فقد تُخزَّن البيانات على خوادم خارج بلدك. الحماية نفسها تنطبق عليها جميعاً.",
          "Data, images and sessions are stored on the systems of the infrastructure providers named in section 7. Sessions are kept with the account data itself, not in a separate store. Those providers' networks are distributed, so data may be stored on servers outside your country. The same protections apply everywhere.",
        ],
      },
    ],
  },
];

const PRIVACY_TAIL = [
  {
    h: ["٩. حقوقك", "9. Your rights"],
    b: [
      {
        ul: [
          ["الوصول إلى بياناتك وتصحيحها من صفحة الحساب.", "See and correct your data from the account page."],
          ["حذف رموزك بنفسك من لوحة التحكم، ويشمل ذلك مسحاتها وصورها.", "Delete your codes yourself from the dashboard, which includes their scans and images."],
          [`طلب حذف الحساب وبياناته، أو نسخة منها، على ${CONTACT_LINK} أو من <a href="/abuse">صفحة البلاغات</a>. نستهدف الرد خلال ثلاثين يوماً.`, `Ask for the account and its data to be deleted, or for a copy of it, at ${CONTACT_LINK} or through the <a href="/abuse">report page</a>. We aim to answer within thirty days.`],
          ["الاعتراض على معالجة معينة، وسحب موافقتك حيث تستند المعالجة إلى الموافقة.", "Object to a particular processing, and withdraw your consent where the processing relies on consent."],
        ],
      },
      {
        p: [
          "قد نطلب ما يثبت أنك صاحب الحساب قبل تنفيذ طلب حذف أو نسخ، حمايةً لك من انتحال غيرك.",
          "Before acting on a deletion or export request we may ask for proof that the account is yours, to protect you from someone impersonating you.",
        ],
      },
    ],
  },
  {
    h: ["١٠. الأمان", "10. Security"],
    b: [
      {
        p: [
          "الاتصال مشفّر بـ HTTPS. كلمات المرور بصمات بملح فردي. الكوكيز HttpOnly ومقيّدة بالموقع. عناوين IP لا تُحفظ خاماً. الوصول الإداري محدود بحساب واحد معروف، وكل إجراء إداري يُسجَّل في سجل التدقيق. لا يوجد نظام بلا مخاطر، فإن ظهر خلل أمني أثر على بياناتك نُبلغك بما نعرف وبما يلزم فعله.",
          "Traffic is encrypted with HTTPS. Passwords are salted hashes. Cookies are HttpOnly and scoped to the site. IP addresses are never stored raw. Admin access is limited to one known account, and every admin action is written to the audit log. No system is risk-free: if a security fault affects your data, we tell you what we know and what you need to do.",
        ],
      },
    ],
  },
  {
    h: ["١١. الأطفال", "11. Children"],
    b: [
      {
        p: [
          "الخدمة ليست موجّهة لمن هم دون الثامنة عشرة. لا نجمع بياناتهم عن قصد، ومن يعلم أن طفلاً أنشأ حساباً فليبلغنا لنحذفه.",
          "The service is not aimed at anyone under eighteen. We do not knowingly collect their data. Anyone who learns that a child has created an account should tell us so we can delete it.",
        ],
      },
    ],
  },
  {
    h: ["١٢. تغييرات السياسة", "12. Changes to this policy"],
    b: [
      {
        p: [
          "عند تغيير جوهري نحدّث التاريخ أعلاه ونشعرك على البريد المسجّل. النسخة السابقة تبقى متاحة عند الطلب.",
          "On a material change we update the date above and notify you at your registered email. The previous version stays available on request.",
        ],
      },
    ],
  },
  {
    h: ["١٣. التواصل", "13. Contact"],
    b: [
      {
        p: [
          `لسؤال عن بياناتك: ${CONTACT_LINK}. وللإبلاغ عن إساءة أو طلب حذف: <a href="/abuse">صفحة البلاغات</a>.`,
          `Questions about your data: ${CONTACT_LINK}. To report abuse or ask for deletion, use the <a href="/abuse">report page</a>.`,
        ],
      },
      { raw: [operatorLineAr(), operatorLineEn()] },
    ],
  },
];

export function privacy(ctx) {
  return doc(ctx, {
    title: (ctx.texts && ctx.texts['legal.privacy.title']) || (ctx.locale === 'en' ? 'Privacy policy' : 'سياسة الخصوصية'),
    description:
      ctx.locale === 'en'
        ? `What ${SITE.nameEn} collects, why, how long it is kept, who sees it, and how to delete it.`
        : `ما تجمعه منصة ${SITE.name} من بيانات، ولماذا، ومدة الاحتفاظ بها، ومن يراها، وكيف تحذفها.`,
    sections: [...PRIVACY, ...PRIVACY_TAIL],
    canonicalPath: '/privacy',
  });
}

// ---------------------------------------------------------------- الاستخدام المقبول

const AUP = [
  {
    h: ["القاعدة", "The rule"],
    b: [
      {
        p: [
          `هذه السياسة تحدد ما يُحظر نشره أو توجيه رمز إليه على ${SITE.name}. كتبناها بأمثلة محددة لا بعبارات عامة، لأن العام لا يُنفَّذ. وهي جزء من <a href="/terms">شروط الاستخدام</a>.`,
          `This policy sets out what may not be published, or pointed at by a code, on ${SITE.nameEn}. It is written with concrete examples rather than general wording, because general wording cannot be enforced. It forms part of the <a href="/terms">terms of use</a>.`,
        ],
      },
      {
        p: [
          "القاعدة التي تجمع كل ما يلي: من يمسح رمزك يجب أن يفهم إلى أين يذهب، وأن يصل إلى ما توقّعه. أي استخدام يخالف هذا الفهم محظور.",
          "One rule covers everything below: the person scanning your code must understand where it goes and must arrive at what they expected. Any use that breaks that understanding is prohibited.",
        ],
      },
    ],
  },
  {
    h: ["١. التصيّد وسرقة بيانات الدخول", "1. Phishing and stolen credentials"],
    b: [
      {
        p: [
          "يُحظر إنشاء صفحة تحاكي صفحة دخول بنك أو بريد أو محفظة أو حساب حكومي، أو تجمع اسم مستخدم وكلمة مرور أو رمز تحقق أو رقم بطاقة تحت أي ذريعة: تحديث بيانات، استلام شحنة، تعويض، فتح حساب.",
          "You may not build a page that imitates a bank, mail, wallet or government sign-in page, or that collects a username, password, verification code or card number under any pretext: updating details, receiving a parcel, a refund, opening an account.",
        ],
      },
    ],
  },
  {
    h: ["٢. البرمجيات الخبيثة", "2. Malware"],
    b: [
      {
        p: [
          "يُحظر توجيه رمز إلى ملف يطلب تشغيله، أو إلى صفحة تطلب تثبيت ملف تعريف أو شهادة أو إضافة متصفح، أو إلى صفحة تستغل ثغرة لتثبيت شيء على جهاز الزائر.",
          "You may not point a code at a file that asks to be run, at a page that asks to install a profile, certificate or browser extension, or at a page that exploits a flaw to install something on the visitor's device.",
        ],
      },
    ],
  },
  {
    h: ["٣. انتحال الهوية", "3. Impersonation"],
    b: [
      {
        p: [
          "يُحظر استخدام اسم بنك أو جهة حكومية أو وزارة أو شركة توصيل أو علامة تجارية أو شعارها في صفحة أو رمز، إن لم تكن مفوَّضاً بها. ويشمل ذلك الأسماء القريبة من أسمائها في الكتابة.",
          "You may not use the name or mark of a bank, government body, ministry, delivery company or brand on a page or a code unless you are authorised to. That includes names spelled close to theirs.",
        ],
      },
    ],
  },
  {
    h: ["٤. الاحتيال المالي", "4. Financial fraud"],
    b: [
      {
        p: [
          "يُحظر إنشاء صفحة دفع لا تخص متجراً حقيقياً، أو حملة تبرعات مزيفة، أو فرصة استثمار بمكاسب مضمونة، أو طلب تحويل مالي مقابل خدمة لا وجود لها.",
          "You may not create a payment page that belongs to no real shop, a fake donation campaign, an investment offering guaranteed returns, or a request to transfer money for a service that does not exist.",
        ],
      },
    ],
  },
  {
    h: ["٥. السلع والمحتوى غير القانوني", "5. Unlawful goods and content"],
    b: [
      {
        p: [
          "يُحظر توجيه رمز إلى بيع أو ترويج: المخدرات والمؤثرات، الأسلحة، الأدوية بلا ترخيص، البيانات المسروقة، الوثائق المزوّرة، المنتجات المقلدة، أو أي سلعة يمنع بيعها القانون في بلد المشغّل أو بلد من يمسح الرمز.",
          "You may not point a code at the sale or promotion of drugs, weapons, unlicensed medicine, stolen data, forged documents, counterfeit goods, or anything whose sale the law forbids in the operator's country or the country of the person scanning.",
        ],
      },
    ],
  },
  {
    h: ["٦. القُصّر", "6. Minors"],
    b: [
      {
        p: [
          "يُحظر أي محتوى جنسي يمس القُصّر، وأي استدراج أو تواصل يهدف إلى إيذائهم، وأي محتوى موجّه إليهم بقصد الإضرار.",
          "Any sexual content involving minors is prohibited, along with any grooming or contact aimed at harming them, and any content aimed at them with intent to cause harm.",
        ],
      },
    ],
  },
  {
    h: ["٧. خصوصية الآخرين", "7. Other people's privacy"],
    b: [
      {
        p: [
          "يُحظر نشر بيانات شخص آخر بلا إذنه: عنوانه، رقمه، صوره، أو ملف معلومات عنه، أو استخدام رمز لتتبّع شخص أو التنكيل به.",
          "You may not publish another person's details without their permission, such as their address, number or photos, or a profile about them, and you may not use a code to track someone or to harass them.",
        ],
      },
    ],
  },
  {
    h: ["٨. إخفاء الوجهة والتمويه", "8. Cloaking the destination"],
    b: [
      {
        p: [
          "يُحظر أن يُظهر الرمز أو صفحته محتوى مختلفاً لمن يمسحه بحسب جهازه أو بلده أو مصدر زيارته، بقصد إخفاء الحقيقة عن الماسح أو عن المراجع. ويُحظر التوجيه المتسلسل عبر روابط متعددة للتهرب من الحجب أو من فحص الوجهة.",
          "A code or its page may not show different content to the scanner based on their device, country or referrer in order to hide the truth from the scanner or from a reviewer. Chaining redirects through several links to evade blocking or destination checks is also prohibited.",
        ],
      },
    ],
  },
  {
    h: ["٩. التحايل على الخدمة", "9. Getting around the service"],
    b: [
      {
        p: [
          "يُحظر تجاوز حدود الخطة أو حدود المعدل، أو إنشاء حسابات متعددة للتحايل على إيقاف سابق، أو محاولة الوصول إلى بيانات حساب آخر أو إلى مسارات الإدارة.",
          "You may not exceed plan limits or rate limits, create multiple accounts to get around an earlier suspension, or attempt to reach another account's data or the admin routes.",
        ],
      },
    ],
  },
  {
    h: ["١٠. الإزعاج الجماعي", "10. Mass nuisance"],
    b: [
      {
        p: [
          "يُحظر استخدام الخدمة في رسائل جماعية غير مرغوبة، أو نشر رموز في أماكن عامة بقصد إغراق الزوار بصفحة معينة.",
          "You may not use the service for unsolicited bulk messages, or place codes in public spaces to flood visitors into a particular page.",
        ],
      },
    ],
  },
  {
    h: ["أمثلة مسموحة", "Examples that are allowed"],
    b: [
      {
        ul: [
          ["رابط لمتجرك أو موقعك، وكتالوج أصنافك بأسعارها الحقيقية.", "A link to your shop or site, and your items catalogue at its real prices."],
          ["شبكة واي فاي ضيوفك، وبطاقة عملك أو جهة الاتصال.", "Your guest Wi-Fi network, and your work or contact card."],
          ["صفحة روابط لحساباتك التي تملكها.", "A link page for accounts you own."],
          ["حملة تبرع لجهة موثقة، بشفافية عن الجهة المستفيدة.", "A donation campaign for a verified organisation, open about who receives the money."],
        ],
      },
    ],
  },
  {
    h: ["الإنفاذ", "Enforcement"],
    b: [
      {
        p: [
          "عند ثبوت مخالفة، وبحسب جسامتها: صفحة تحذير قبل التحويل، أو حجب المضيف في قائمة الحجب، أو إيقاف الرمز، أو تعليق الحساب. في حالات التصيّد والاحتيال نتحرك بلا إشعار مسبق.",
          "When a breach is established, depending on its severity: a warning page before the redirect, blocking the host, stopping the code, or suspending the account. In cases of phishing and fraud we act without prior notice.",
        ],
      },
      {
        p: [
          "لا نراجع كل رمز قبل نشره، فالخدمة تعمل بلا مراجعة مسبقة. لكن البلاغات تُراجَع، والرمز المُبلَّغ عنه قد يُوقف قبل اكتمال المراجعة إذا كانت المؤشرات واضحة.",
          "We do not review every code before it goes live; the service runs without pre-moderation. Reports are reviewed, though, and a reported code may be stopped before the review finishes when the signs are clear.",
        ],
      },
    ],
  },
  {
    h: ["الاستئناف", "Appeals"],
    b: [
      {
        p: [
          "إن أُوقف رمزك أو حُجب حسابك وترى أن ذلك خطأ، أرسل استئنافاً من <a href=\"/abuse\">صفحة البلاغات</a> واذكر رقم البلاغ أو بريد الحساب. نستهدف الرد خلال خمسة أيام عمل. الإيقاف المؤقت لأسباب أمنية قد يبقى حتى تنتهي المراجعة.",
          "If your code was stopped or your account blocked and you believe that is wrong, send an appeal through the <a href=\"/abuse\">report page</a> with the report number or the account email. We aim to answer within five working days. A temporary security stop may remain until the review finishes.",
        ],
      },
    ],
  },
  {
    h: ["الإبلاغ", "Reporting"],
    b: [
      {
        p: [
          `إن صادفت رمزاً على هذه المنصة يقود إلى تصيّد أو احتيال أو محتوى محظور، أبلغ عنه من <a href="/abuse">صفحة البلاغات</a> أو على ${ABUSE_LINK}. البلاغ لا يحتاج حساباً.`,
          `If you come across a code on this platform that leads to phishing, fraud or prohibited content, report it through the <a href="/abuse">report page</a> or at ${ABUSE_LINK}. Reporting needs no account.`,
        ],
      },
      { raw: [operatorLineAr(), operatorLineEn()] },
    ],
  },
];

export function acceptableUse(ctx) {
  return doc(ctx, {
    title: (ctx.texts && ctx.texts['legal.abuse.title']) || (ctx.locale === 'en' ? 'Acceptable use policy' : 'سياسة الاستخدام المقبول'),
    description:
      ctx.locale === 'en'
        ? `What is not allowed on ${SITE.nameEn}: phishing, malware, impersonation, fraud, unlawful content and cloaked destinations, and how we enforce it.`
        : `ما يُحظر على منصة ${SITE.name}: التصيّد، البرمجيات الخبيثة، الانتحال، الاحتيال، المحتوى غير القانوني، وإخفاء الوجهة. وكيف نُنفّذ ذلك.`,
    sections: AUP,
    canonicalPath: '/acceptable-use',
  });
}
