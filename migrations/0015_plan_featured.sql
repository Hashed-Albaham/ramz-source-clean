-- شارة «الأكثر اختياراً»: قرار المشغّل لكل خطة، مطفأ افتراضياً.
ALTER TABLE plans ADD COLUMN featured INTEGER NOT NULL DEFAULT 0;
