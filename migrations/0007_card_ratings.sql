-- تقييم الكروت: نجمة (١-٥) وقلب للمفضلة.
-- مفيش حسابات، فالصوت مربوط بجهاز: صف واحد لكل (كارت + معرّف الجهاز)،
-- ولو صاحبه رجع يغيّر تقييمه بنحدّث نفس الصف بدل ما نضيف صوت جديد.
CREATE TABLE IF NOT EXISTS card_votes (
  card_key TEXT NOT NULL,
  device TEXT NOT NULL,
  stars INTEGER,
  heart INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (card_key, device)
);
CREATE INDEX IF NOT EXISTS card_votes_card ON card_votes (card_key);

-- عدّاد يومي بسيط لكل جهاز، عشان جهاز واحد ميعملش آلاف التصويتات.
CREATE TABLE IF NOT EXISTS rating_writes (
  device TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device, day)
);
