CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  place_name TEXT NOT NULL,
  address TEXT NOT NULL,
  location TEXT NOT NULL,
  person_name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  drive_link TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_submissions_status_time
  ON submissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_ip_time
  ON submissions (ip_hash, created_at);
