-- ترحيل 0026: درجات البلاغ وحسمه.
--
-- البلاغ اليوم حالة واحدة: open أو dismissed. الحوكمة تحتاج قراراً مشتقاً من
-- درجة يضبطها الأدمن لا المبلّغ، وأثراً على الرمز، وأثراً راجعاً في السجل.
-- كل الإضافات أعمدة بقيم افتراضية: لا صف قائم يُعاد كتابته.

ALTER TABLE abuse_reports ADD COLUMN severity TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN outcome TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN reviewed_by INTEGER;
ALTER TABLE abuse_reports ADD COLUMN reviewed_at TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN decision_action_id INTEGER;
ALTER TABLE abuse_reports ADD COLUMN public_note_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN public_note_en TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN notified_decision_at TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN notified_decision_status TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN closed_at TEXT NOT NULL DEFAULT '';
ALTER TABLE abuse_reports ADD COLUMN reporter_locale TEXT NOT NULL DEFAULT '';

-- قيد الدرجات الأربع: لا قيمة خامسة تدخل الجدول ولو من مسار جديد.
CREATE TRIGGER IF NOT EXISTS abuse_reports_severity_check
BEFORE INSERT ON abuse_reports
WHEN NEW.severity NOT IN ('', 'critical', 'policy', 'commercial', 'unfounded')
BEGIN
  SELECT RAISE(ABORT, 'severity must be critical, policy, commercial or unfounded');
END;

CREATE TRIGGER IF NOT EXISTS abuse_reports_severity_update_check
BEFORE UPDATE OF severity ON abuse_reports
WHEN NEW.severity NOT IN ('', 'critical', 'policy', 'commercial', 'unfounded')
BEGIN
  SELECT RAISE(ABORT, 'severity must be critical, policy, commercial or unfounded');
END;

-- فهرس الطابور: البلاغات المفتوحة الأقدم أولاً، وفهرس لكل رمز لمضاعفة البلاغ.
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON abuse_reports(status, created_at);
CREATE INDEX IF NOT EXISTS idx_reports_slug ON abuse_reports(slug);
