-- عدّاد البلاغات المعلّقة على صف الرمز نفسه.
--
-- الغرض: مسار التحويل /r/:slug يقرأ الرمز مرة واحدة اليوم، وصفحة التحذير صارت
-- تعتمد على عدد البلاغات المعلّقة. حسابها من جدول البلاغات في كل زيارة يعني
-- استعلاماً إضافياً على كل مسحة. فالعدّاد يُحدَّث ذرّياً مع إضافة البلاغ وحسمه،
-- ويُقرأ مع الصف نفسه بلا استعلام زائد.
ALTER TABLE codes ADD COLUMN reports_pending INTEGER NOT NULL DEFAULT 0;

-- البذر: الرموز التي عليها بلاغات مفتوحة الآن تُحسب مرة واحدة عند الترحيل.
UPDATE codes SET reports_pending = (
  SELECT COUNT(*) FROM abuse_reports r WHERE r.code_id = codes.id AND r.status = 'open'
);
