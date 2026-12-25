-- مواعيد جلسة بعينها بغلب مواعيد المكان.
-- جلسة إبراهيم مطر في فلامنجو وريحانة: الخميس والجمعة والاثنين بس، ميعادين (1:30 و3:30 العصر).
CREATE TABLE IF NOT EXISTS booking_session_hours (
  session_id TEXT PRIMARY KEY,
  days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
  open_min INTEGER NOT NULL,
  close_min INTEGER NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 90,
  gap_min INTEGER NOT NULL DEFAULT 30,
  step_min INTEGER NOT NULL DEFAULT 90,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO booking_session_hours (session_id, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note) VALUES
  ('flamingo', '1,4,5', 810, 1020, 90, 30, 120, 1, 'الخميس والجمعة والاثنين بس. ميعادين: 1:30 و3:30 العصر.'),
  ('rehana',   '1,4,5', 810, 1020, 90, 30, 120, 1, 'الخميس والجمعة والاثنين بس. ميعادين: 1:30 و3:30 العصر.');

-- كاش مواعيد التقويم (حجوزات الواتساب): بيتقري من الجسر وبيتحفظ لدقايق.
CREATE TABLE IF NOT EXISTS booking_calendar_cache (
  date TEXT PRIMARY KEY,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  payload TEXT NOT NULL DEFAULT '[]'
);
