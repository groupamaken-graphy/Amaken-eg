-- حالة محادثات بوت الواتساب. البوت نفسه بيعمل الجدول لو مش موجود،
-- والملف ده للتوثيق وللتطبيق اليدوي على قاعدة الإنتاج.
CREATE TABLE IF NOT EXISTS wa_conversations (
  wa_id TEXT PRIMARY KEY,
  step TEXT NOT NULL DEFAULT 'start',
  place_id TEXT NOT NULL DEFAULT '',
  session_id TEXT NOT NULL DEFAULT '',
  package_name TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  time TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  options TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
