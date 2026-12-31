-- مميزات المكان وقواعده وشارة «مكان متأكد» (٣١ ديسمبر ٢٠٢٦).
-- العمودين features و rules بيخزّنوا JSON صغير: features {naturalLight, indoor, outdoor,
-- dressing, parking, ac, capacity} و rules {allowed, banned, conditions}.
-- verified مقفول افتراضيًا، ومحدش بيفتحه غير مسعد من اللوحة.
ALTER TABLE admin_places ADD COLUMN features TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_places ADD COLUMN rules TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_places ADD COLUMN verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1));

-- القيم الافتراضية للمميزات: من كلام الموقع نفسه عن المكان (أوصاف PLACE_INTROS)، مش تخمين.
-- بتتزرع مرة واحدة بس (content_seed)، وبعد كده اللوحة هي المصدر.
CREATE TABLE IF NOT EXISTS content_seed (
  key TEXT PRIMARY KEY,
  done_at TEXT NOT NULL DEFAULT (datetime('now'))
);
