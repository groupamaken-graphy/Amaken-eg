// طلبات الزوار: الفورمات اللي كانت بتفتح واتساب بقت تسجّل الطلب هنا،
// وبعدها بيتبعت إيميل لصاحب الموقع فيه كل التفاصيل.
//
// الطلب بيتحفظ الأول وبعدها الإيميل، عشان لو البريد وقع الطلب مايضيعش:
// الكرون بيحاول يبعته تاني، ولو لسه فاشل بيظهر في التنبيهات وفي اللوحة.

import { json, sameOrigin, hashIp, validSession } from "./http.js";
import { mailSettings, saveMailSettings, sendMail, sendRequestEmail, requestEmail, DEFAULT_FROM } from "./mail.js";

const MAX_PER_HOUR = 6;
/* واتساب المصور أو المكان بيفتح من دوسة الزائر الأول، والإيميل بيتبعت بعده بشوية
   عشان الترتيب يبان صح عند صاحب أماكن. لو الإرسال اتأخر أو وقع، الكرون بيكمّله. */
const EMAIL_DELAY_MS = 20000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const KINDS = new Set(["session", "place", "booking", "share", "place-add"]);

let schemaReady = false;

async function ensureRequestsTable(env) {
  if (schemaReady) return;
  try {
    await env.DB.prepare("SELECT 1 FROM requests LIMIT 1").first();
    schemaReady = true;
    return;
  } catch {}
  await env.DB.prepare(`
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
    )
  `).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_requests_time ON requests (created_at DESC)").run().catch(() => {});
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_requests_email ON requests (email_status, tries)").run().catch(() => {});
  schemaReady = true;
}

function clean(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

function phoneDigits(value) {
  return String(value ?? "").replace(/[^0-9]/g, "");
}

function newId() {
  const random = crypto.getRandomValues(new Uint8Array(12));
  return "rq-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");
}

function rowToRequest(row) {
  if (!row) return null;
  return {
    id: String(row.id || ""),
    kind: String(row.kind || ""),
    name: String(row.name || ""),
    phone: String(row.phone || ""),
    place_id: String(row.place_id || ""),
    place_label: String(row.place_label || ""),
    session_id: String(row.session_id || ""),
    session_label: String(row.session_label || ""),
    photographer: String(row.photographer || ""),
    day: String(row.day || ""),
    time_label: String(row.time_label || ""),
    package: String(row.package || ""),
    extra: String(row.extra || ""),
    notes: String(row.notes || ""),
    booking_id: String(row.booking_id || ""),
    email_status: String(row.email_status || ""),
    email_error: String(row.email_error || ""),
    created_at: String(row.created_at || "")
  };
}

/* حفظ الطلب من غير إرسال — بيرجّع رقم الطلب، والبعث بيحصل بعد كده. */
export async function recordRequest(env, data) {
  if (!env?.DB) return null;
  await ensureRequestsTable(env);
  const id = data.id || newId();
  await env.DB.prepare(`
    INSERT INTO requests (id, kind, name, phone, place_id, place_label, session_id, session_label, photographer, day, time_label, package, extra, notes, booking_id, ip_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    id,
    clean(data.kind, 20) || "session",
    clean(data.name, 80),
    phoneDigits(data.phone).slice(0, 15),
    clean(data.placeId, 60),
    clean(data.placeLabel, 140),
    clean(data.sessionId, 60),
    clean(data.sessionLabel, 140),
    clean(data.photographer, 80),
    clean(data.day, 40),
    clean(data.timeLabel, 30),
    clean(data.package, 120),
    clean(data.extra, 10),
    clean(data.notes, 400),
    clean(data.bookingId, 40),
    clean(data.ipHash, 80)
  ).run();
  return id;
}

/* إرسال إيميل طلب محفوظ، وتحديث حالته. */
export async function deliverRequest(env, id) {
  if (!env?.DB) return { ok: false, error: "قاعدة البيانات غير متاحة." };
  const row = await env.DB.prepare("SELECT * FROM requests WHERE id = ? LIMIT 1").bind(id).first().catch(() => null);
  if (!row) return { ok: false, error: "الطلب مش موجود." };
  if (row.email_status === "sent") return { ok: true, skipped: true };
  const request = rowToRequest(row);
  /* الإيميل مقفول بقراره: مفيش محاولة إرسال، والصف بيتعلّم «مقفول» بدل «فشل»
     عشان مايفضلش يحاول تاني في الكرون. */
  const settings = await mailSettings(env);
  if (!settings.enabled) {
    await env.DB.prepare("UPDATE requests SET email_status = 'off', email_error = '' WHERE id = ?").bind(id).run().catch(() => {});
    return { ok: false, disabled: true, error: "إرسال البريد مقفول." };
  }
  const result = await sendRequestEmail(env, request);
  await env.DB.prepare(
    "UPDATE requests SET email_status = ?, email_error = ?, tries = tries + 1 WHERE id = ?"
  ).bind(result.ok ? "sent" : "failed", result.ok ? "" : String(result.error || "").slice(0, 200), id).run().catch(() => {});
  return result;
}

/* حفظ وإرسال في خطوة واحدة. الفشل في البريد مابيرجعش خطأ للزائر. */
export async function recordAndSendRequest(env, data, options) {
  const id = await recordRequest(env, data).catch(() => null);
  if (!id) return { id: "", emailed: false };
  const delay = Number(options && options.delayMs) || 0;
  const job = (async () => {
    if (delay > 0) await sleep(delay);
    return deliverRequest(env, id).catch(() => ({ ok: false }));
  })();
  const ctx = options && options.ctx;
  if (ctx && typeof ctx.waitUntil === "function") { ctx.waitUntil(job); return { id, emailed: false, scheduled: true }; }
  const result = await job;
  return { id, emailed: Boolean(result && result.ok) };
}

/* إعادة محاولة إرسال الطلبات اللي إيميلها مافيش — بتتنادى من الكرون كل ٥ دقايق. */
export async function retryPendingRequests(env) {
  if (!env?.DB) return { tried: 0, sent: 0 };
  await ensureRequestsTable(env);
  const { results } = await env.DB.prepare(
    "SELECT id FROM requests WHERE email_status = 'failed' AND tries < 3 AND created_at > datetime('now', '-3 days') ORDER BY created_at ASC LIMIT 5"
  ).all().catch(() => ({ results: [] }));
  let sent = 0;
  for (const row of results || []) {
    const result = await deliverRequest(env, row.id).catch(() => ({ ok: false }));
    if (result && result.ok) sent += 1;
  }
  return { tried: (results || []).length, sent };
}

async function createRequest(request, env, ctx) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (!env?.DB) return json({ error: "الخدمة غير متاحة حاليًا." }, 503);

  let body;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 8000) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }

  // Honeypot: الزائر الحقيقي مابيملاش الحقل المخفي.
  if (clean(body?.website, 40)) return json({ ok: true, stored: false }, 201);

  const kind = clean(body?.kind, 20) || "session";
  if (!KINDS.has(kind)) return json({ error: "نوع الطلب غير معروف." }, 400);
  const name = clean(body?.name, 80);
  const phone = phoneDigits(body?.phone);
  if (name.length < 3) return json({ error: "اكتب اسمك بالكامل." }, 400);
  if (!/^01[0-9]{9}$/.test(phone)) return json({ error: "رقم الموبايل لازم يبدأ بـ 01 ويكون 11 رقم." }, 400);

  await ensureRequestsTable(env);
  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET || "requests");
  /* الزائر بيبعت رقم الطلب مع الطلب (عشان يقدر يكتبه في رسالة واتساب قبل الحفظ)،
     وبنقبله لو شكله صح، وإلا بنولّد واحد. */
  const clientId = clean(body?.id, 40);
  const id = /^rq-[a-f0-9]{24}$/.test(clientId) ? clientId : newId();

  const result = await env.DB.prepare(`
    INSERT INTO requests (id, kind, name, phone, place_id, place_label, session_id, session_label, photographer, day, time_label, package, extra, notes, booking_id, ip_hash)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (
      SELECT COUNT(*) FROM requests WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')
    ) < ?
  `).bind(
    id, kind, name, phone,
    clean(body?.placeId, 60), clean(body?.placeLabel, 140),
    clean(body?.sessionId, 60), clean(body?.sessionLabel, 140),
    clean(body?.photographer, 80), clean(body?.day, 20), clean(body?.timeLabel, 30),
    clean(body?.package, 120), clean(body?.extra, 10), clean(body?.notes, 400),
    clean(body?.bookingId, 40), ipHash,
    ipHash, MAX_PER_HOUR
  ).run();

  if ((result.meta?.changes || 0) !== 1) {
    return json({ error: "وصلنا طلبات كثيرة من نفس الجهاز. جرّب تاني بعد شوية." }, 429);
  }

  /* الطلب اتحفظ خلاص. الإيميل بيتأخر شوية عن واتساب، ولو الجلسة اتقفلت قبل ما يتبعت
     الطلب بيفضل في الجدول والكرون بيبعته. */
  const job = (async () => { await sleep(EMAIL_DELAY_MS); return deliverRequest(env, id).catch(() => ({ ok: false })); })();
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(job); else await job;
  return json({ ok: true, stored: true, id, email: "pending" }, 201);
}

async function mailApi(request, env, url) {
  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (request.method === "GET") {
    const settings = await mailSettings(env);
    return json({
      enabled: settings.enabled,
      keySet: Boolean(settings.key),
      to: settings.to,
      from: settings.from || DEFAULT_FROM,
      lastSend: { at: settings.lastAt, ok: settings.lastOk, error: settings.lastError }
    });
  }
  if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }

  if (url.pathname === "/api/admin/mail/test") {
    const message = requestEmail({
      kind: "test",
      name: "رسالة تجربة",
      phone: "",
      place_label: "لوحة التحكم",
      notes: "لو وصلتك الرسالة دي، يبقى إيميل الطلبات شغال.",
      id: "test-" + Date.now(),
      created_at: new Date().toISOString()
    });
    const result = await sendMail(env, message);
    return json({ ok: Boolean(result.ok), error: result.error || "", id: result.id || "" });
  }

  await saveMailSettings(env, body);
  const settings = await mailSettings(env);
  return json({ ok: true, enabled: settings.enabled, keySet: Boolean(settings.key), to: settings.to, from: settings.from });
}

export async function handleRequestsApi(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === "/api/requests") {
    if (request.method === "POST") return createRequest(request, env, ctx);
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }
  if (url.pathname === "/api/admin/mail" || url.pathname === "/api/admin/mail/test") {
    return mailApi(request, env, url);
  }
  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  /* حذف طلب تجريبي من اللوحة: الأدمن بس، ومحتاج نفس تسجيل الدخول. */
  const delMatch = url.pathname.match(/^\/api\/admin\/requests\/(rq-[a-f0-9]{24})$/);
  if (delMatch) {
    if (request.method !== "DELETE") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    await ensureRequestsTable(env);
    const result = await env.DB.prepare("DELETE FROM requests WHERE id = ?").bind(delMatch[1]).run();
    if ((result.meta?.changes || 0) !== 1) return json({ error: "الطلب مش موجود." }, 404);
    return json({ ok: true, id: delMatch[1], deleted: true });
  }

  if (url.pathname === "/api/admin/requests" && request.method === "GET") {
    await ensureRequestsTable(env);
    const { results } = await env.DB.prepare(
      "SELECT * FROM requests ORDER BY created_at DESC, rowid DESC LIMIT 200"
    ).all();
    return json({ requests: (results || []).map(rowToRequest) });
  }
  return json({ error: "الطلب غير موجود." }, 404);
}
