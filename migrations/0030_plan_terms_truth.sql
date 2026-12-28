-- نص شروط الخطط على الإنتاج كان يبيع ما لا يفرضه المنتج:
--   «التحليلات 365 يوماً» (والحقيقة: تفصيلية 90 يوماً + مجاميع 13 شهراً، من maintenance.js)
--   «مقعدين» و«خمسة مقاعد» (ولا شاشة مقاعد ولا فريق في المنتج)
--   «ومسح بلا حد يومي» في المجانية (وسقف المسحات الشهري مفروض في plan.scanLimit)
-- هذا الترحيل يوحّد النصوص مع السلوك. النسخة السابقة محفوظة في التعليق للرجوع:
--   pro:       «تشمل الصور، والتحليلات 365 يوماً، ومقعدين. تُفعَّل بعد تأكيد الدفع عبر واتساب. مهلة التخفيض 14 يوماً مرة واحدة في السنة، والزائد يُوقف مؤقتاً ولا يُحذف.»
--   business:  «تشمل كل ما في الاحتراف، والتحليلات 1095 يوماً، وخمسة مقاعد. تُفعَّل بعد تأكيد الدفع عبر واتساب. مهلة التخفيض 14 يوماً مرة واحدة في السنة.»
--   free:      «رموز دائمة بلا تاريخ انتهاء، ومسح بلا حد يومي. لا تشمل الصور ولا رفع الملفات. يبقى الرمز يعمل ما دام الحساب قائماً.»

UPDATE plans SET
  terms_ar = 'رموز دائمة بلا تاريخ انتهاء، وحتى سقف المسحات الشهري المعروض. لا تشمل الصور ولا رفع الملفات. يبقى الرمز يعمل ما دام الحساب قائماً.',
  terms_en = 'Permanent codes with no expiry, up to the monthly scan cap shown. Images and file uploads are not included. Codes stay active while the account exists.'
WHERE key = 'free';

UPDATE plans SET
  terms_ar = 'تشمل الصور، وتحليلات تفصيلية 90 يوماً ومجاميع يومية 13 شهراً. تُفعَّل بعد تأكيد الدفع عبر واتساب. مهلة التخفيض 14 يوماً مرة واحدة في السنة، والزائد يُوقف مؤقتاً ولا يُحذف.',
  terms_en = 'Includes images, 90 days of detailed analytics and 13 months of daily totals. Activated after payment is confirmed on WhatsApp. Downgrade grace is 14 days, once a year; excess codes are paused, never deleted.'
WHERE key = 'pro';

UPDATE plans SET
  terms_ar = 'تشمل كل ما في الاحتراف، وتحليلات تفصيلية 90 يوماً ومجاميع يومية 13 شهراً. تُفعَّل بعد تأكيد الدفع عبر واتساب. مهلة التخفيض 14 يوماً مرة واحدة في السنة.',
  terms_en = 'Includes everything in Pro, plus 90 days of detailed analytics and 13 months of daily totals. Activated after payment is confirmed on WhatsApp. Downgrade grace is 14 days, once a year.'
WHERE key = 'business';
