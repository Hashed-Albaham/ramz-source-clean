-- إشعار المُبلِّغ: يُحفظ نجاحه أو فشله مع البلاغ، فلا يبقى صامتاً.
ALTER TABLE abuse_reports ADD COLUMN reporter_notify_status TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN reporter_notify_id TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN reporter_notify_at TEXT NOT NULL DEFAULT '';
