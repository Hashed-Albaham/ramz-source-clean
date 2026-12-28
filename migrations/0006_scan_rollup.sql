-- ترحيل 0006: ترحيل المسحات اليومي (scan_daily).
-- مولَّد من ROLLUP_SCHEMA في src/lib/schema.js.

CREATE TABLE IF NOT EXISTS scan_daily (
    code_id INTEGER NOT NULL REFERENCES codes(id),
    day     TEXT    NOT NULL,
    scans   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (code_id, day)
  );

CREATE INDEX IF NOT EXISTS idx_scandaily_day ON scan_daily(day);
