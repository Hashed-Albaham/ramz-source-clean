-- إحصاء مجمّع لكل رمز في اليوم: عدّادات الأجهزة والمصادر، وأول وآخر وقت.
-- لم يبقَ جدول مسحات فردية: صف اليوم هو السجل، والعدّ الشهري في صف الرمز.
ALTER TABLE scan_daily ADD COLUMN devices TEXT NOT NULL DEFAULT '{}';
ALTER TABLE scan_daily ADD COLUMN sources TEXT NOT NULL DEFAULT '{}';
ALTER TABLE scan_daily ADD COLUMN first_at TEXT NOT NULL DEFAULT '';
ALTER TABLE scan_daily ADD COLUMN last_at TEXT NOT NULL DEFAULT '';
