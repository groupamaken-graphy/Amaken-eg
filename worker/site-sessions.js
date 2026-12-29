// Sessions added from the admin panel.
//
// The site's sessions live in public/assets/js/amaken-data.js, which is a file
// in the repository: adding one used to mean editing code and pushing. This
// module keeps new sessions in the same D1 database the panel already uses,
// and hands them to the page exactly like the file ones, so a session added
// here gets the same card, page, place link and photographer as one built by hand.
//
// Nothing is visible on the site until its status is "published".
import { SEO } from "./seo-data.js";

const STATUSES = new Set(["draft", "published"]);
let schemaReady = false;

export async function ensureSiteSessionsTable(env) {
  if (schemaReady || !env?.DB) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS site_sessions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      place_id TEXT NOT NULL DEFAULT '',
      photographer TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      area TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      image_folder TEXT NOT NULL DEFAULT '',
      photo_files TEXT NOT NULL DEFAULT '[]',
      hero_photo TEXT NOT NULL DEFAULT '',
      booking_phone TEXT NOT NULL DEFAULT '',
      packages TEXT NOT NULL DEFAULT '[]',
      drive_link TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      couple_confirmed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_sessions_status ON site_sessions (status, created_at)").run();
  /* «المناسبة»: حقل في اللوحة، وفاضي = مفيش وسم مناسبة على الجلسة. */
  try {
    await env.DB.prepare("SELECT occasion FROM site_sessions LIMIT 1").first();
  } catch {
    try {
      await env.DB.prepare("ALTER TABLE site_sessions ADD COLUMN occasion TEXT NOT NULL DEFAULT ''").run();
    } catch {}
  }
  schemaReady = true;
}

const parseList = (value, fallback = []) => {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

function photos(row) {
  const files = parseList(row.photo_files);
  const hero = row.hero_photo && files.includes(row.hero_photo) ? row.hero_photo : files[0];
  return { files, hero: hero || "" };
}

/** The shape the admin panel edits and shows. */
export function siteSessionApi(row) {
  const { files, hero } = photos(row);
  return {
    id: row.id,
    name: row.name,
    placeId: row.place_id,
    photographer: row.photographer,
    kind: row.kind,
    category: row.category,
    area: row.area,
    coordinates: row.latitude === null || row.longitude === null ? null : [row.latitude, row.longitude],
    imageFolder: row.image_folder,
    photoFiles: files,
    heroPhoto: hero,
    bookingPhone: row.booking_phone,
    packages: parseList(row.packages),
    driveLink: row.drive_link,
    occasion: row.occasion || "",
    status: row.status,
    coupleConfirmed: Boolean(row.couple_confirmed),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/** The shape app.js already knows from amaken-data.js. */
export function siteSessionSite(row) {
  const { files, hero } = photos(row);
  const session = {
    id: row.id,
    placeId: row.place_id,
    name: row.name,
    area: row.area,
    category: row.category,
    kind: row.kind,
    photographer: row.photographer,
    imageFolder: row.image_folder,
    photoFiles: hero ? [hero, ...files.filter(file => file !== hero)] : files,
    addedFromPanel: true
  };
  if (row.occasion) session.occasion = row.occasion;
  if (row.latitude !== null && row.longitude !== null) {
    session.coordinates = [row.latitude, row.longitude];
    session.map = "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(row.latitude + "," + row.longitude);
  }
  if (/^20[0-9]{10}$/.test(row.booking_phone)) session.booking = { phone: row.booking_phone };
  const packages = parseList(row.packages);
  if (packages.length) session.packages = packages;
  return session;
}

let cache = { at: 0, list: [] };
export function invalidateSessionCache() {
  cache = { at: 0, list: [] };
}

export async function loadPublishedSessions(env) {
  if (!env?.DB) return [];
  if (Date.now() - cache.at < 30000) return cache.list;
  try {
    await ensureSiteSessionsTable(env);
    const { results } = await env.DB.prepare(
      "SELECT * FROM site_sessions WHERE status = 'published' ORDER BY created_at ASC, rowid ASC"
    ).all();
    cache = { at: Date.now(), list: (results || []).map(siteSessionSite) };
  } catch {
    cache = { at: Date.now(), list: [] };
  }
  return cache.list;
}

/** Published sessions, injected before app.js so the page renders them with the rest. */
export function sessionsScript(list) {
  if (!list || !list.length) return "";
  const json = JSON.stringify(list).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
  return '<script>window.AMAKEN_DB_SESSIONS=' + json + ";</script>";
}

const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

/** Head tags for a session that exists only in the database. */
export async function sessionRouteMeta(path, env) {
  const match = /^\/sessions\/([a-zA-Z0-9_-]{1,64})\/$/.exec(path);
  if (!match || SEO.routes[path]) return null;
  const list = await loadPublishedSessions(env);
  const session = list.find(item => item.id === match[1]);
  if (!session) return null;
  const photographer = session.photographer || "إبراهيم مطر";
  const place = session.name;
  const first = session.photoFiles[0];
  return {
    title: place + " | " + photographer + " — Amaken",
    description: "جلسة تصوير في " + place + " مع المصور " + photographer + ". صور الجلسة وطريقة الحجز على أماكن.",
    image: first ? "/images/sessions/" + session.imageFolder + "/" + encodeURIComponent(first) : "",
    type: "session",
    jsonld: []
  };
}

/* ─────────── validation ─────────── */

const PHOTO_NAME = /^[^/\\\u0000-\u001f]{1,160}$/;
const FOLDER = /^[a-z0-9][a-z0-9-]{0,59}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,63}$/;
const text = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function normalizePhone(value) {
  const digits = String(value ?? "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (/^01[0-9]{9}$/.test(digits)) return "2" + digits;          // 01069216204 -> 201069216204
  if (/^201[0-9]{9}$/.test(digits)) return digits;
  if (/^1[0-9]{9}$/.test(digits)) return "20" + digits;
  return null;                                                    // not an Egyptian mobile
}

async function validate(body, env, currentId) {
  const name = text(body?.name, 80);
  if (name.length < 2) return { error: "اكتب اسم الجلسة (حرفين على الأقل)." };

  const placeId = text(body?.placeId, 64);
  const place = placeId
    ? await env.DB.prepare("SELECT id, name, category, area, latitude, longitude, published FROM admin_places WHERE id = ? LIMIT 1").bind(placeId).first()
    : null;
  if (!place) return { error: "اختار المكان الأول." };
  if (!place.published) return { error: "المكان ده مش منشور على الموقع. انشره الأول من قسم الأماكن، وبعدين اربط الجلسة بيه." };

  const photographer = text(body?.photographer, 60);
  if (photographer.length < 2) return { error: "اكتب اسم المصور." };

  const folder = text(body?.imageFolder, 60);
  if (folder && !FOLDER.test(folder)) return { error: "مجلد الصور غير صالح." };

  const rawPhotos = Array.isArray(body?.photoFiles) ? body.photoFiles : [];
  const photoFiles = rawPhotos.map(file => text(file, 160)).filter(file => PHOTO_NAME.test(file));
  if (photoFiles.length !== rawPhotos.length) return { error: "في اسم صورة غير صالح." };
  if (photoFiles.length > 400) return { error: "عدد الصور أكبر من المسموح." };
  const hero = text(body?.heroPhoto, 160);
  const heroPhoto = photoFiles.includes(hero) ? hero : (photoFiles[0] || "");

  const phone = normalizePhone(body?.bookingPhone);
  if (phone === null) return { error: "رقم الواتساب لازم يكون موبايل مصري (مثال 01012345678)." };

  const packages = [];
  if (body?.showPackages) {
    for (const item of (Array.isArray(body?.packages) ? body.packages : []).slice(0, 6)) {
      const packageName = text(item?.name, 40);
      const price = text(item?.price, 7).replace(/[^0-9]/g, "");
      if (!packageName || !price) continue;
      const features = (Array.isArray(item?.features) ? item.features : [])
        .map(feature => text(feature, 60)).filter(Boolean).slice(0, 6);
      packages.push({ name: packageName, price, features, note: text(item?.note, 80) });
    }
    if (!packages.length) return { error: "لو عرض الباقات مفتوح، لازم باقة واحدة على الأقل باسم وسعر." };
  }

  const occasion = text(body?.occasion, 40);
  const status = STATUSES.has(body?.status) ? body.status : "draft";
  const coupleConfirmed = Boolean(body?.coupleConfirmed);

  if (status === "published") {
    if (!photoFiles.length || !folder) return { error: "مش هينفع تنشر من غير صور. اربط مجلد الصور الأول." };
    if (!coupleConfirmed) return { error: "لازم تأكد إن صور الجلسة لعروسين واحد بس قبل النشر." };
    const probe = await env.ASSETS.fetch(
      new Request("https://assets.local/images/sessions/" + folder + "/" + encodeURIComponent(heroPhoto))
    ).catch(() => null);
    if (!probe || !probe.ok) return { error: "الصور مش موجودة على الموقع. ارفع الصور الأول وبعدين انشر." };
  }

  return {
    value: {
      name,
      placeId: place.id,
      photographer,
      kind: text(body?.kind, 40) || "PHOTOGRAPHY SESSION",
      category: place.category || "",
      area: text(place.area, 300),
      latitude: place.latitude,
      longitude: place.longitude,
      imageFolder: folder,
      photoFiles,
      heroPhoto,
      bookingPhone: phone,
      occasion,
      packages,
      driveLink: text(body?.driveLink, 300),
      status,
      coupleConfirmed
    }
  };
}

async function slugTaken(slug, env, currentId) {
  if (slug === currentId) return false;
  if (SEO.routes["/sessions/" + slug + "/"]) return true;
  const row = await env.DB.prepare("SELECT id FROM site_sessions WHERE id = ? LIMIT 1").bind(slug).first();
  return Boolean(row);
}

function newSlug() {
  const random = crypto.getRandomValues(new Uint8Array(5));
  return "s-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");
}

/* ─────────── تعديل المناسبة على جلسات الكود ───────────
   جلسات الموقع الأساسية بتتدار من الكود. اللوحة ما بتغيّرش فيها حاجة غير
   المناسبة، وبتكتبها في صف override مربوط بمعرّف الجلسة. الموقع بيقرأ:
   override اللوحة ← وإلا قيمة الكود ← وإلا ما يظهرش سطر. */
let overrideCache = { at: 0, map: {} };
export function invalidateOverrideCache() {
  overrideCache = { at: 0, map: {} };
}

export async function ensureSessionOverridesTable(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS session_overrides (" +
    "session_id TEXT PRIMARY KEY, occasion TEXT NOT NULL DEFAULT '', " +
    "updated_at TEXT NOT NULL DEFAULT (datetime('now')))"
  ).run();
}

export async function loadSessionOverrides(env) {
  if (!env?.DB) return {};
  if (Date.now() - overrideCache.at < 30000) return overrideCache.map;
  try {
    await ensureSessionOverridesTable(env);
    const { results } = await env.DB.prepare("SELECT session_id, occasion FROM session_overrides").all();
    const map = {};
    for (const row of results || []) if (row.occasion) map[row.session_id] = row.occasion;
    overrideCache = { at: Date.now(), map };
  } catch {
    overrideCache = { at: Date.now(), map: {} };
  }
  return overrideCache.map;
}

/** Overrides, injected before app.js on any page that renders session cards. */
export function overridesScript(map) {
  const keys = Object.keys(map || {});
  if (!keys.length) return "";
  const json = JSON.stringify(map).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
  return '<script>window.AMAKEN_SESSION_OVERRIDES=' + json + ";</script>";
}

/* ─────────── API ─────────── */

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

export async function handleSiteSessionsApi(request, env, deps) {
  const { validSession, sameOrigin } = deps;
  const url = new URL(request.url);
  if (!env.DB) return reply({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureSiteSessionsTable(env);

  const session = await validSession(request, env);
  if (!session) return reply({ error: "يلزم تسجيل الدخول." }, 401);
  if (request.method !== "GET" && !sameOrigin(request)) return reply({ error: "طلب غير مسموح." }, 403);

  /* المناسبة على جلسات الكود: قراءة القائمة، حفظ قيمة، ومسحها. */
  if (url.pathname === "/api/admin/session-overrides" && request.method === "GET") {
    await ensureSessionOverridesTable(env);
    const { results } = await env.DB.prepare(
      "SELECT session_id, occasion FROM session_overrides ORDER BY session_id ASC"
    ).all();
    return reply({ overrides: (results || []).map(row => ({ id: row.session_id, occasion: row.occasion })) });
  }

  const overrideMatch = /^\/api\/admin\/session-overrides\/([a-zA-Z0-9_-]{1,64})$/.exec(url.pathname);
  if (overrideMatch) {
    const id = overrideMatch[1];
    await ensureSessionOverridesTable(env);
    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM session_overrides WHERE session_id = ?").bind(id).run();
      invalidateOverrideCache();
      return reply({ ok: true, override: { id, occasion: "" } });
    }
    if (request.method !== "PUT") return reply({ error: "الطريقة غير مدعومة." }, 405);
    let body;
    try { body = await request.json(); } catch { return reply({ error: "بيانات الطلب غير صحيحة." }, 400); }
    const occasion = text(body?.occasion, 40);
    if (!occasion) {
      await env.DB.prepare("DELETE FROM session_overrides WHERE session_id = ?").bind(id).run();
    } else {
      await env.DB.prepare(
        "INSERT INTO session_overrides (session_id, occasion, updated_at) VALUES (?, ?, datetime('now')) " +
        "ON CONFLICT(session_id) DO UPDATE SET occasion = excluded.occasion, updated_at = datetime('now')"
      ).bind(id, occasion).run();
    }
    invalidateOverrideCache();
    return reply({ ok: true, override: { id, occasion } });
  }

  if (url.pathname === "/api/admin/sessions" && request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT * FROM site_sessions ORDER BY created_at DESC, rowid DESC").all();
    return reply({ sessions: (results || []).map(siteSessionApi) });
  }

  if (url.pathname === "/api/admin/sessions" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return reply({ error: "بيانات الطلب غير صحيحة." }, 400); }
    const checked = await validate(body, env, null);
    if (checked.error) return reply({ error: checked.error }, 400);
    let id = text(body?.id, 64);
    if (id && !SLUG.test(id)) return reply({ error: "الرابط لازم يكون حروف إنجليزي وأرقام وشرطات." }, 400);
    if (id && await slugTaken(id, env, null)) return reply({ error: "الرابط ده مستخدم بالفعل." }, 400);
    if (!id) {
      do { id = newSlug(); } while (await slugTaken(id, env, null));
    }
    const value = checked.value;
    await env.DB.prepare(
      "INSERT INTO site_sessions (id, name, place_id, photographer, kind, category, area, latitude, longitude, image_folder, photo_files, hero_photo, booking_phone, packages, drive_link, occasion, status, couple_confirmed) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(
      id, value.name, value.placeId, value.photographer, value.kind, value.category, value.area,
      value.latitude, value.longitude, value.imageFolder, JSON.stringify(value.photoFiles), value.heroPhoto,
      value.bookingPhone, JSON.stringify(value.packages), value.driveLink, value.occasion || "", value.status,
      value.coupleConfirmed ? 1 : 0
    ).run();
    invalidateSessionCache();
    const row = await env.DB.prepare("SELECT * FROM site_sessions WHERE id = ? LIMIT 1").bind(id).first();
    return reply({ ok: true, session: siteSessionApi(row) }, 201);
  }

  const match = /^\/api\/admin\/sessions\/([a-zA-Z0-9_-]{1,64})$/.exec(url.pathname);
  if (!match) return reply({ error: "الجلسة غير موجودة." }, 404);

  if (request.method === "DELETE") {
    const result = await env.DB.prepare("DELETE FROM site_sessions WHERE id = ?").bind(match[1]).run();
    invalidateSessionCache();
    if ((result.meta?.changes || 0) !== 1) return reply({ error: "الجلسة غير موجودة." }, 404);
    return reply({ ok: true });
  }

  if (request.method !== "PUT") return reply({ error: "الطريقة غير مدعومة." }, 405);
  let body;
  try { body = await request.json(); } catch { return reply({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const checked = await validate(body, env, match[1]);
  if (checked.error) return reply({ error: checked.error }, 400);
  const value = checked.value;
  const result = await env.DB.prepare(
    "UPDATE site_sessions SET name = ?, place_id = ?, photographer = ?, kind = ?, category = ?, area = ?, latitude = ?, longitude = ?, " +
    "image_folder = ?, photo_files = ?, hero_photo = ?, booking_phone = ?, packages = ?, drive_link = ?, occasion = ?, status = ?, couple_confirmed = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(
    value.name, value.placeId, value.photographer, value.kind, value.category, value.area,
    value.latitude, value.longitude, value.imageFolder, JSON.stringify(value.photoFiles), value.heroPhoto,
    value.bookingPhone, JSON.stringify(value.packages), value.driveLink, value.occasion || "", value.status,
    value.coupleConfirmed ? 1 : 0, match[1]
  ).run();
  invalidateSessionCache();
  if ((result.meta?.changes || 0) !== 1) return reply({ error: "الجلسة غير موجودة." }, 404);
  const row = await env.DB.prepare("SELECT * FROM site_sessions WHERE id = ? LIMIT 1").bind(match[1]).first();
  return reply({ ok: true, session: siteSessionApi(row) });
}
