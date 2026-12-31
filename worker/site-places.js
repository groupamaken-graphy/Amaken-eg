/**
 * أماكن اللوحة بقت جزء من بيانات الموقع نفسه.
 * اللوحة بتكتب في جدول admin_places، والصفحات بتقرا منه هنا وتحقنه قبل app.js،
 * فمصدر الأماكن واحد: أي تعديل في «إدارة الأماكن» بيظهر على الموقع في نفس اللحظة.
 * البيانات اللي في الملف (الصور، الباقات، الأقسام) بتفضل زي ما هي، واللوحة بتحكم
 * الاسم والمنطقة والوصف والتصنيف والإحداثيات والنشر.
 */
let cache = { at: 0, list: [] };

export function invalidatePlaceCache() {
  cache = { at: 0, list: [] };
}

export async function loadPanelPlaces(env) {
  if (!env?.DB) return [];
  if (Date.now() - cache.at < 30000) return cache.list;
  try {
    let results;
    try {
      ({ results } = await env.DB.prepare(
        "SELECT id, name, kind, category, section_id, area, description, features, rules, verified, latitude, longitude, published FROM admin_places ORDER BY name COLLATE NOCASE"
      ).all());
    } catch {
      /* أول طلب بعد النشر ممكن يسبق إضافة الأعمدة الجديدة (بتتضاف في ensureContentSchema
         مع أول نداء للـAPI). الصفحة بتكمل ببياناتها القديمة بدل ما تفضل من غير أماكن. */
      ({ results } = await env.DB.prepare(
        "SELECT id, name, kind, category, section_id, area, description, latitude, longitude, published FROM admin_places ORDER BY name COLLATE NOCASE"
      ).all());
    }
    cache = {
      at: Date.now(),
      list: (results || []).map(row => ({
        id: row.id,
        name: row.name || "",
        kind: row.kind || "",
        category: row.category || "",
        sectionId: row.section_id || "",
        area: row.area || "",
        description: row.description || "",
        features: (() => { try { const v = JSON.parse(row.features || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } })(),
        rules: (() => { try { const v = JSON.parse(row.rules || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } })(),
        verified: Number(row.verified) === 1,
        coordinates: row.latitude === null || row.longitude === null ? null : [Number(row.latitude), Number(row.longitude)],
        published: Number(row.published) === 1
      }))
    };
  } catch {
    cache = { at: Date.now(), list: [] };
  }
  return cache.list;
}

/** نسخة اللوحة من الأماكن، قبل app.js عشان الصفحة ترسمها مع الباقي.
 *  المكان المخفي بيتبعت بعلامة الإخفاء بس (من غير اسم ولا وصف ولا إحداثيات):
 *  عشان يفضل مخفي على الصفحة، ومن غير ما تتسرّب بيانات مكان لسه مش منشور. */
export function placesScript(list) {
  if (!list || !list.length) return "";
  const payload = list.map(row => row.published === false
    ? { id: row.id, published: false }
    : row);
  const json = JSON.stringify(payload).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
  return "<script>window.AMAKEN_DB_PLACES=" + json + ";</script>";
}
