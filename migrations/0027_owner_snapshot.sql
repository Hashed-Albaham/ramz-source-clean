-- بصمة مالك الرمز وقت القرار: شرط «تغيّر المالك» في إعادة النشر يحتاج
-- مقارنةً بما كان، لا بما هو الآن. إضافي بالكامل، لا صف يُعاد كتابته.
ALTER TABLE moderation_actions ADD COLUMN owner_id_snapshot INTEGER;
