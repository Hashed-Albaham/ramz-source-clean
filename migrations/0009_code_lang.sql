-- ترحيل 0009: لغة الصفحة المستضافة لكل رمز. مولَّد من CODE_LANG_SCHEMA.

ALTER TABLE codes ADD COLUMN lang TEXT NOT NULL DEFAULT 'ar';
