-- ترحيل 0012: هل تُفهرس صفحة الرمز المستضافة (/p/<slug>)؟
-- الافتراضي: نعم، فالصفحة مثال حقيقي يستحق الظهور. وصاحب الرمز يوقفها إن أراد.
ALTER TABLE codes ADD COLUMN indexed INTEGER NOT NULL DEFAULT 1;
