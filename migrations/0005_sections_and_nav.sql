-- الأقسام والقائمة العلوية: البيانات بقت في قاعدة البيانات بدل ما تكون ثابتة في الكود.
-- الـ worker بيعمل نفس الخطوات مرة واحدة لكل isolate (ensureContentSchema) عشان النشر يشتغل
-- حتى لو الـ pipeline ما طبّقش الملف ده، فالملف هنا للسجل ولو أردت تطبيقه يدويًا.

CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sections_position ON sections (position);

INSERT OR IGNORE INTO sections (id, name, position) VALUES
  ('villas-gardens', 'فيلات وحدائق', 0),
  ('halls-architecture', 'قاعات ومعمار', 1),
  ('open-air', 'أماكن مفتوحة', 2);

ALTER TABLE admin_places ADD COLUMN section_id TEXT;

UPDATE admin_places SET section_id = 'villas-gardens' WHERE category = 'فيلات وحدائق' AND section_id IS NULL;
UPDATE admin_places SET section_id = 'halls-architecture' WHERE category = 'قاعات ومعمار' AND section_id IS NULL;
UPDATE admin_places SET section_id = 'open-air' WHERE category = 'أماكن مفتوحة' AND section_id IS NULL;

CREATE TABLE IF NOT EXISTS nav_items (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('url', 'section', 'place')),
  target_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  system INTEGER NOT NULL DEFAULT 0 CHECK (system IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_nav_items_position ON nav_items (position);

INSERT OR IGNORE INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES
  ('nav-places', 'أماكن التصوير', 'url', '/#places', 0, 1, 1),
  ('nav-ibrahim', 'جلسات إبراهيم مطر', 'url', '/photographers/ibrahim-matar/', 1, 1, 1),
  ('nav-mahmoud', 'جلسات محمود عادل', 'url', '/photographers/mahmoud-adel/', 2, 1, 1),
  ('nav-share', 'شارك بجلساتك', 'url', '/share/', 3, 1, 1);
