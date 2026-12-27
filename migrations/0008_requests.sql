-- طلبات الزوار من الفورمات: «اتفق مع المصور»، «اتفق مع المكان»، والحجوزات.
-- كل طلب بيتحفظ هنا الأول وبعدها بيتبعت إيميل لصاحب الموقع، عشان لو البريد وقع
-- الطلب مايضيعش (الكرون بيحاول تاني، والتنبيهات بتقول لو لسه فيه إيميل مابعتش).
CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  place_id TEXT NOT NULL DEFAULT '',
  place_label TEXT NOT NULL DEFAULT '',
  session_id TEXT NOT NULL DEFAULT '',
  session_label TEXT NOT NULL DEFAULT '',
  photographer TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL DEFAULT '',
  time_label TEXT NOT NULL DEFAULT '',
  package TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  booking_id TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'pending',
  email_error TEXT NOT NULL DEFAULT '',
  tries INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_requests_time ON requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_email ON requests (email_status, tries);
