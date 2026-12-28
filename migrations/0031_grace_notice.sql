-- تذكير قبل انتهاء المهلة: عمود واحد يمنع تكرار الرسالة للمهلة نفسها.
-- القيمة = grace_ends_at التي أُرسل التذكير لأجلها، فإن تغيّرت المهلة عاد التذكير.
ALTER TABLE users ADD COLUMN grace_notice_at TEXT NOT NULL DEFAULT '';
