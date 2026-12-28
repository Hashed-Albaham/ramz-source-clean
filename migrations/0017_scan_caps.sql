-- سقف المسحات الشهري لكل رمز: العدّ لا يتوقف فوق السقف، بل يُعلَّم الحساب
-- ويستمر العدّ. الشهر يُحفظ على الرمز نفسه، فيُصفَّر العدّ الشهري عند تغيّر
-- الشهر بلا مهمة صيانة ولا قراءة إضافية.
ALTER TABLE codes ADD COLUMN month_key TEXT NOT NULL DEFAULT '';
ALTER TABLE codes ADD COLUMN month_scans INTEGER NOT NULL DEFAULT 0;
ALTER TABLE codes ADD COLUMN cap_hit_at TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN scan_flagged_at TEXT NOT NULL DEFAULT '';
