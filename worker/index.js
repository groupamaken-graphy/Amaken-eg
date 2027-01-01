import { handleSeo } from "./seo.js";
import { handleBookingApi, releaseExpiredBookings, recordCronHeartbeat, BOOKING_CONFIG, BOOKING_MIN_LEAD_MS } from "./bookings.js";
import { handleWhatsAppWebhook, handleWhatsAppHealth } from "./whatsapp.js";
import { FACTS_PLACES, FACTS_SESSIONS, HIDDEN_PLACES, FACTS_PLACE_STYLES, FACTS_PLACE_STYLE } from "./facts-data.js";
import { STYLE_PAGES } from "./style-pages-data.js";
import { handleSiteSessionsApi, loadPublishedSessions } from "./site-sessions.js";
import { handleReminderSignup, handleRemindersApi } from "./reminders.js";
import { handleGuestShotsApi } from "./guest-shots.js";
import { SEO } from "./seo-data.js";
import { handleBackupApi, createBackup } from "./backup.js";
import { handleLiveCheckApi } from "./live-check.js";
import { handleSiteCheckApi, runSiteCheckSlice } from "./site-check.js";
import { handleBlocksApi } from "./calendar-blocks.js";
import { recordEvent, statsSummary } from "./stats.js";
import { bookingReport } from "./reports.js";
import { handlePublishPlanApi } from "./publish-plan.js";
import { handleContributionsApi } from "./contributions.js";
import { handleRatingsApi } from "./ratings.js";
import { handleRequestsApi, retryPendingRequests, recordAndSendRequest } from "./requests.js";

import { COOKIE, SESSION_SECONDS, encoder, json, bytesToBase64Url, base64UrlToBytes, hmac, safeEqual, cookieValue, readSessionToken, validSession, cookieHeader, sameOrigin, hashIp } from "./http.js";

async function login(request, env) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (
    typeof env.ADMIN_PASSWORD !== "string" ||
    env.ADMIN_PASSWORD.length < 16 ||
    typeof env.SESSION_SECRET !== "string" ||
    env.SESSION_SECRET.length < 32 ||
    !env.DB
  ) {
    return json({ error: "إعدادات الدخول غير مكتملة أو لا تحقق الحد الأدنى للأمان." }, 503);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length < 16 || password.length > 256) {
    return json({ error: "كلمة المرور يجب أن تكون بين 16 و256 حرفًا." }, 400);
  }

  const submitted = await crypto.subtle.digest("SHA-256", encoder.encode(password));
  const configured = await crypto.subtle.digest("SHA-256", encoder.encode(env.ADMIN_PASSWORD));
  const accepted = safeEqual(new Uint8Array(submitted), new Uint8Array(configured));
  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET);

  // One conditional INSERT performs the limit check and write atomically in SQLite.
  const attempt = await env.DB.prepare(`
    INSERT INTO admin_login_attempts (ip_hash, attempted_at, succeeded)
    SELECT ?, datetime('now'), ?
    WHERE (
      SELECT COUNT(*) FROM admin_login_attempts
      WHERE ip_hash = ?
        AND attempted_at > datetime('now', '-15 minutes')
        AND succeeded = 0
    ) < 5
  `).bind(ipHash, accepted ? 1 : 0, ipHash).run();

  if ((attempt.meta?.changes || 0) !== 1) {
    return json({ error: "محاولات كثيرة. حاول بعد 15 دقيقة." }, 429);
  }
  if (!accepted) return json({ error: "كلمة المرور غير صحيحة." }, 401);

  const sid = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const session = JSON.stringify({ iat: Math.floor(Date.now() / 1000), sid });
  const payload = bytesToBase64Url(encoder.encode(session));
  const signature = bytesToBase64Url(await hmac(env.SESSION_SECRET, session));

  await env.DB.prepare(
    "INSERT INTO admin_sessions (session_id, expires_at) VALUES (?, datetime('now', '+8 hours'))"
  ).bind(sid).run();

  // Opportunistic bounded retention cleanup; no scheduled paid service is required.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM admin_login_attempts WHERE attempted_at < datetime('now', '-1 day')"),
    env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at <= datetime('now')")
  ]);

  return json({ ok: true }, 200, {
    "set-cookie": cookieHeader(payload + "." + signature, SESSION_SECONDS)
  });
}

async function handleApi(request, env) {
  const url = new URL(request.url);

  if (url.pathname === "/api/admin/login" && request.method === "POST") {
    return login(request, env);
  }

  if (url.pathname === "/api/admin/logout" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    const session = await validSession(request, env);
    if (session) {
      await env.DB.prepare("DELETE FROM admin_sessions WHERE session_id = ?").bind(session.sid).run();
    }
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0) });
  }

  if (url.pathname === "/api/admin/me" && request.method === "GET") {
    const session = await validSession(request, env);
    return session ? json({ authenticated: true }) : json({ authenticated: false }, 401);
  }

  return json({ error: "غير موجود." }, 404);
}


/* ─────────── الأقسام والقائمة العلوية ─────────── */

// أقسام الموقع الحالية: نفس الأسماء ونفس الترتيب. تُزرع مرة واحدة كصفوف في قاعدة البيانات،
// وبعد كده الترتيب والأسماء بتتقرأ من هناك. الكود مش بيفرض ترتيبًا تاني.
const LEGACY_SECTIONS = [
  { id: "villas-gardens", name: "فيلات وحدائق" },
  { id: "halls-architecture", name: "قاعات ومعمار" },
  { id: "open-air", name: "أماكن مفتوحة" }
];

// القائمة العلوية الحالية زي ما هي في public/index.html بالظبط.
const LEGACY_NAV = [
  { id: "nav-places", label: "أماكن التصوير", targetType: "url", targetId: "/#places" },
  { id: "nav-ibrahim", label: "جلسات إبراهيم مطر", targetType: "url", targetId: "/photographers/ibrahim-matar/" },
  { id: "nav-mahmoud", label: "جلسات محمود عادل", targetType: "url", targetId: "/photographers/mahmoud-adel/" },
  { id: "nav-share", label: "شارك بجلساتك", targetType: "url", targetId: "/share/" },
  { id: "nav-add-place", label: "إضافة مكان", targetType: "url", targetId: "/add-place/" }
];

const NAV_TARGET_TYPES = new Set(["url", "section", "place"]);
let contentSchemaReady = false;

function randomId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return prefix + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

// The deploy pipeline does not always apply migrations/, so the tables are created once per
// isolate exactly like the submissions table, and the legacy categories are carried over as-is.
async function ensureContentSchema(env) {
  if (contentSchemaReady || !env.DB) return;
  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS sections (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_sections_position ON sections (position)"),
    env.DB.prepare(`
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
      )
    `),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_nav_items_position ON nav_items (position)")
  ]);

  const sectionCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM sections").first();
  if (!Number(sectionCount?.n)) {
    await env.DB.batch(LEGACY_SECTIONS.map((section, index) => env.DB.prepare(
      "INSERT OR IGNORE INTO sections (id, name, position) VALUES (?, ?, ?)"
    ).bind(section.id, section.name, index)));
  }

  try {
    await env.DB.prepare("SELECT section_id FROM admin_places LIMIT 1").first();
  } catch {
    // A second isolate may add the column at the same moment; that race is not an error.
    try {
      await env.DB.prepare("ALTER TABLE admin_places ADD COLUMN section_id TEXT").run();
    } catch {}
  }
  /* «أقرب علامة»: حقل في اللوحة بيغلب القيمة المكتوبة في الكود، وفاضي = مفيش سطر. */
  try {
    await env.DB.prepare("SELECT landmark FROM admin_places LIMIT 1").first();
  } catch {
    try {
      await env.DB.prepare("ALTER TABLE admin_places ADD COLUMN landmark TEXT NOT NULL DEFAULT ''").run();
    } catch {}
  }
  /* مميزات المكان وقواعده وشارة «مكان متأكد»: تلات أعمدة في اللوحة، بتتضاف مرة واحدة. */
  try {
    await env.DB.prepare("SELECT features FROM admin_places LIMIT 1").first();
  } catch {
    for (const statement of [
      "ALTER TABLE admin_places ADD COLUMN features TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE admin_places ADD COLUMN rules TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE admin_places ADD COLUMN verified INTEGER NOT NULL DEFAULT 0"
    ]) {
      try { await env.DB.prepare(statement).run(); } catch {}
    }
  }
  /* أسئلة المكان: مصفوفة {q,a} في عمود واحد، بتظهر بس لو فيها سؤال وجواب حقيقيين. */
  try {
    await env.DB.prepare("SELECT faq FROM admin_places LIMIT 1").first();
  } catch {
    try { await env.DB.prepare("ALTER TABLE admin_places ADD COLUMN faq TEXT NOT NULL DEFAULT ''").run(); } catch {}
  }
  /* طابع المكان: قيمة واحدة من قايمة ثابتة، وفاضية يعني المكان من غير طابع.
     فحص لوحده، مش جوه فحص faq — العمود ده بيتضاف حتى لو faq موجود. */
  try {
    await env.DB.prepare("SELECT style FROM admin_places LIMIT 1").first();
  } catch {
    try { await env.DB.prepare("ALTER TABLE admin_places ADD COLUMN style TEXT NOT NULL DEFAULT ''").run(); } catch {}
  }
  /* «مكان متأكد»: عمود مستقل عن verified. verified بقى للدبوس بس (داخلي)،
     والشارة الظاهرة للزائر بتتفتح من عمود confirmed — مقفول افتراضيًا لكل مكان. */
  try {
    await env.DB.prepare("SELECT confirmed FROM admin_places LIMIT 1").first();
  } catch {
    try { await env.DB.prepare("ALTER TABLE admin_places ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0").run(); } catch {}
  }
  /* القيم الافتراضية للمميزات: بتتزرع مرة واحدة بس، ومن كلام الموقع نفسه عن المكان
     (أوصاف مسعد في PLACE_INTROS) — مش تخمين. بعد كده اللوحة هي المصدر، وأي مكان
     مسعد يفضّي مميزاته بيفضل فاضي ومش بيرجع للافتراضي تاني. */
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS content_seed (key TEXT PRIMARY KEY, done_at TEXT NOT NULL DEFAULT (datetime('now')))").run();
  const featureSeed = await env.DB.prepare("INSERT OR IGNORE INTO content_seed (key) VALUES ('place_features_v1')").run();
  if (Number(featureSeed?.meta?.changes || 0) > 0) {
    const seeded = {
      "maadi-island-place": { outdoor: true },
      "madinaty-place": { outdoor: true },
      "porto-session": { outdoor: true },
      "qasr-place": { outdoor: true },
      "mosheer-place": { indoor: true }
    };
    for (const [placeId, features] of Object.entries(seeded)) {
      await env.DB.prepare("UPDATE admin_places SET features = ?, updated_at = datetime('now') WHERE id = ? AND (features IS NULL OR features = '')").bind(JSON.stringify(features), placeId).run();
    }
  }
  await env.DB.batch(LEGACY_SECTIONS.map(section => env.DB.prepare(
    "UPDATE admin_places SET section_id = ? WHERE (section_id IS NULL OR section_id = '') AND category = ?"
  ).bind(section.id, section.name)));

  // لينك «إضافة مكان» بيتضاف مرة واحدة للقوائم الموجودة كمان، من غير ما يلمس ترتيب المستخدم.
  await env.DB.prepare(
    "INSERT OR IGNORE INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES ('nav-add-place', 'إضافة مكان', 'url', '/add-place/', 9, 1, 1)"
  ).run();
  // لينك «كل الأماكن» بيتضاف مرة واحدة جنب «أماكن التصوير» مباشرةً، وبعد كده ترتيبه في إيده من اللوحة.
  const allPlacesNav = await env.DB.prepare(
    "INSERT OR IGNORE INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES ('nav-all-places', 'كل الأماكن', 'url', '/places/', 1, 1, 1)"
  ).run();
  if (Number(allPlacesNav?.meta?.changes || 0) > 0) {
    await env.DB.prepare("UPDATE nav_items SET position = position + 1 WHERE id <> 'nav-all-places' AND position >= 1").run();
  }
  // لينك «كل الجلسات» جنب «كل الأماكن» (طلب مسعد، ١ يناير ٢٠٢٧).
  const allSessionsNav = await env.DB.prepare(
    "INSERT OR IGNORE INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES ('nav-all-sessions', 'كل الجلسات', 'url', '/sessions/', 2, 1, 1)"
  ).run();
  if (Number(allSessionsNav?.meta?.changes || 0) > 0) {
    await env.DB.prepare("UPDATE nav_items SET position = position + 1 WHERE id <> 'nav-all-sessions' AND position >= 2").run();
  }
  // لينك «الأخبار» بعد «كل الجلسات» (طلب مسعد، ١ يناير ٢٠٢٧).
  const newsNav = await env.DB.prepare(
    "INSERT OR IGNORE INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES ('nav-news', 'الأخبار', 'url', '/news/', 3, 1, 1)"
  ).run();
  if (Number(newsNav?.meta?.changes || 0) > 0) {
    await env.DB.prepare("UPDATE nav_items SET position = position + 1 WHERE id <> 'nav-news' AND position >= 3").run();
  }
  const navCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM nav_items").first();
  if (!Number(navCount?.n)) {
    await env.DB.batch(LEGACY_NAV.map((item, index) => env.DB.prepare(
      "INSERT OR IGNORE INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES (?, ?, ?, ?, ?, 1, 1)"
    ).bind(item.id, item.label, item.targetType, item.targetId, index)));
  }

  contentSchemaReady = true;
}

function sectionRow(row) {
  return { id: row.id, name: row.name, position: Number(row.position) || 0 };
}

function navHref(row) {
  if (row.target_type === "section") return "/?section=" + encodeURIComponent(row.target_id) + "#places";
  if (row.target_type === "place") return "/places/" + encodeURIComponent(row.target_id) + "/";
  return row.target_id;
}

function navRow(row) {
  return {
    id: row.id,
    label: row.label,
    targetType: row.target_type,
    targetId: row.target_id,
    href: navHref(row),
    visible: row.visible === 1,
    system: row.system === 1,
    position: Number(row.position) || 0
  };
}

async function sectionById(env, id) {
  if (typeof id !== "string" || !id) return null;
  return env.DB.prepare("SELECT id, name, position FROM sections WHERE id = ? LIMIT 1").bind(id).first();
}

async function sectionByName(env, name) {
  if (typeof name !== "string" || !name) return null;
  return env.DB.prepare("SELECT id, name, position FROM sections WHERE name = ? LIMIT 1").bind(name).first();
}

function cleanName(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

async function readJsonBody(request, limit = 8000) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > limit) return { tooLarge: true };
  try {
    return { body: await request.json() };
  } catch {
    return { invalid: true };
  }
}

async function reorderRows(env, table, ids) {
  await env.DB.batch(ids.map((id, index) => env.DB.prepare(
    "UPDATE " + table + " SET position = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(index, id)));
}

async function sectionListWithCounts(env) {
  const { results } = await env.DB.prepare(`
    SELECT s.id, s.name, s.position,
           (SELECT COUNT(*) FROM admin_places p WHERE p.section_id = s.id) AS places
    FROM sections s
    ORDER BY s.position, s.rowid
  `).all();
  return (results || []).map(row => ({ ...sectionRow(row), places: Number(row.places) || 0 }));
}

async function handleContentApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureContentSchema(env);

  const isAdmin = path.startsWith("/api/admin/");
  if (isAdmin) {
    const session = await validSession(request, env);
    if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  }
  const writable = isAdmin && ["POST", "PUT", "DELETE"].includes(request.method);
  if (writable && !sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

  /* ── قراءة عامة ── */

  if (path === "/api/sections" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, name, position FROM sections ORDER BY position, rowid"
    ).all();
    return json({ sections: (results || []).map(sectionRow) });
  }

  if (path === "/api/nav" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, label, target_type, target_id, position, visible, system FROM nav_items WHERE visible = 1 ORDER BY position, rowid"
    ).all();
    return json({
      items: (results || []).map(row => ({
        id: row.id,
        label: row.label,
        href: navHref(row),
        position: Number(row.position) || 0
      }))
    });
  }

  /* ── الأقسام ── */

  if (path === "/api/admin/sections" && request.method === "GET") {
    return json({ sections: await sectionListWithCounts(env) });
  }

  if (path === "/api/admin/sections" && request.method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.tooLarge) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    if (parsed.invalid) return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    const name = cleanName(parsed.body?.name, 40);
    if (name.length < 2) return json({ error: "اسم القسم مطلوب (حرفين على الأقل)." }, 400);
    const duplicate = await sectionByName(env, name);
    if (duplicate) return json({ error: "فيه قسم بنفس الاسم بالفعل." }, 409);
    const max = await env.DB.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM sections").first();
    const position = Number(max?.m) + 1;
    const id = randomId("sec-");
    await env.DB.prepare("INSERT INTO sections (id, name, position) VALUES (?, ?, ?)")
      .bind(id, name, position).run();
    return json({ ok: true, section: { id, name, position, places: 0 } }, 201);
  }

  if (path === "/api/admin/sections/order" && request.method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.tooLarge) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    if (parsed.invalid) return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    const ids = Array.isArray(parsed.body?.ids) ? parsed.body.ids.filter(id => typeof id === "string") : [];
    const { results } = await env.DB.prepare("SELECT id FROM sections").all();
    const current = (results || []).map(row => row.id);
    const complete = ids.length === current.length &&
      new Set(ids).size === current.length &&
      ids.every(id => current.includes(id));
    if (!complete) return json({ error: "ترتيب الأقسام غير مكتمل. أعد تحميل الصفحة وحاول تاني." }, 400);
    await reorderRows(env, "sections", ids);
    return json({ ok: true, sections: await sectionListWithCounts(env) });
  }

  const sectionMatch = path.match(/^\/api\/admin\/sections\/([A-Za-z0-9_-]{1,48})$/);
  if (sectionMatch && request.method === "PUT") {
    const id = sectionMatch[1];
    const section = await sectionById(env, id);
    if (!section) return json({ error: "القسم غير موجود." }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.tooLarge) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    if (parsed.invalid) return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    const name = cleanName(parsed.body?.name, 40);
    if (name.length < 2) return json({ error: "اسم القسم مطلوب (حرفين على الأقل)." }, 400);
    const duplicate = await sectionByName(env, name);
    if (duplicate && duplicate.id !== id) return json({ error: "فيه قسم تاني بنفس الاسم." }, 409);
    await env.DB.batch([
      env.DB.prepare("UPDATE sections SET name = ?, updated_at = datetime('now') WHERE id = ?").bind(name, id),
      // الأماكن بتحمل اسم قسمها في عمود category، فإعادة التسمية لازم توصلها كلها.
      env.DB.prepare("UPDATE admin_places SET category = ?, updated_at = datetime('now') WHERE section_id = ?").bind(name, id)
    ]);
    return json({ ok: true, section: { id, name, position: Number(section.position) || 0 } });
  }

  if (sectionMatch && request.method === "DELETE") {
    const id = sectionMatch[1];
    const section = await sectionById(env, id);
    if (!section) return json({ error: "القسم غير موجود." }, 404);
    const used = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_places WHERE section_id = ?").bind(id).first();
    const places = Number(used?.n) || 0;
    if (places > 0) {
      return json({
        error: "القسم فيه " + places + " أماكن. انقل الأماكن لقسم تاني الأول، وبعد كده احذفه.",
        places
      }, 409);
    }
    const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM sections").first();
    if ((Number(total?.n) || 0) <= 1) {
      return json({ error: "لازم يفضل قسم واحد على الأقل على الموقع." }, 409);
    }
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sections WHERE id = ?").bind(id),
      env.DB.prepare("DELETE FROM nav_items WHERE target_type = 'section' AND target_id = ?").bind(id)
    ]);
    return json({ ok: true, deleted: id });
  }

  /* ── القائمة العلوية ── */

  if (path === "/api/admin/nav" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, label, target_type, target_id, position, visible, system FROM nav_items ORDER BY position, rowid"
    ).all();
    return json({ items: (results || []).map(navRow) });
  }

  if (path === "/api/admin/nav" && request.method === "POST") {
    const parsed = await readJsonBody(request);
    if (parsed.tooLarge) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    if (parsed.invalid) return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    const targetType = typeof parsed.body?.targetType === "string" ? parsed.body.targetType : "";
    const targetId = typeof parsed.body?.targetId === "string" ? parsed.body.targetId.trim() : "";
    if (!NAV_TARGET_TYPES.has(targetType) || !targetId) {
      return json({ error: "اختر نوع العنصر والهدف بتاعه." }, 400);
    }
    let defaultLabel = "";
    if (targetType === "section") {
      const section = await sectionById(env, targetId);
      if (!section) return json({ error: "القسم غير موجود." }, 404);
      defaultLabel = section.name;
    } else if (targetType === "place") {
      const place = await env.DB.prepare("SELECT name FROM admin_places WHERE id = ? LIMIT 1").bind(targetId).first();
      if (!place) return json({ error: "المكان غير موجود." }, 404);
      defaultLabel = place.name;
    } else if (targetType === "url") {
      /* صفحة داخل الموقع بس (زي /about/ و/faq/) - مفيش روابط خارجية من القائمة. */
      if (!/^\/[A-Za-z0-9._~\/-]*$/.test(targetId) || targetId.startsWith("//")) {
        return json({ error: "الرابط لازم يكون صفحة داخل الموقع تبدأ بـ/." }, 400);
      }
    } else {
      return json({ error: "الإضافة من اللوحة بتسمح بقسم أو مكان أو صفحة داخل الموقع." }, 400);
    }
    const label = cleanName(parsed.body?.label, 40) || cleanName(defaultLabel, 40);
    if (label.length < 2) return json({ error: "اسم العنصر مطلوب (حرفين على الأقل)." }, 400);
    const max = await env.DB.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM nav_items").first();
    const position = Number(max?.m) + 1;
    const id = randomId("nav-");
    await env.DB.prepare(
      "INSERT INTO nav_items (id, label, target_type, target_id, position, visible, system) VALUES (?, ?, ?, ?, ?, 1, 0)"
    ).bind(id, label, targetType, targetId, position).run();
    return json({ ok: true, item: { id, label, targetType, targetId, position, visible: true, system: false } }, 201);
  }

  if (path === "/api/admin/nav/order" && request.method === "PUT") {
    const parsed = await readJsonBody(request);
    if (parsed.tooLarge) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    if (parsed.invalid) return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    const ids = Array.isArray(parsed.body?.ids) ? parsed.body.ids.filter(id => typeof id === "string") : [];
    const { results } = await env.DB.prepare("SELECT id FROM nav_items").all();
    const current = (results || []).map(row => row.id);
    const complete = ids.length === current.length &&
      new Set(ids).size === current.length &&
      ids.every(id => current.includes(id));
    if (!complete) return json({ error: "ترتيب القائمة غير مكتمل. أعد تحميل الصفحة وحاول تاني." }, 400);
    await reorderRows(env, "nav_items", ids);
    return json({ ok: true });
  }

  const navMatch = path.match(/^\/api\/admin\/nav\/([A-Za-z0-9_-]{1,48})$/);
  if (navMatch && request.method === "PUT") {
    const id = navMatch[1];
    const item = await env.DB.prepare(
      "SELECT id, label, target_type, target_id, position, visible, system FROM nav_items WHERE id = ? LIMIT 1"
    ).bind(id).first();
    if (!item) return json({ error: "العنصر غير موجود." }, 404);
    const parsed = await readJsonBody(request);
    if (parsed.tooLarge) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    if (parsed.invalid) return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    const hasLabel = parsed.body?.label !== undefined;
    const hasVisible = parsed.body?.visible !== undefined;
    if (!hasLabel && !hasVisible) return json({ error: "مفيش تغيير في الطلب." }, 400);
    const label = hasLabel ? cleanName(parsed.body.label, 40) : item.label;
    if (hasLabel && label.length < 2) return json({ error: "اسم العنصر مطلوب (حرفين على الأقل)." }, 400);
    const visible = hasVisible ? (parsed.body.visible === true ? 1 : 0) : item.visible;
    await env.DB.prepare(
      "UPDATE nav_items SET label = ?, visible = ?, updated_at = datetime('now') WHERE id = ?"
    ).bind(label, visible, id).run();
    const updated = await env.DB.prepare(
      "SELECT id, label, target_type, target_id, position, visible, system FROM nav_items WHERE id = ? LIMIT 1"
    ).bind(id).first();
    return json({ ok: true, item: navRow(updated) });
  }

  if (navMatch && request.method === "DELETE") {
    const id = navMatch[1];
    const item = await env.DB.prepare("SELECT id, system FROM nav_items WHERE id = ? LIMIT 1").bind(id).first();
    if (!item) return json({ error: "العنصر غير موجود." }, 404);
    if (item.system === 1) {
      return json({ error: "عناصر القائمة الأصلية بتتخفي مش بتتحذف." }, 409);
    }
    await env.DB.prepare("DELETE FROM nav_items WHERE id = ?").bind(id).run();
    return json({ ok: true, deleted: id });
  }

  return json({ error: "غير موجود." }, 404);
}


function placeRow(row) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    category: row.category,
    sectionId: row.section_id || null,
    area: row.area,
    description: row.description,
    landmark: row.landmark || "",
    features: storedJson(row.features),
    rules: storedJson(row.rules),
    verified: Number(row.verified) === 1,
    confirmed: Number(row.confirmed) === 1,
    faq: storedJson(row.faq) && Array.isArray(storedJson(row.faq)) ? storedJson(row.faq) : [],
    style: PLACE_STYLE_KEYS.includes(String(row.style || "")) ? String(row.style) : "",
    coordinates: row.latitude == null || row.longitude == null
      ? null
      : [Number(row.latitude), Number(row.longitude)],
    published: row.published === 1
  };
}

/* أسئلة المكان: ٣ بحد أقصى، سؤال وجواب بس — أي صف ناقص بيتشال. */
function cleanFaq(input) {
  if (!Array.isArray(input)) return [];
  return input
    .map(item => ({ q: String(item?.q || "").trim().slice(0, 120), a: String(item?.a || "").trim().slice(0, 300) }))
    .filter(item => item.q && item.a)
    .slice(0, 3);
}

/* المفاتيح المسموح بيها في مميزات المكان وقواعده — أي مفتاح بره القايمة بيتشال. */
const PLACE_FEATURE_KEYS = ["naturalLight", "indoor", "outdoor", "dressing", "parking", "ac"];
/* طابع المكان: قايمة مقفولة، وأي قيمة براها بتتشال. */
const PLACE_STYLE_KEYS = ["green", "heritage", "river", "indoor", "classic"];
const PLACE_RULE_KEYS = ["allowed", "banned", "conditions"];

function storedJson(text) {
  try {
    const parsed = JSON.parse(text || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

function cleanFeatures(input) {
  const out = {};
  if (input && typeof input === "object") {
    for (const key of PLACE_FEATURE_KEYS) if (input[key] === true) out[key] = true;
    const capacity = typeof input.capacity === "string" ? input.capacity.trim().slice(0, 60) : "";
    if (capacity) out.capacity = capacity;
  }
  return out;
}

function cleanRules(input) {
  const out = {};
  if (input && typeof input === "object") {
    for (const key of PLACE_RULE_KEYS) {
      const text = typeof input[key] === "string" ? input[key].trim().slice(0, 200) : "";
      if (text) out[key] = text;
    }
  }
  return out;
}

async function validatePlace(body, env) {
  const value = {
    name: typeof body?.name === "string" ? body.name.trim() : "",
    kind: typeof body?.kind === "string" ? body.kind.trim() : "",
    category: "",
    sectionId: "",
    area: typeof body?.area === "string" ? body.area.trim() : "",
    description: typeof body?.description === "string" ? body.description.trim() : "",
    landmark: typeof body?.landmark === "string" ? body.landmark.trim().slice(0, 80) : "",
    features: cleanFeatures(body?.features),
    rules: cleanRules(body?.rules),
    verified: body?.verified === true,
    confirmed: body?.confirmed === true,
    faq: cleanFaq(body?.faq),
    style: PLACE_STYLE_KEYS.includes(String(body?.style || "").trim()) ? String(body.style).trim() : "",
    latitude: body?.latitude === "" || body?.latitude == null ? null : Number(body.latitude),
    longitude: body?.longitude === "" || body?.longitude == null ? null : Number(body.longitude),
    published: body?.published === true
  };
  if (!value.name || value.name.length > 120) return { error: "اسم المكان مطلوب وبحد أقصى 120 حرفًا." };
  if (!value.kind || value.kind.length > 80) return { error: "نوع المكان مطلوب وبحد أقصى 80 حرفًا." };
  // القسم بييجي من جدول الأقسام؛ وبنقبل اسم القسم القديم كمان عشان أي طلب قديم يفضل شغال.
  const requestedSectionId = typeof body?.sectionId === "string" ? body.sectionId.trim() : "";
  const requestedCategory = typeof body?.category === "string" ? body.category.trim() : "";
  const section = (requestedSectionId ? await sectionById(env, requestedSectionId) : null) ||
    (requestedCategory ? await sectionByName(env, requestedCategory) : null);
  if (!section) return { error: "اختر قسمًا صحيحًا للمكان." };
  value.sectionId = section.id;
  value.category = section.name;
  if (!value.area || value.area.length > 300) return { error: "العنوان مطلوب وبحد أقصى 300 حرف." };
  if (!value.description || value.description.length > 600) return { error: "الوصف مطلوب وبحد أقصى 600 حرف." };
  const hasLat = value.latitude !== null;
  const hasLng = value.longitude !== null;
  if (hasLat !== hasLng) return { error: "أدخل خط العرض وخط الطول معًا، أو اتركهما فارغين." };
  if (hasLat && (!Number.isFinite(value.latitude) || !Number.isFinite(value.longitude) ||
      value.latitude < -90 || value.latitude > 90 ||
      value.longitude < -180 || value.longitude > 180)) {
    return { error: "الإحداثيات غير صالحة." };
  }
  return { value };
}

async function handlePlaceApi(request, env) {
  const url = new URL(request.url);
  if (env.DB) await ensureContentSchema(env);
  const isPublicList = url.pathname === "/api/places" && request.method === "GET";
  const isAdminRoute = url.pathname === "/api/admin/places" || url.pathname.startsWith("/api/admin/places/");
  if (!isPublicList && !isAdminRoute) return json({ error: "غير موجود." }, 404);

  if (isAdminRoute) {
    const session = await validSession(request, env);
    if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  }

  if (request.method === "GET") {
    const columns = "id, name, kind, category, section_id, area, description, landmark, features, rules, verified, confirmed, faq, style, latitude, longitude, published";
    const query = isPublicList
      ? "SELECT " + columns + " FROM admin_places WHERE published = 1 ORDER BY name COLLATE NOCASE"
      : "SELECT " + columns + " FROM admin_places ORDER BY name COLLATE NOCASE";
    const { results } = await env.DB.prepare(query).all();
    return json({ places: (results || []).map(placeRow) });
  }

  if (!isAdminRoute || !["POST", "PUT", "DELETE"].includes(request.method)) {
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  /* حذف مكان من اللوحة: مفيش جسم للطلب، فبيتنفذ قبل قراءة البيانات. الحذف للسجل اللي في اللوحة بس. */
  const deleteMatch = url.pathname.match(/^\/api\/admin\/places\/([a-zA-Z0-9_-]{1,64})$/);
  if (request.method === "DELETE" && deleteMatch) {
    const removed = await env.DB.prepare("DELETE FROM admin_places WHERE id = ?").bind(deleteMatch[1]).run();
    if ((removed.meta?.changes || 0) !== 1) return json({ error: "المكان غير موجود." }, 404);
    return json({ ok: true, id: deleteMatch[1] });
  }

  let body;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 12000) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }
  const checked = await validatePlace(body, env);
  if (checked.error) return json({ error: checked.error }, 400);
  const p = checked.value;

  if (request.method === "POST" && url.pathname === "/api/admin/places") {
    /* لو الطلب جاي برقم مكان معروف (ترحيل أماكن الموقع للوحة) بنستخدمه،
       وإلا بنولّد رقم جديد زي الأول. */
    let id = "";
    const wanted = String(body?.id || "").trim();
    if (/^[a-z0-9][a-z0-9-]{1,63}$/.test(wanted)) {
      const exists = await env.DB.prepare("SELECT id FROM admin_places WHERE id = ? LIMIT 1").bind(wanted).first();
      if (!exists) id = wanted;
    }
    if (!id) {
      const random = crypto.getRandomValues(new Uint8Array(12));
      const suffix = Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");
      id = "place-" + suffix;
    }
    await env.DB.prepare(
      "INSERT INTO admin_places (id, name, kind, category, section_id, area, description, landmark, features, rules, verified, confirmed, faq, style, latitude, longitude, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, p.name, p.kind, p.category, p.sectionId, p.area, p.description, p.landmark || "", JSON.stringify(p.features || {}), JSON.stringify(p.rules || {}), p.verified ? 1 : 0, p.confirmed ? 1 : 0, JSON.stringify(p.faq || []), p.style || "", p.latitude, p.longitude, p.published ? 1 : 0).run();
    return json({ ok: true, place: { id, ...p, coordinates: p.latitude === null ? null : [p.latitude, p.longitude] } }, 201);
  }

  const match = url.pathname.match(/^\/api\/admin\/places\/([a-zA-Z0-9_-]{1,64})$/);
  if (request.method === "DELETE" && match) {
    const removed = await env.DB.prepare("DELETE FROM admin_places WHERE id = ?").bind(match[1]).run();
    if ((removed.meta?.changes || 0) !== 1) return json({ error: "المكان غير موجود." }, 404);
    return json({ ok: true, id: match[1] });
  }
  if (request.method !== "PUT" || !match) return json({ error: "المكان غير موجود." }, 404);
  const result = await env.DB.prepare(
    "UPDATE admin_places SET name = ?, kind = ?, category = ?, section_id = ?, area = ?, description = ?, landmark = ?, features = ?, rules = ?, verified = ?, confirmed = ?, faq = ?, style = ?, latitude = ?, longitude = ?, published = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(p.name, p.kind, p.category, p.sectionId, p.area, p.description, p.landmark || "", JSON.stringify(p.features || {}), JSON.stringify(p.rules || {}), p.verified ? 1 : 0, p.confirmed ? 1 : 0, JSON.stringify(p.faq || []), p.style || "", p.latitude, p.longitude, p.published ? 1 : 0, match[1]).run();
  if ((result.meta?.changes || 0) !== 1) return json({ error: "المكان غير موجود." }, 404);
  return json({ ok: true, place: { id: match[1], ...p, coordinates: p.latitude === null ? null : [p.latitude, p.longitude] } });
}

/* ─────────── «شارك بجلساتك» submissions ─────────── */

const SUBMISSION_STATUSES = new Set(["pending", "approved", "rejected"]);
const SUBMISSION_COLUMNS = "id, kind, place_name, address, location, person_name, whatsapp, drive_link, details, status, created_at, updated_at";
let submissionsSchemaReady = false;

// The panel and the public form must keep working even if the deploy pipeline did not
// apply migrations/0004_submissions.sql, so the table is created once per isolate.
async function ensureSubmissionsTable(env) {
  if (submissionsSchemaReady) return;
  await env.DB.prepare(`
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
    )
  `).run();
  // الطلبات بقت نوعين: جلسة (مصور) ومكان (مسؤول مكان). الأعمدة دي بتتضاف مرة واحدة.
  for (const statement of [
    "ALTER TABLE submissions ADD COLUMN kind TEXT NOT NULL DEFAULT 'session'",
    "ALTER TABLE submissions ADD COLUMN details TEXT NOT NULL DEFAULT ''"
  ]) {
    try { await env.DB.prepare(statement).run(); } catch {}
  }
  submissionsSchemaReady = true;
}

function submissionRow(row) {
  return {
    id: row.id,
    placeName: row.place_name,
    address: row.address,
    location: row.location,
    kind: row.kind === "place" ? "place" : (row.kind === "photographer" ? "photographer" : "session"),
    personName: row.person_name,
    whatsapp: row.whatsapp,
    driveLink: row.drive_link,
    details: (() => {
      try { const parsed = JSON.parse(row.details || "{}"); return parsed && typeof parsed === "object" ? parsed : {}; } catch { return {}; }
    })(),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function cleanField(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function normalizeWhatsapp(value) {
  const digits = String(value || "").replace(/[^0-9]/g, "");
  if (/^01[0-9]{9}$/.test(digits)) return digits;
  if (/^201[0-9]{9}$/.test(digits)) return "0" + digits.slice(2);
  if (/^1[0-9]{9}$/.test(digits)) return "0" + digits;
  return "";
}

function validateSubmission(body) {
  if (body?.kind === "place") return validatePlaceSubmission(body);
  const value = {
    placeName: cleanField(body?.placeName, 120),
    address: cleanField(body?.address, 300),
    location: cleanField(body?.location, 500),
    personName: cleanField(body?.personName, 120),
    whatsapp: normalizeWhatsapp(body?.whatsapp),
    driveLink: cleanField(body?.driveLink, 500)
  };

  if (value.placeName.length < 2) return { error: "اسم المكان مطلوب." };
  if (value.address.length < 3) return { error: "عنوان المكان مطلوب." };
  if (value.location.length < 3) return { error: "اللوكيشن مطلوب: الصق لينك جوجل مابس أو اكتب الوصف." };
  if (value.personName.length < 2) return { error: "اسم المصور أو مسؤول المكان مطلوب." };
  if (!value.whatsapp) return { error: "رقم الواتساب غير صحيح. اكتبه بالشكل 01xxxxxxxxx." };

  const drive = httpsUrl(value.driveLink);
  if (!drive) return { error: "لينك جوجل درايف مطلوب، ويبدأ بـ https://." };
  const host = drive.hostname.toLowerCase();
  if (host !== "drive.google.com" && host !== "docs.google.com") {
    return { error: "لينك الصور لازم يكون على جوجل درايف (drive.google.com)." };
  }
  if (body?.agree !== true) return { error: "لازم توافق على نشر الصور." };
  value.driveLink = drive.toString();
  return { value: { ...value, kind: "session", details: "" } };
}

/* طلب إضافة مكان: لصاحب المكان أو المسؤول عنه، وفيه تفاصيل المكان والرسوم والسعة والعروض. */
function validatePlaceSubmission(body) {
  const value = {
    placeName: cleanField(body?.placeName, 120),
    category: cleanField(body?.category, 60),
    address: cleanField(body?.address, 300),
    location: cleanField(body?.location, 500),
    personName: cleanField(body?.personName, 120),
    whatsapp: normalizeWhatsapp(body?.whatsapp),
    fees: cleanField(body?.fees, 120),
    capacity: cleanField(body?.capacity, 120),
    hours: cleanField(body?.hours, 200),
    indoor: cleanField(body?.indoor, 30),
    bathroom: cleanField(body?.bathroom, 30),
    ac: cleanField(body?.ac, 30),
    parking: cleanField(body?.parking, 30),
    rooms: cleanField(body?.rooms, 800),
    offers: cleanField(body?.offers, 1200),
    notes: cleanField(body?.notes, 800),
    allowed: cleanField(body?.allowed, 200),
    banned: cleanField(body?.banned, 200),
    photos: cleanField(body?.photos, 500)
  };

  if (value.placeName.length < 2) return { error: "اسم المكان مطلوب." };
  if (!value.category) return { error: "اختر نوع المكان." };
  if (value.address.length < 3) return { error: "عنوان المكان مطلوب." };
  if (value.location.length < 3) return { error: "اللوكيشن مطلوب: الصق لينك جوجل مابس أو اكتب الوصف." };
  if (value.personName.length < 2) return { error: "اسم مسؤول المكان مطلوب." };
  if (!value.whatsapp) return { error: "رقم الواتساب غير صحيح. اكتبه بالشكل 01xxxxxxxxx." };
  if (!value.fees) return { error: "اكتب الرسوم أو السعر التقريبي للجلسة." };
  /* السعة وباقي معلومات المكان اختيارية: صاحب المكان مش ملزم يجاوبها عشان يبعت الطلب. */

  if (value.photos) {
    const photos = httpsUrl(value.photos);
    if (!photos) return { error: "لينك الصور لازم يبدأ بـ https://." };
    value.photos = photos.toString();
  }

  const details = JSON.stringify({
    category: value.category,
    fees: value.fees,
    capacity: value.capacity,
    hours: value.hours,
    indoor: value.indoor,
    bathroom: value.bathroom,
    ac: value.ac,
    parking: value.parking,
    rooms: value.rooms,
    offers: value.offers,
    notes: value.notes,
    allowed: value.allowed,
    banned: value.banned
  });

  return {
    value: {
      kind: "place",
      placeName: value.placeName,
      address: value.address,
      location: value.location,
      personName: value.personName,
      whatsapp: value.whatsapp,
      driveLink: value.photos,
      details
    }
  };
}

/* طلب انضمام لفريق أماكن: الاسم، واتساب، المناطق اللي بيصور فيها، ولينك درايف.
   مفيش أسعار ولا باقات في الفورم، والقرار بيتاخد مع صاحب الموقع. */
function validateJoinSubmission(body) {
  const value = {
    personName: cleanField(body?.personName, 120),
    whatsapp: normalizeWhatsapp(body?.whatsapp),
    location: cleanField(body?.location, 500),
    photos: cleanField(body?.driveLink, 500)
  };
  if (value.personName.length < 2) return { error: "اكتب اسمك." };
  if (!value.whatsapp) return { error: "رقم الواتساب غير صحيح. اكتبه بالشكل 01xxxxxxxxx." };
  if (value.location.length < 3) return { error: "اكتب المناطق اللي بتصور فيها." };
  const drive = httpsUrl(value.photos);
  if (!drive) return { error: "لينك جوجل درايف مطلوب، ويبدأ بـ https://." };
  const host = drive.hostname.toLowerCase();
  if (host !== "drive.google.com" && host !== "docs.google.com") {
    return { error: "لينك الصور لازم يكون على جوجل درايف (drive.google.com)." };
  }
  return {
    value: {
      kind: "photographer",
      placeName: "",
      address: "",
      location: value.location,
      personName: value.personName,
      whatsapp: value.whatsapp,
      driveLink: drive.toString(),
      details: cleanField(body?.details, 2000)
    }
  };
}

async function createSubmission(request, env) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (!env.DB) return json({ error: "الخدمة غير متاحة حاليًا." }, 503);

  let body;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 24000) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }

  // Honeypot: a real visitor never fills the hidden field.
  if (cleanField(body?.website, 40)) return json({ ok: true, stored: false }, 201);

  const checked = cleanField(body?.kind, 20) === "photographer" ? validateJoinSubmission(body) : validateSubmission(body);
  if (checked.error) return json({ error: checked.error }, 400);
  const value = checked.value;

  await ensureSubmissionsTable(env);

  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET || "submissions");
  const random = crypto.getRandomValues(new Uint8Array(12));
  const id = "sub-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");

  // One conditional INSERT keeps the per-IP limit and the write atomic.
  const result = await env.DB.prepare(`
    INSERT INTO submissions (id, kind, place_name, address, location, person_name, whatsapp, drive_link, details, ip_hash)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (
      SELECT COUNT(*) FROM submissions
      WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')
    ) < 5
  `).bind(id, value.kind, value.placeName, value.address, value.location, value.personName, value.whatsapp, value.driveLink, value.details, ipHash, ipHash).run();

  if ((result.meta?.changes || 0) !== 1) {
    return json({ error: "وصلنا طلبات كثيرة من نفس الجهاز. جرّب تاني بعد شوية." }, 429);
  }

  /* الطلب بيتبعت كمان على إيميل صاحب الموقع، زي كل الطلبات التانية. */
  /* حقائق المكان بتتبعت سطور مفهومة، مش JSON خام. */
  let detailsText = value.details || "";
  if (value.kind === "place") {
    try {
      const d = JSON.parse(value.details || "{}");
      detailsText = [
        d.category ? "نوع المكان: " + d.category : "",
        d.fees ? "الرسوم: " + d.fees : "",
        d.capacity ? "السعة: " + d.capacity : "",
        d.hours ? "أوقات العمل: " + d.hours : "",
        d.indoor ? "داخلي ولا خارجي: " + d.indoor : "",
        d.bathroom ? "حمام وغرفة تجهيز: " + d.bathroom : "",
        d.ac ? "تكييف: " + d.ac : "",
        d.parking ? "موقف: " + d.parking : "",
        d.rooms ? "الغرف: " + d.rooms : "",
        d.offers ? "العروض: " + d.offers : "",
        d.notes ? "تفاصيل تانية: " + d.notes : ""
      ].filter(Boolean).join("\n");
    } catch {}
  }
  const mailNotes = [
    value.address ? "العنوان: " + value.address : "",
    value.location ? "اللوكيشن: " + value.location : "",
    value.driveLink ? "درايف: " + value.driveLink : "",
    detailsText ? "تفاصيل: " + detailsText : ""
  ].filter(Boolean).join("\n");
  await recordAndSendRequest(env, {
    kind: value.kind === "place" ? "place-add" : (value.kind === "photographer" ? "photographer" : "share"),
    name: value.personName,
    phone: value.whatsapp,
    placeLabel: value.placeName,
    notes: mailNotes,
    ipHash
  }).catch(() => ({}));

  return json({ ok: true, stored: true, submission: { id, kind: value.kind, status: "pending" } }, 201);
}

async function handleSubmissionsApi(request, env) {
  const url = new URL(request.url);

  if (url.pathname === "/api/submissions" && request.method === "POST") {
    return createSubmission(request, env);
  }
  if (url.pathname === "/api/submissions") return json({ error: "الطريقة غير مدعومة." }, 405);

  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureSubmissionsTable(env);

  if (url.pathname === "/api/admin/submissions" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT " + SUBMISSION_COLUMNS + " FROM submissions ORDER BY created_at DESC, rowid DESC LIMIT 200"
    ).all();
    const rows = (results || []).map(submissionRow);
    const counts = { pending: 0, approved: 0, rejected: 0 };
    for (const row of rows) if (counts[row.status] !== undefined) counts[row.status] += 1;
    return json({ submissions: rows, counts });
  }

  const match = url.pathname.match(/^\/api\/admin\/submissions\/(sub-[a-f0-9]{24})$/);
  if (!match) return json({ error: "الطلب غير موجود." }, 404);
  if (request.method !== "PUT" && request.method !== "DELETE") return json({ error: "الطريقة غير مدعومة." }, 405);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

  /* مسح نهائي للمرفوض بس. الطلب في الانتظار أو الموافق عليه مايتحذفش أبدًا. */
  if (request.method === "DELETE") {
    const current = await env.DB.prepare("SELECT status FROM submissions WHERE id = ? LIMIT 1").bind(match[1]).first();
    if (!current) return json({ error: "الطلب غير موجود." }, 404);
    if (current.status !== "rejected") return json({ error: "ينفع تمسح الطلبات المرفوضة بس." }, 409);
    const removed = await env.DB.prepare("DELETE FROM submissions WHERE id = ? AND status = 'rejected'").bind(match[1]).run();
    if ((removed.meta?.changes || 0) !== 1) return json({ error: "الطلب غير موجود." }, 404);
    return json({ ok: true, deleted: match[1] });
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  if (!SUBMISSION_STATUSES.has(status)) return json({ error: "حالة غير صحيحة." }, 400);

  const result = await env.DB.prepare(
    "UPDATE submissions SET status = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(status, match[1]).run();
  if ((result.meta?.changes || 0) !== 1) return json({ error: "الطلب غير موجود." }, 404);

  const row = await env.DB.prepare("SELECT " + SUBMISSION_COLUMNS + " FROM submissions WHERE id = ? LIMIT 1")
    .bind(match[1]).first();
  return json({ ok: true, submission: row ? submissionRow(row) : null });
}

const HIT_NAMES = new Set(["book", "whatsapp", "share", "call", "book_open", "book_slot", "book_try"]);

async function handleHit(request, env, ctx) {
  if (!env?.DB) return json({ ok: false }, 503);
  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) return json({ ok: false }, 403);
    } catch {
      return json({ ok: false }, 403);
    }
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const name = String(body?.name || "");
  if (!HIT_NAMES.has(name)) return json({ ok: false }, 400);
  const detail = String(body?.detail || "").slice(0, 64).replace(/[^\w\u0600-\u06FF/-]/g, "");
  recordEvent(env, name, detail, ctx);
  return json({ ok: true });
}

export default {
  async scheduled(event, env, ctx) {
    /* نفس المعالج بيتنادى لكل الكرونات، فبنفرّق بالميعاد:
       كل خمس دقايق الإفراج عن الحجوزات اللي خلص وقتها، والاثنين ٣:٣٠ النسخة الاحتياطية. */
    const cron = String((event && event.cron) || "");
    if (cron === "*/5 * * * *") {
      ctx.waitUntil(
        recordCronHeartbeat(env)
          .catch(() => {})
          .then(() => releaseExpiredBookings(env))
          .catch(() => {})
          .then(() => retryPendingRequests(env))
          .catch(() => {})
          .then(() => runSiteCheckSlice(env, new URL("https://ph.groupamaken.workers.dev"), (route, method) => handleRequest(new Request("https://ph.groupamaken.workers.dev" + route, { method: method || "GET" }), env, ctx)).catch(() => {}))
      );
      return;
    }
    ctx.waitUntil(createBackup(env, "weekly").catch(() => {}));
  },

  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  }
};

/* نفس المعالج بيستخدمه الفحص التلقائي بالنداء المباشر (من غير طلب شبكة)،
   عشان الفحص يقرا نفس اللي الزائر بيشوفه بالظبط. */
async function handleRequest(request, env, ctx) {
    const url = new URL(request.url);
    /* لينك قصير للمشاركة: /s/<session-id> و /p/<place-id> بيحوّلوا على الصفحة الطويلة
       (الكانونيكال) بكود ٣٠١، ولو الرقم مش موجود بيرجّع صفحة ٤٠٤ بكود ٤٠٤ حقيقي.
       اللينكات الطويلة القديمة شغالة زي ما هي ومفيش حاجة اتكسرت. */
    if (request.method === "GET" || request.method === "HEAD") {
      const short = /^\/(s|p)\/([A-Za-z0-9][A-Za-z0-9-]{0,63})\/?$/.exec(url.pathname);
      if (short) {
        const kind = short[1].toLowerCase() === "s" ? "sessions" : "places";
        const id = short[2];
        const target = "/" + kind + "/" + id + "/";
        let exists = Boolean(SEO.routes && SEO.routes[target]);
        if (!exists && kind === "sessions") {
          const list = await loadPublishedSessions(env).catch(() => []);
          exists = list.some(item => item.id === id);
        }
        if (exists) return Response.redirect(url.origin + target, 301);
        const page = await env.ASSETS.fetch(new Request(new URL("/404.html", url.origin).toString())).catch(() => null);
        const body = page && page.ok ? await page.text() : "<!doctype html><meta charset=utf-8><title>الصفحة مش موجودة</title>";
        return new Response(body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/places" || url.pathname === "/api/admin/places" || url.pathname.startsWith("/api/admin/places/")) {
      try {
        return await handlePlaceApi(request, env);
      } catch {
        return json({ error: "تعذر معالجة بيانات الأماكن. حاول لاحقًا." }, 500);
      }
    }
    if (
      url.pathname === "/api/sections" ||
      url.pathname === "/api/nav" ||
      url.pathname.startsWith("/api/admin/sections") ||
      url.pathname.startsWith("/api/admin/nav")
    ) {
      try {
        return await handleContentApi(request, env);
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/submissions" || url.pathname.startsWith("/api/admin/submissions")) {
      try {
        return await handleSubmissionsApi(request, env);
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (
      url.pathname === "/api/requests" ||
      url.pathname.startsWith("/api/admin/requests") ||
      url.pathname === "/api/admin/mail" ||
      url.pathname === "/api/admin/mail/test"
    ) {
      try {
        return await handleRequestsApi(request, env, ctx);
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (
      url.pathname === "/api/bookings" ||
      url.pathname.startsWith("/api/bookings/") ||
      url.pathname === "/api/admin/bookings" ||
      url.pathname.startsWith("/api/admin/bookings/") ||
      url.pathname === "/api/admin/hours" ||
      url.pathname.startsWith("/api/admin/hours/") ||
      url.pathname === "/api/admin/overview" ||
      url.pathname === "/api/admin/cron-status" ||
      url.pathname === "/api/admin/notifications" ||
      url.pathname === "/api/admin/calendar" ||
      url.pathname === "/api/admin/calendar/test"
    ) {
      try {
        return await handleBookingApi(request, env, ctx);
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    /* ── بوت الواتساب: مسار إضافي، مابيغيّرش أي مسار موجود ── */
    if (url.pathname === "/api/whatsapp/health") {
      try {
        return await handleWhatsAppHealth(request, env);
      } catch {
        return json({ error: "تعذر الفحص." }, 500);
      }
    }
    if (url.pathname === "/api/whatsapp/webhook") {
      try {
        return await handleWhatsAppWebhook(request, env, ctx);
      } catch {
        return new Response("error", { status: 500 });
      }
    }
    /* ── مصدر حقائق البوت: كل اللي الموقع عارفه، من نفس مصادره ── */
    if (url.pathname === "/api/bot/facts" && request.method === "GET") {
      try {
        return await botFacts(request, env, ctx);
      } catch {
        return json({ error: "تعذر تجهيز الحقائق." }, 500);
      }
    }
    if (url.pathname === "/api/ratings") {
      try {
        return await handleRatingsApi(request, env);
      } catch {
        return json({ ok: false, error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/hit" && request.method === "POST") {
      return handleHit(request, env, ctx);
    }
    if (url.pathname === "/api/guest-shots" || url.pathname.startsWith("/api/guest-shots/") || url.pathname === "/api/admin/guest-shots" || url.pathname.startsWith("/api/admin/guest-shots/")) {
      try {
        return await handleGuestShotsApi(request, env, { sameOrigin, validSession });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/reminders") {
      try {
        return await handleReminderSignup(request, env, { sameOrigin });
      } catch {
        return json({ error: "تعذر حفظ التسجيل. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin/reminders" || url.pathname.startsWith("/api/admin/reminders/")) {
      try {
        return await handleRemindersApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin/sessions" || url.pathname.startsWith("/api/admin/sessions/") || url.pathname === "/api/admin/session-overrides" || url.pathname.startsWith("/api/admin/session-overrides/")) {
      try {
        return await handleSiteSessionsApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin/calendar-blocks" || url.pathname.startsWith("/api/admin/calendar-blocks/")) {
      try {
        return await handleBlocksApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/site-check") {
      try {
        return await handleSiteCheckApi(request, env, url);
      } catch {
        return json({ error: "تعذر قراءة نتيجة الفحص." }, 500);
      }
    }
    if (url.pathname === "/api/admin/live-check") {
      try {
        return await handleLiveCheckApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin/backups" || url.pathname.startsWith("/api/admin/backups/")) {
      try {
        return await handleBackupApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin/booking-report") {
      const session = await validSession(request, env);
      if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
      try {
        const month = new URL(request.url).searchParams.get("month");
        return json(await bookingReport(env, month));
      } catch {
        return json({ error: "تعذر قراءة تقرير الحجوزات. حاول لاحقًا." }, 500);
      }
    }
    /* تسجيل «فكّرني قبل المناسبة» بيمشي على مسار مسموح للوركر أصلًا (contributions)،
       عشان مسار جديد لازم يتضاف في run_worker_first وينتظر ديبلوي كامل. */
    if (url.pathname === "/api/contributions" && url.searchParams.get("reminder") === "1") {
      try {
        return await handleReminderSignup(request, env, { sameOrigin });
      } catch {
        return json({ error: "تعذر حفظ التسجيل. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/contributions" || url.pathname === "/api/admin/contributions" || url.pathname.startsWith("/api/admin/contributions/")) {
      try {
        return await handleContributionsApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/plan" || url.pathname === "/api/admin/plan" || url.pathname === "/api/admin/plan-settings" || url.pathname === "/api/admin/plan-marks") {
      try {
        return await handlePublishPlanApi(request, env, { validSession, sameOrigin });
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin/stats") {
      const session = await validSession(request, env);
      if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
      try {
        const days = new URL(request.url).searchParams.get("days");
        return json(await statsSummary(env, days));
      } catch {
        return json({ error: "تعذر قراءة الأرقام. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/")) {
      try {
        return await handleApi(request, env);
      } catch {
        return json({ error: "حدث خطأ داخلي. حاول لاحقًا." }, 500);
      }
    }
    try {
      const page = await handleSeo(request, env, url, ctx);
      if (page) return page;
    } catch {
      /* fall back to the plain asset below */
    }
    const assetResponse = await env.ASSETS.fetch(request);
    /* أي لينك مش موجود بياخد صفحة الخطأ بلغة الموقع، بدل صفحة الخطأ العامة. */
    if (assetResponse.status === 404 && (request.method === "GET" || request.method === "HEAD") && !url.pathname.startsWith("/api/")) {
      try {
        const fallback = await env.ASSETS.fetch(new Request(new URL("/404.html", url).toString(), { method: "GET", headers: request.headers }));
        if (fallback.ok) {
          const headers = new Headers(fallback.headers);
          headers.set("cache-control", "no-store");
          return new Response(fallback.body, { status: 404, headers });
        }
      } catch {}
    }
    return assetResponse;
}

/* ─────────── مصدر حقائق البوت (/api/bot/facts) ───────────
   كل حاجة من نفس المصادر اللي الموقع بيقرأ منها: worker/facts-data.js (مولّد من
   بيانات الموقع) + قاعدة البيانات للأماكن المنشورة + محرك المواعيد نفسه.
   مفيش رقم مكتوب بإيد هنا، والمخفي ما بيظهرش. */
const BOT_FACTS_TTL_SECONDS = 90;

async function botFacts(request, env, ctx) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const cacheKey = new Request(new URL("/api/bot/facts", request.url).toString(), { method: "GET" });
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => null);
    if (hit) return hit;
  }

  const hidden = new Set(HIDDEN_PLACES.map(String));
  const dbPublished = new Map();
  try {
    if (env.DB) {
      const { results } = await env.DB.prepare("SELECT id, published FROM admin_places").all();
      for (const row of results || []) dbPublished.set(String(row.id), Number(row.published) === 1);
    }
  } catch {}

  /* طابع المكان وجملة وصفه: من اللوحة زي الموقع بالظبط (نفس الأعمدة اللي
     /api/places بيرجّعها). فشل القراءة مش بيمنع الحقائق، بس الطابع والجملة
     بيغيبوا بدل ما يبقوا تخمين. */
  const dbPlaceCopy = new Map();
  try {
    if (env.DB) {
      const { results } = await env.DB.prepare("SELECT id, style, description FROM admin_places").all();
      for (const row of results || []) {
        dbPlaceCopy.set(String(row.id), {
          style: String(row.style || "").trim(),
          description: String(row.description || "")
        });
      }
    }
  } catch {}

  const placeLive = id => {
    const key = String(id || "");
    if (!key || hidden.has(key)) return false;
    const local = FACTS_PLACES.find(p => p.id === key);
    if (!local || !local.published) return false;
    if (dbPublished.has(key) && !dbPublished.get(key)) return false;
    return true;
  };

  const styleLabel = new Map(FACTS_PLACE_STYLES.map(s => [String(s.id), String(s.label)]));
  /* نفس تنضيف الكلام اللي الموقع بيعمله قبل ما يعرض جملة الوصف على الكارت
     (app.js: publicCopy) — أرقام وعناوين مفصّلة ما تظهرش في نص عام. */
  const publicCopy = value => String(value ?? "")
    .replace(/مدخل\s+[1١۱](?!\p{Nd})/gu, "المدخل الأول")
    .replace(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^\s*[,،.:؛–-]+\s*|\s*[,،.:؛–-]+\s*$/g, "")
    .trim();
  const cardLine = text => {
    const raw = publicCopy(text);
    if (!raw) return "";
    const first = raw.split(/[.!؟\n]/)[0].trim();
    if (!first) return "";
    return first.length <= 96 ? first : first.slice(0, 96).replace(/\s+\S*$/, "") + "…";
  };

  const places = FACTS_PLACES.filter(p => placeLive(p.id))
    .map(p => {
      const copy = dbPlaceCopy.get(String(p.id)) || {};
      const style = copy.style || String(FACTS_PLACE_STYLE[p.id] || "");
      const label = style ? styleLabel.get(style) || "" : "";
      const entry = { id: p.id, name: p.name, area: p.area, url: p.url };
      /* الطابع كنص بس من غير لينك: صفحات الأطوار منشورة لكن مش متشيرة من الموقع
         (قرار مسعد ١ يناير)، فالبوت ما يبعتش لينك ليها. */
      if (label) {
        entry.style = style;
        entry.styleLabel = label;
      }
      const line = cardLine(copy.description || p.description || "");
      if (line) entry.line = line;
      /* «أفضل وقت للتصوير»: ساعتين قبل المغرب، أو آخر ساعة قبل القفل للمكان اللي
         بيقفل قبل كده (بيتحسب في scripts/facts.mjs من مواعيد المكان والغروب). */
      if (p.bestTime) entry.bestTime = p.bestTime;
      if (p.bestTimeIndoor) entry.bestTimeIndoor = p.bestTimeIndoor;
      if (p.bestTimeOutdoor) entry.bestTimeOutdoor = p.bestTimeOutdoor;
      /* نوع المكان والسعة والمواعيد المؤكدة من جدول بيانات الأماكن. */
      if (p.type) entry.type = p.type;
      if (p.hours) entry.hours = p.hours;
      return entry;
    });

  /* صفحات الأطوار: نفس اللي الموقع نشره فعلًا (worker/style-pages-data.js)،
     وأماكن كل طابع من الأماكن الحيّة فوق. */
  const styles = STYLE_PAGES.map(page => {
    const ids = places.filter(p => p.style === page.id).map(p => p.id);
    return { id: page.id, label: page.name, line: page.line, count: ids.length, places: ids };
  }).filter(item => item.count > 0);

  const sessions = FACTS_SESSIONS.filter(s => placeLive(s.placeId)).map(s => {
    const prices = s.packages.map(pk => Number(String(pk.price).replace(/[^0-9.]/g, ""))).filter(n => n > 0);
    return {
      id: s.id,
      name: s.name,
      place: s.place,
      placeId: s.placeId,
      photographer: s.photographer,
      url: s.url,
      bookable: Boolean(s.bookable),
      packages: s.packages,
      lowestPrice: prices.length ? Math.min(...prices) : null,
      durationMin: s.packages.length ? s.packages[0].durationMin : null
    };
  });

  /* المواعيد: من محرك الحجز نفسه (نفس الـendpoint اللي الصفحة بتستخدمه). */
  const bookableIds = sessions.filter(s => s.bookable).map(s => s.id);
  const slots = {};
  let slotsStale = false;
  if (bookableIds.length) {
    try {
      const u = new URL("/api/bookings/calendar", request.url);
      u.searchParams.set("sessions", bookableIds.join(","));
      u.searchParams.set("window", "14");
      const res = await handleBookingApi(new Request(u.toString(), { method: "GET" }), env, ctx);
      const data = await res.json();
      slotsStale = Boolean(data && data.stale);
      for (const item of (data && data.items) || []) {
        if (!item || !item.id) continue;
        slots[item.id] = item.date ? { date: item.date, time: item.time } : null;
      }
    } catch {}
  }

  const body = {
    site: "https://ph.groupamaken.workers.dev",
    generatedAt: new Date().toISOString(),
    rules: {
      leadHours: Math.round(BOOKING_MIN_LEAD_MS / 3600000),
      holdHours: BOOKING_CONFIG.holdHours,
      onlinePayment: false,
      deposit: "العربون بيتفق عليه مع المصور بعد ما الحجز يوصل له.",
      bookingGoesTo: "الحجز بيوصل للمصور أو فريق المكان على رقم صاحب الحجز.",
      cancel: "التأجيل أو الإلغاء بالاتفاق مع فريق المكان."
    },
    counts: { places: places.length, sessions: sessions.length, bookable: bookableIds.length, styles: styles.length },
    places,
    styles,
    sessions,
    availability: { windowDays: 14, stale: slotsStale, bySession: slots }
  };

  const response = json(body);
  response.headers.set("cache-control", "public, max-age=" + BOT_FACTS_TTL_SECONDS);
  if (cache) await cache.put(cacheKey, response.clone()).catch(() => {});
  return response;
}
