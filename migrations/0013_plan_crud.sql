-- شروط الخطة ومصدرها: نص الشروط بلغتين، ووقت الزرع الأول.
-- الزرع يحدث مرة واحدة حين يكون الجدول فارغاً، والوقت المسجّل هنا هو ما يميّز
-- «خطة جاءت من البذرة» عن «خطة عدّلها المشغّل بعدها».
ALTER TABLE plans ADD COLUMN terms_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE plans ADD COLUMN terms_en TEXT NOT NULL DEFAULT '';
ALTER TABLE plans ADD COLUMN seeded_at TEXT;
