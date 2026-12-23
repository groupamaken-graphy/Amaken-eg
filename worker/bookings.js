import { json, sameOrigin, hashIp, validSession } from "./http.js";

// الحجوزات: الميعاد بيتقفل في قاعدة البيانات قبل ما العميل يروح واتساب.
// الجدول ده هو مصدر الحقيقة الوحيد للمواعيد المتاحة، والفحص بيحصل جوه قاعدة البيانات
// نفسها (INSERT ... WHERE NOT EXISTS) عشان اتنين ميحجزوش نفس الميعاد في نفس اللحظة.
//
// المواعيد بقت لكل مكان/جلسة في جدول booking_hours. أي جلسة مالهاش صف مفعّل
// مابتعرضش شبكة مواعيد خالص، والعميل بيكمل على واتساب زي الأول.

const BOOKING_CONFIG = {
  gapMin: 15, // راحة بين الجلسات
  stepMin: 30, // الميعاد كل نص ساعة
  holdHours: 24, // الحجز اللي ماتأكدش بيتفك لوحده
  maxPerIpPerHour: 8,
  maxDaysAhead: 180
};

// البذرة الأولى: الأماكن اللي مواعيدها اتأكدت من صاحب المكان.
// أي مكان تاني بيتضاف من لوحة التحكم، مش من الكود.
const HOURS_SEED = [
  {
    sessionId: "flamingo",
    photographer: "ibrahim-matar",
    photographerName: "إبراهيم مطر",
    place: "فلامنجو لوكيشن",
    days: "0,1,2,3,4,5,6",
    openMin: 12 * 60,
    closeMin: 20 * 60,
    durationMin: 90,
    note: "من 12 الضهر لـ 8 بالليل. الشتا والصيف زي بعض لحد ما يتقال غير كده."
  }
];

// أماكن معروفة على الموقع ومواعيدها لسه مش متأكدة: بتظهر في لوحة التحكم مقفولة،
// وأول ما المواعيد تتكتب وتتفعّل الشبكة بتظهر عندها بس.
const HOURS_PLACEHOLDERS = [
  { sessionId: "flamingo-adel", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "فلامنجو لوكيشن — جلسة زفاف" },
  { sessionId: "flamingo-team", photographer: "flamingo-team", photographerName: "فريق فلامنجو", place: "فلامنجو لوكيشن" },
  { sessionId: "porto", photographer: "porto-team", photographerName: "فريق بورتو سيشن", place: "بورتو سيشن" },
  { sessionId: "mosheer", photographer: "ibrahim-matar", photographerName: "إبراهيم مطر", place: "مسجد المشير طنطاوي" },
  { sessionId: "villa", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "فيلا لوكيشن" },
  { sessionId: "madinaty", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "مدينتي – مدخل 1" },
  { sessionId: "maadi-island", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "جزيرة المعادي" },
  { sessionId: "wazir", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "فيلا الوزير" },
  { sessionId: "loaloa-hotel", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "فندق اللؤلؤة" },
  { sessionId: "al-azhar-park", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "حديقة الأزهر" },
  { sessionId: "happiness", photographer: "mahmoud-adel", photographerName: "محمود عادل", place: "هابينيس حلوان" }
];

const BOOKING_STATUSES = new Set(["pending", "confirmed", "cancelled", "expired"]);
const BOOKING_COLUMNS =
  "id, session_id, photographer_key, photographer_name, place, date, start_min, end_min, client_name, client_phone, package, notes, status, expires_at, google_event_id, created_at, updated_at";
const HOURS_COLUMNS =
  "session_id, photographer_key, photographer_name, place, days, open_min, close_min, duration_min, enabled, note, updated_at";

let schemaReady = false;

async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      photographer_key TEXT NOT NULL,
      photographer_name TEXT NOT NULL,
      place TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      start_min INTEGER NOT NULL,
      end_min INTEGER NOT NULL,
      client_name TEXT NOT NULL,
      client_phone TEXT NOT NULL,
      package TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
      expires_at TEXT,
      google_event_id TEXT NOT NULL DEFAULT '',
      ip_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS booking_hours (
      session_id TEXT PRIMARY KEY,
      photographer_key TEXT NOT NULL,
      photographer_name TEXT NOT NULL,
      place TEXT NOT NULL DEFAULT '',
      days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
      open_min INTEGER NOT NULL,
      close_min INTEGER NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 90,
      enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  for (const statement of [
    "CREATE INDEX IF NOT EXISTS idx_bookings_photographer_date ON bookings (photographer_key, date, status)",
    "CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings (date, start_min)",
    "CREATE INDEX IF NOT EXISTS idx_bookings_ip_time ON bookings (ip_hash, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_bookings_status_expiry ON bookings (status, expires_at)"
  ]) {
    try {
      await env.DB.prepare(statement).run();
    } catch {}
  }
  for (const row of HOURS_SEED) {
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO booking_hours (session_id, photographer_key, photographer_name, place, days, open_min, close_min, duration_min, enabled, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).bind(row.sessionId, row.photographer, row.photographerName, row.place, row.days, row.openMin, row.closeMin, row.durationMin, row.note).run();
    } catch {}
  }
  for (const row of HOURS_PLACEHOLDERS) {
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO booking_hours (session_id, photographer_key, photographer_name, place, days, open_min, close_min, duration_min, enabled, note)
         VALUES (?, ?, ?, ?, '0,1,2,3,4,5,6', 600, 1320, 90, 0, 'محتاج مواعيد المكان')`
      ).bind(row.sessionId, row.photographer, row.photographerName, row.place).run();
    } catch {}
  }
  schemaReady = true;
}

// الحجز المؤقت اللي صاحبه مابعتش رسالة الواتساب بيسيب الميعاد مقفول للأبد لو سبناه.
async function releaseExpiredBookings(env) {
  try {
    await env.DB.prepare(
      "UPDATE bookings SET status = 'expired', updated_at = datetime('now') WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= datetime('now')"
    ).run();
  } catch {}
}

function bookingTodayCairo() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  } catch {
    const now = new Date(Date.now() + 2 * 60 * 60 * 1000);
    return now.toISOString().slice(0, 10);
  }
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function daysBetween(from, to) {
  const a = Date.parse(from + "T00:00:00Z");
  const b = Date.parse(to + "T00:00:00Z");
  if (Number.isNaN(a) || Number.isNaN(b)) return Infinity;
  return Math.round((b - a) / 86400000);
}

function weekdayOf(date) {
  return new Date(date + "T00:00:00Z").getUTCDay();
}

function timeLabel(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

function openDays(row) {
  return String(row.days || "")
    .split(",")
    .map(value => value.trim())
    .filter(value => /^[0-6]$/.test(value));
}

function buildSlots(row) {
  const slots = [];
  const openMin = Number(row.open_min);
  const closeMin = Number(row.close_min);
  const duration = Number(row.duration_min);
  const last = closeMin - duration;
  for (let start = openMin; start <= last; start += BOOKING_CONFIG.stepMin) {
    slots.push({ start, end: start + duration, time: timeLabel(start), endTime: timeLabel(start + duration) });
  }
  return slots;
}

function overlaps(slot, rows) {
  for (const row of rows) {
    if (row.start_min < slot.end + BOOKING_CONFIG.gapMin && row.end_min + BOOKING_CONFIG.gapMin > slot.start) return true;
  }
  return false;
}

async function loadActiveBookings(env, photographerKey, date) {
  const { results } = await env.DB.prepare(
    `SELECT start_min, end_min FROM bookings
     WHERE photographer_key = ? AND date = ?
       AND (status = 'confirmed' OR (status = 'pending' AND expires_at > datetime('now')))`
  ).bind(photographerKey, date).all();
  return results || [];
}

async function hoursFor(env, sessionId) {
  const row = await env.DB.prepare(
    "SELECT " + HOURS_COLUMNS + " FROM booking_hours WHERE session_id = ? AND enabled = 1 LIMIT 1"
  ).bind(sessionId).first();
  return row || null;
}

function slotsPayload(row, slots) {
  return {
    blocking: true,
    duration: Number(row.duration_min),
    openTime: timeLabel(Number(row.open_min)),
    closeTime: timeLabel(Number(row.close_min)),
    days: openDays(row),
    note: row.note || "",
    slots
  };
}

async function availability(request, env, url) {
  const sessionId = String(url.searchParams.get("session") || "");
  const date = String(url.searchParams.get("date") || "");
  if (!env.DB) return json({ error: "الحجز غير متاح حاليًا." }, 503);
  await ensureSchema(env);
  const row = await hoursFor(env, sessionId);
  // البوابة: مفيش مواعيد متأكدة للمكان ده = مفيش شبكة، والفورم القديم زي ما هو.
  if (!row) return json({ blocking: false, slots: [] });
  if (!date) return json(slotsPayload(row, []));

  if (!validDate(date)) return json({ error: "التاريخ غير صحيح." }, 400);
  const today = bookingTodayCairo();
  const ahead = daysBetween(today, date);
  if (ahead < 0) return json({ error: "التاريخ فات." }, 400);
  if (ahead > BOOKING_CONFIG.maxDaysAhead) return json({ error: "التاريخ بعيد جدًا." }, 400);

  if (!openDays(row).includes(String(weekdayOf(date)))) {
    return json({ ...slotsPayload(row, []), closed: true, message: "المكان مقفول في اليوم ده. اختار يوم تاني." });
  }

  await releaseExpiredBookings(env);
  const rows = await loadActiveBookings(env, row.photographer_key, date);
  const slots = buildSlots(row).map(slot => ({
    time: slot.time,
    endTime: slot.endTime,
    available: !overlaps(slot, rows)
  }));
  return json(slotsPayload(row, slots));
}

function cleanText(value, max) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

async function createBooking(request, env) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (!env.DB) return json({ error: "الحجز غير متاح حاليًا." }, 503);

  let body;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 8000) return json({ error: "حجم البيانات أكبر من المسموح." }, 413);
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }

  await ensureSchema(env);
  const sessionId = cleanText(body?.session, 40);
  const row = await hoursFor(env, sessionId);
  if (!row) return json({ error: "الحجز غير متاح هنا حاليًا." }, 400);

  const date = cleanText(body?.date, 10);
  const time = cleanText(body?.time, 5);
  const name = cleanText(body?.name, 80);
  const phone = String(body?.phone || "").replace(/[^0-9]/g, "");
  const packageLabel = cleanText(body?.package, 80);
  const notes = cleanText(body?.notes, 300);
  const place = cleanText(body?.place, 120);

  if (!validDate(date)) return json({ error: "اختار تاريخ المناسبة." }, 400);
  const today = bookingTodayCairo();
  const ahead = daysBetween(today, date);
  if (ahead < 0) return json({ error: "التاريخ فات، اختار يوم جاي." }, 400);
  if (ahead > BOOKING_CONFIG.maxDaysAhead) return json({ error: "التاريخ بعيد جدًا." }, 400);
  if (name.length < 3) return json({ error: "اكتب اسمك بالكامل." }, 400);
  if (!/^01[0-9]{9}$/.test(phone)) return json({ error: "رقم الموبايل لازم يبدأ بـ 01 ويكون 11 رقم." }, 400);
  if (!openDays(row).includes(String(weekdayOf(date)))) {
    return json({ error: "المكان مقفول في اليوم ده. اختار يوم تاني." }, 400);
  }

  await releaseExpiredBookings(env);

  const slot = buildSlots(row).find(item => item.time === time);
  if (!slot) return json({ error: "اختار ميعاد من المواعيد المتاحة." }, 400);

  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET || "bookings");
  const random = crypto.getRandomValues(new Uint8Array(12));
  const id = "bk-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");

  // الفحص والكتابة في أمر واحد: لو حد تاني خد الميعاد في نفس اللحظة، الصف مش هيتكتب.
  const result = await env.DB.prepare(`
    INSERT INTO bookings (id, session_id, photographer_key, photographer_name, place, date, start_min, end_min, client_name, client_phone, package, notes, status, expires_at, ip_hash)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now', '+' || ? || ' hours'), ?
    WHERE (
      SELECT COUNT(*) FROM bookings
      WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')
    ) < ?
    AND NOT EXISTS (
      SELECT 1 FROM bookings
      WHERE photographer_key = ?
        AND date = ?
        AND (status = 'confirmed' OR (status = 'pending' AND expires_at > datetime('now')))
        AND start_min < ?
        AND end_min + ? > ?
    )
  `).bind(
    id, sessionId, row.photographer_key, row.photographer_name, place || row.place, date, slot.start, slot.end,
    name, phone, packageLabel, notes, BOOKING_CONFIG.holdHours, ipHash,
    ipHash, BOOKING_CONFIG.maxPerIpPerHour,
    row.photographer_key, date, slot.end + BOOKING_CONFIG.gapMin, BOOKING_CONFIG.gapMin, slot.start
  ).run();

  if ((result.meta?.changes || 0) !== 1) {
    const rows = await loadActiveBookings(env, row.photographer_key, date);
    if (overlaps(slot, rows)) {
      return json({
        error: "الميعاد ده اتحجز. اختار ميعاد تاني.",
        code: "slot_taken",
        slots: buildSlots(row).map(item => ({ time: item.time, endTime: item.endTime, available: !overlaps(item, rows) }))
      }, 409);
    }
    return json({ error: "وصلنا طلبات كثيرة من نفس الجهاز. جرّب تاني بعد شوية." }, 429);
  }

  return json({
    ok: true,
    booking: {
      id,
      date,
      time: slot.time,
      endTime: slot.endTime,
      photographer: row.photographer_name,
      holdUntil: new Date(Date.now() + BOOKING_CONFIG.holdHours * 3600 * 1000).toISOString()
    }
  }, 201);
}

function cleanDays(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  const days = [...new Set(list.map(item => String(item).trim()).filter(item => /^[0-6]$/.test(item)))];
  return days.sort().join(",");
}

async function handleBookingApi(request, env) {
  const url = new URL(request.url);

  if (url.pathname === "/api/bookings/availability" && request.method === "GET") {
    return availability(request, env, url);
  }
  if (url.pathname === "/api/bookings" && request.method === "POST") {
    return createBooking(request, env);
  }
  if (url.pathname === "/api/bookings") return json({ error: "الطريقة غير مدعومة." }, 405);

  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureSchema(env);

  if (url.pathname === "/api/admin/bookings" && request.method === "GET") {
    await releaseExpiredBookings(env);
    const { results } = await env.DB.prepare(
      "SELECT " + BOOKING_COLUMNS + " FROM bookings ORDER BY date ASC, start_min ASC LIMIT 300"
    ).all();
    return json({ bookings: results || [], config: BOOKING_CONFIG });
  }

  if (url.pathname === "/api/admin/hours" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT " + HOURS_COLUMNS + " FROM booking_hours ORDER BY place ASC"
    ).all();
    return json({ hours: results || [] });
  }

  const hoursMatch = url.pathname.match(/^\/api\/admin\/hours\/([a-z0-9-]{2,40})$/);
  if (hoursMatch) {
    if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    }
    const days = cleanDays(body?.days);
    const openMin = Number(body?.openMin);
    const closeMin = Number(body?.closeMin);
    const durationMin = Number(body?.durationMin);
    const enabled = body?.enabled ? 1 : 0;
    if (!days) return json({ error: "اختار يوم واحد على الأقل." }, 400);
    if (!Number.isInteger(openMin) || !Number.isInteger(closeMin) || openMin < 0 || closeMin > 24 * 60 || closeMin <= openMin) {
      return json({ error: "المواعيد غير صحيحة." }, 400);
    }
    if (!Number.isInteger(durationMin) || durationMin < 30 || durationMin > 600) {
      return json({ error: "مدة الجلسة غير صحيحة." }, 400);
    }
    const existing = await env.DB.prepare("SELECT session_id FROM booking_hours WHERE session_id = ?").bind(hoursMatch[1]).first();
    if (!existing) return json({ error: "المكان غير موجود." }, 404);
    await env.DB.prepare(
      `UPDATE booking_hours SET days = ?, open_min = ?, close_min = ?, duration_min = ?, enabled = ?, note = ?, updated_at = datetime('now')
       WHERE session_id = ?`
    ).bind(days, openMin, closeMin, durationMin, enabled, cleanText(body?.note, 200), hoursMatch[1]).run();
    return json({ ok: true, sessionId: hoursMatch[1] });
  }

  const match = url.pathname.match(/^\/api\/admin\/bookings\/(bk-[a-f0-9]{24})$/);
  if (!match) return json({ error: "الحجز غير موجود." }, 404);
  if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "بيانات الطلب غير صحيحة." }, 400);
  }
  const status = String(body?.status || "");
  if (!BOOKING_STATUSES.has(status)) return json({ error: "الحالة غير معروفة." }, 400);

  const result = await env.DB.prepare(
    "UPDATE bookings SET status = ?, updated_at = datetime('now'), expires_at = CASE WHEN ? = 'confirmed' THEN NULL ELSE expires_at END WHERE id = ?"
  ).bind(status, status, match[1]).run();
  if ((result.meta?.changes || 0) !== 1) return json({ error: "الحجز غير موجود." }, 404);
  return json({ ok: true, id: match[1], status });
}

export { handleBookingApi, ensureSchema, BOOKING_CONFIG };
