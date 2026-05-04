-- Create settings table for existing databases
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Default grace period
INSERT OR IGNORE INTO settings (key, value) VALUES ('gracePeriodDays', '3');
