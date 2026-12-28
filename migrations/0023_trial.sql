-- تجربة مجانية مرة واحدة لكل حساب: تاريخ استعمالها لا يُمحى، وتاريخ نهايتها
-- يقود العودة التلقائية إلى الخطة المجانية. المدة في settings كي تُعدَّل بلا نشر.
ALTER TABLE users ADD COLUMN trial_ends_at TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN trial_used_at TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_users_trial_ends ON users(trial_ends_at);
INSERT INTO settings (key, value) VALUES ('trial_days', '1') ON CONFLICT(key) DO NOTHING;
