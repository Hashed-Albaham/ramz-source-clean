-- بنود الخطط التي يحتاجها محرك التسعير: المسحات ومدة التحليلات والمقاعد
-- والدومينات. أعمدة تُضاف بقيمها الافتراضية، بلا تغيير أي سعر أو حد منشور:
-- القيم أدناه هي ما ينص عليه سلّم الخطط المنشور (0/3/7/19).
ALTER TABLE plans ADD COLUMN scans INTEGER NOT NULL DEFAULT 5000;
ALTER TABLE plans ADD COLUMN analytics_days INTEGER NOT NULL DEFAULT 30;
ALTER TABLE plans ADD COLUMN seats INTEGER NOT NULL DEFAULT 1;
ALTER TABLE plans ADD COLUMN domains INTEGER NOT NULL DEFAULT 0;

-- سلّم اليوم: البداية، والاحترافية، والأعمال. ما لم يُذكر يبقى على الافتراضي
-- (وهو المجانية: 5,000 مسحة، 30 يوماً، مقعد واحد، بلا دومين).
UPDATE plans SET scans = 100000, analytics_days = 90 WHERE key = 'starter';
UPDATE plans SET scans = 500000, analytics_days = 365, seats = 2, domains = 1 WHERE key = 'pro';
UPDATE plans SET scans = 2000000, analytics_days = 1095, seats = 5, domains = 3 WHERE key = 'business';
