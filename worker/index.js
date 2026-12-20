const COOKIE = "__Host-amaken_admin";
const SESSION_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "pragma": "no-cache",
      ...headers
    }
  });
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlToBytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function cookieValue(request) {
  const cookies = request.headers.get("Cookie") || "";
  const item = cookies.split(";").map(v => v.trim()).find(v => v.startsWith(COOKIE + "="));
  return item ? item.slice(COOKIE.length + 1) : "";
}

function readSessionToken(request) {
  const parts = cookieValue(request).split(".");
  if (parts.length !== 2) return null;
  try {
    const payload = new TextDecoder().decode(base64UrlToBytes(parts[0]));
    const session = JSON.parse(payload);
    if (
      !Number.isSafeInteger(session?.iat) ||
      typeof session?.sid !== "string" ||
      !/^[A-Za-z0-9_-]{40,}$/.test(session.sid)
    ) return null;
    return { payload, signature: parts[1], session };
  } catch {
    return null;
  }
}

async function validSession(request, env) {
  if (!env.SESSION_SECRET || !env.DB) return null;
  const token = readSessionToken(request);
  if (!token) return null;

  const now = Math.floor(Date.now() / 1000);
  if (now - token.session.iat > SESSION_SECONDS || token.session.iat > now + 60) return null;

  let supplied;
  try { supplied = base64UrlToBytes(token.signature); } catch { return null; }
  const expected = await hmac(env.SESSION_SECRET, token.payload);
  if (!safeEqual(expected, supplied)) return null;

  const row = await env.DB.prepare(
    "SELECT session_id FROM admin_sessions WHERE session_id = ? AND expires_at > datetime('now') LIMIT 1"
  ).bind(token.session.sid).first();

  return row ? token.session : null;
}

function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

async function hashIp(value, secret) {
  return bytesToBase64Url(await hmac(secret, value || "unknown"));
}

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


const PLACE_CATEGORIES = new Set(["فيلات وحدائق", "قاعات ومعمار", "أماكن مفتوحة"]);

function placeRow(row) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    category: row.category,
    area: row.area,
    description: row.description,
    coordinates: row.latitude == null || row.longitude == null
      ? null
      : [Number(row.latitude), Number(row.longitude)],
    published: row.published === 1
  };
}

function validatePlace(body) {
  const value = {
    name: typeof body?.name === "string" ? body.name.trim() : "",
    kind: typeof body?.kind === "string" ? body.kind.trim() : "",
    category: typeof body?.category === "string" ? body.category : "",
    area: typeof body?.area === "string" ? body.area.trim() : "",
    description: typeof body?.description === "string" ? body.description.trim() : "",
    latitude: body?.latitude === "" || body?.latitude == null ? null : Number(body.latitude),
    longitude: body?.longitude === "" || body?.longitude == null ? null : Number(body.longitude),
    published: body?.published === true
  };
  if (!value.name || value.name.length > 120) return { error: "اسم المكان مطلوب وبحد أقصى 120 حرفًا." };
  if (!value.kind || value.kind.length > 80) return { error: "نوع المكان مطلوب وبحد أقصى 80 حرفًا." };
  if (!PLACE_CATEGORIES.has(value.category)) return { error: "اختر تصنيفًا صحيحًا للمكان." };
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
  const isPublicList = url.pathname === "/api/places" && request.method === "GET";
  const isAdminRoute = url.pathname === "/api/admin/places" || url.pathname.startsWith("/api/admin/places/");
  if (!isPublicList && !isAdminRoute) return json({ error: "غير موجود." }, 404);

  if (isAdminRoute) {
    const session = await validSession(request, env);
    if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  }

  if (request.method === "GET") {
    const query = isPublicList
      ? "SELECT id, name, kind, category, area, description, latitude, longitude, published FROM admin_places WHERE published = 1 ORDER BY name COLLATE NOCASE"
      : "SELECT id, name, kind, category, area, description, latitude, longitude, published FROM admin_places ORDER BY name COLLATE NOCASE";
    const { results } = await env.DB.prepare(query).all();
    return json({ places: (results || []).map(placeRow) });
  }

  if (!isAdminRoute || !["POST", "PUT"].includes(request.method)) {
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

  let body;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 12000) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }
  const checked = validatePlace(body);
  if (checked.error) return json({ error: checked.error }, 400);
  const p = checked.value;

  if (request.method === "POST" && url.pathname === "/api/admin/places") {
    const random = crypto.getRandomValues(new Uint8Array(12));
    const suffix = Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");
    const id = "place-" + suffix;
    await env.DB.prepare(
      "INSERT INTO admin_places (id, name, kind, category, area, description, latitude, longitude, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, p.name, p.kind, p.category, p.area, p.description, p.latitude, p.longitude, p.published ? 1 : 0).run();
    return json({ ok: true, place: { id, ...p, coordinates: p.latitude === null ? null : [p.latitude, p.longitude] } }, 201);
  }

  const match = url.pathname.match(/^\/api\/admin\/places\/([a-zA-Z0-9_-]{1,64})$/);
  if (request.method !== "PUT" || !match) return json({ error: "المكان غير موجود." }, 404);
  const result = await env.DB.prepare(
    "UPDATE admin_places SET name = ?, kind = ?, category = ?, area = ?, description = ?, latitude = ?, longitude = ?, published = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(p.name, p.kind, p.category, p.area, p.description, p.latitude, p.longitude, p.published ? 1 : 0, match[1]).run();
  if ((result.meta?.changes || 0) !== 1) return json({ error: "المكان غير موجود." }, 404);
  return json({ ok: true, place: { id: match[1], ...p, coordinates: p.latitude === null ? null : [p.latitude, p.longitude] } });
}

/* ─────────── «شارك بجلساتك» submissions ─────────── */

const SUBMISSION_STATUSES = new Set(["pending", "approved", "rejected"]);
const SUBMISSION_COLUMNS = "id, place_name, address, location, person_name, whatsapp, drive_link, status, created_at, updated_at";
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
  submissionsSchemaReady = true;
}

function submissionRow(row) {
  return {
    id: row.id,
    placeName: row.place_name,
    address: row.address,
    location: row.location,
    personName: row.person_name,
    whatsapp: row.whatsapp,
    driveLink: row.drive_link,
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
  value.driveLink = drive.toString();
  return { value };
}

async function createSubmission(request, env) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (!env.DB) return json({ error: "الخدمة غير متاحة حاليًا." }, 503);

  let body;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 8000) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }

  // Honeypot: a real visitor never fills the hidden field.
  if (cleanField(body?.website, 40)) return json({ ok: true, stored: false }, 201);

  const checked = validateSubmission(body);
  if (checked.error) return json({ error: checked.error }, 400);
  const value = checked.value;

  await ensureSubmissionsTable(env);

  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET || "submissions");
  const random = crypto.getRandomValues(new Uint8Array(12));
  const id = "sub-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");

  // One conditional INSERT keeps the per-IP limit and the write atomic.
  const result = await env.DB.prepare(`
    INSERT INTO submissions (id, place_name, address, location, person_name, whatsapp, drive_link, ip_hash)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (
      SELECT COUNT(*) FROM submissions
      WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')
    ) < 5
  `).bind(id, value.placeName, value.address, value.location, value.personName, value.whatsapp, value.driveLink, ipHash, ipHash).run();

  if ((result.meta?.changes || 0) !== 1) {
    return json({ error: "وصلنا طلبات كثيرة من نفس الجهاز. جرّب تاني بعد شوية." }, 429);
  }

  return json({ ok: true, stored: true, submission: { id, status: "pending" } }, 201);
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
  if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/places" || url.pathname === "/api/admin/places" || url.pathname.startsWith("/api/admin/places/")) {
      try {
        return await handlePlaceApi(request, env);
      } catch {
        return json({ error: "تعذر معالجة بيانات الأماكن. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/submissions" || url.pathname.startsWith("/api/admin/submissions")) {
      try {
        return await handleSubmissionsApi(request, env);
      } catch {
        return json({ error: "تعذر تنفيذ الطلب. حاول لاحقًا." }, 500);
      }
    }
    if (url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/")) {
      try {
        return await handleApi(request, env);
      } catch {
        return json({ error: "حدث خطأ داخلي. حاول لاحقًا." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
