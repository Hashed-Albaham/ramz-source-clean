-- ترحيل 0010: تصميم الرمز ونص الإطار. مولَّد من DESIGN_SCHEMA.

ALTER TABLE codes ADD COLUMN design TEXT;

ALTER TABLE users ADD COLUMN frame_text_ar TEXT NOT NULL DEFAULT '';

ALTER TABLE users ADD COLUMN frame_text_en TEXT NOT NULL DEFAULT '';
