-- تقييد المعدل بلا كتابة إضافية: عدّاد الدقيقة داخل صف الرمز نفسه الذي يكتب
-- عليه كل مسحة أصلاً. وحد الحساب يُقرأ مجموع رموزه في الدقيقة نفسها، بلا صف
-- عدّاد جديد. وشهر إشعار السقف على الحساب، فلا يتكرر الإشعار مع كل مسحة.
ALTER TABLE codes ADD COLUMN minute_key TEXT NOT NULL DEFAULT '';
ALTER TABLE codes ADD COLUMN minute_scans INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN scan_notice_month TEXT NOT NULL DEFAULT '';
