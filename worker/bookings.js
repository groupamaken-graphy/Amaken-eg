import { loadBlocks, syncState } from "./calendar-blocks.js";
import { recordAndSendRequest } from "./requests.js";
import { json, sameOrigin, hashIp, validSession } from "./http.js";
import { PLACES, SESSION_BOOKING, PHOTOGRAPHER_KEYS } from "./booking-map.js";
import { PLACE_FACTS, SESSION_PACKAGES } from "./place-facts.js";
import { PLACE_BOOKING_CONTACTS } from "./place-contacts.js";
import { SEO } from "./seo-data.js";
import {
  calendarSettings,
  saveCalendarSettings,
  callCalendar,
  fetchBusyRange,
  pushBookingToCalendar,
  syncBookingStatusToCalendar
} from "./calendar.js";

// الحجوزات: الميعاد بيتقفل في قاعدة البيانات قبل ما العميل يروح واتساب.
// الجدول ده هو مصدر الحقيقة الوحيد للمواعيد المتاحة، والفحص بيحصل جوه قاعدة البيانات
// نفسها (INSERT ... WHERE NOT EXISTS) عشان اتنين ميحجزوش نفس الميعاد في نفس اللحظة.
//
// المواعيد لكل مكان في جدول booking_place_hours، والجلسات بتاخد مواعيد مكانها
// من الخريطة المولّدة worker/booking-map.js. أي مكان مواعيده مش مفعّلة مابيعرضش
// شبكة مواعيد خالص، والعميل بيكمل على واتساب زي الأول.
//
// بعد ما الحجز يتحفظ، بيتكتب في تقويم «حجوزات Amaken» عن طريق جسر Apps Script
// (worker/calendar.js). التقويم مش شرط: لو الجسر وقع الحجز بيفضل محفوظ والميعاد مقفول.

const BOOKING_CONFIG = {
  gapMin: 15, // راحة بين الجلسات (افتراضي، وكل مكان بيقدر يغيّرها)
  stepMin: 30, // كل قد إيه يظهر ميعاد جديد (افتراضي، وكل مكان بيقدر يغيّره)
  holdHours: 24, // الحجز اللي ماتأكدش بيتفك لوحده
  maxPerIpPerHour: 8,
  maxDaysAhead: 180,
  // آخر يوم ممكن الحجز فيه. السنة اللي بعدها مش بتظهر في التقويم خالص.
  lastBookableDay: "2027-12-31"
};

// بذرة أول مرة بس. بعد كده المصدر الوحيد للمواعيد هو جدول booking_place_hours
// اللي بيتعدّل من لوحة التحكم: ساعة الفتح والقفل، المدة، الأيام، والملاحظات (صيف/شتا).
const PLACE_HOURS_SEED = [
  {
    placeId: "flamingo-location",
    days: "0,1,2,3,4,5,6",
    openMin: 12 * 60,
    closeMin: 20 * 60,
    durationMin: 90,
    gapMin: 15,
    stepMin: 30,
    note: "من 12 الضهر لـ 8 بالليل. الشتا والصيف زي بعض لحد ما يتقال غير كده."
  },
  {
    placeId: "rehana-place",
    days: "0,1,2,3,4,5,6",
    openMin: 12 * 60,
    closeMin: 17 * 60,
    durationMin: 60,
    gapMin: 30,
    stepMin: 90,
    note: "جلسة ساعة، وبعدها نص ساعة راحة. من 12 الضهر لـ 5 العصر."
  },
  {
    placeId: "mosheer-place",
    days: "0,1,2,3,4,5,6",
    openMin: 12 * 60,
    closeMin: 17 * 60,
    durationMin: 60,
    gapMin: 30,
    stepMin: 90,
    note: "جلسة ساعة، وبعدها نص ساعة راحة. من 12 الضهر لـ 5 العصر."
  }
];

// مواعيد خاصة بجلسة معينة: بتغلب مواعيد المكان لما تكون مفعّلة.
// جلسة إبراهيم مطر في فلامنجو وفي فيلا ريحانة: الخميس والجمعة والاثنين بس،
// ميعادين في اليوم (1:30 و3:30 العصر)، كل واحد ساعة ونص وبعده نص ساعة راحة.
const SESSION_HOURS_SEED = [
  {
    sessionId: "flamingo",
    days: "1,4,5",
    openMin: 13 * 60 + 30,
    closeMin: 17 * 60,
    durationMin: 90,
    gapMin: 30,
    stepMin: 120,
    note: "الخميس والجمعة والاثنين بس. ميعادين: 1:30 و3:30 العصر."
  },
  {
    sessionId: "rehana",
    days: "1,4,5",
    openMin: 13 * 60 + 30,
    closeMin: 17 * 60,
    durationMin: 90,
    gapMin: 30,
    stepMin: 120,
    note: "الخميس والجمعة والاثنين بس. ميعادين: 1:30 و3:30 العصر."
  },
  /* مسجد المشير — جلسات إبراهيم مطر الأربعة: الخميس والجمعة بس، ساعة و3 ساعة،
     مدة الجلسة ساعتين (كلام مسعد، ٢٧ ديسمبر ٢٠٢٦). */
  ...["mosheer", "mosheer-2", "mosheer-3", "mosheer-4"].map(sessionId => ({
    sessionId,
    days: "4,5",
    openMin: 13 * 60,
    closeMin: 17 * 60,
    durationMin: 120,
    gapMin: 0,
    stepMin: 120,
    note: "الخميس والجمعة بس. ميعادين: 1 و3 العصر، ومدة الجلسة ساعتين."
  }))
];

const BOOKING_STATUSES = new Set(["pending", "confirmed", "cancelled", "expired"]);
const BOOKING_COLUMNS =
  "id, session_id, photographer_key, photographer_name, place, date, start_min, end_min, client_name, client_phone, package, notes, status, expires_at, google_event_id, calendar_error, created_at, updated_at";
const HOURS_COLUMNS =
  "place_id, place, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note, updated_at";

let schemaReady = false;

/* خريطة أرقام الحجز: place id + session id → { phone, source }. */
function adminPlaceContacts() {
  const map = { ...PLACE_BOOKING_CONTACTS };
  for (const [sessionId, info] of Object.entries(SESSION_BOOKING || {})) {
    const contact = info && PLACE_BOOKING_CONTACTS[info.place];
    if (contact && !map[sessionId]) map[sessionId] = { ...contact, place: info.place };
  }
  return map;
}

const placeName = placeId => (PLACES.find(place => place.id === placeId) || {}).name || placeId;

async function ensureSchema(env) {
  if (schemaReady) return;
  /* الفحص الأول: لو الجداول موجودة (وده الحال دايمًا بعد أول مرة) منعملش DDL خالص.
     الـDDL على D1 هو أغلى حاجة في الطلب البارد، وكان بيأخّر أقرب ميعاد ٧–١٠ ثواني. */
  try {
    await env.DB.prepare("SELECT 1 FROM booking_settings LIMIT 1").first();
    schemaReady = true;
    return;
  } catch {}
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
      calendar_error TEXT NOT NULL DEFAULT '',
      ip_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  try {
    await env.DB.prepare("ALTER TABLE bookings ADD COLUMN calendar_error TEXT NOT NULL DEFAULT ''").run();
  } catch {}
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS booking_place_hours (
      place_id TEXT PRIMARY KEY,
      place TEXT NOT NULL DEFAULT '',
      days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
      open_min INTEGER NOT NULL,
      close_min INTEGER NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 90,
      gap_min INTEGER NOT NULL DEFAULT 15,
      step_min INTEGER NOT NULL DEFAULT 30,
      enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  for (const column of [
    "ALTER TABLE booking_place_hours ADD COLUMN gap_min INTEGER NOT NULL DEFAULT 15",
    "ALTER TABLE booking_place_hours ADD COLUMN step_min INTEGER NOT NULL DEFAULT 30"
  ]) {
    try {
      await env.DB.prepare(column).run();
    } catch {}
  }
  // مواعيد جلسة بعينها بتغلب مواعيد المكان (زي جلسة إبراهيم في فلامنجو وريحانة).
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS booking_session_hours (
      session_id TEXT PRIMARY KEY,
      days TEXT NOT NULL DEFAULT '0,1,2,3,4,5,6',
      open_min INTEGER NOT NULL,
      close_min INTEGER NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 90,
      gap_min INTEGER NOT NULL DEFAULT 30,
      step_min INTEGER NOT NULL DEFAULT 90,
      enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  for (const row of SESSION_HOURS_SEED) {
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO booking_session_hours (session_id, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).bind(row.sessionId, row.days, row.openMin, row.closeMin, row.durationMin, row.gapMin, row.stepMin, row.note).run();
    } catch {}
  }
  // كاش مواعيد التقويم: الحجوزات اللي بتيجي من بره الموقع (تطبيق الواتساب) بتتقري من التقويم
  // وبتتحفظ هنا لثواني، والحجز نفسه بيتأكد من التقويم لحظيًا قبل ما يقفل الميعاد.
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS booking_calendar_cache (
      date TEXT PRIMARY KEY,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
      payload TEXT NOT NULL DEFAULT '[]'
    )
  `).run();
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS booking_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT '',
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
  // الأماكن اللي مواعيدها متأكدة: بتتفتح من الأول، وأي تعديل بعد كده من اللوحة بيفضل.
  for (const row of PLACE_HOURS_SEED) {
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO booking_place_hours (place_id, place, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).bind(row.placeId, placeName(row.placeId), row.days, row.openMin, row.closeMin, row.durationMin, row.gapMin, row.stepMin, row.note).run();
    } catch {}
  }
  // باقي الأماكن بتظهر في اللوحة مقفولة، وأول ما مواعيدها تتكتب وتتفعّل الشبكة بتظهر عندها بس.
  for (const place of PLACES) {
    if (PLACE_HOURS_SEED.some(row => row.placeId === place.id)) continue;
    try {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO booking_place_hours (place_id, place, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note)
         VALUES (?, ?, '0,1,2,3,4,5,6', 600, 1320, 90, 15, 30, 0, 'محتاج مواعيد المكان')`
      ).bind(place.id, place.name).run();
    } catch {}
  }
  // ترحيل المواعيد القديمة اللي كانت لكل جلسة (جدول booking_hours) للمواعيد الجديدة لكل مكان.
  try {
    const { results } = await env.DB.prepare(
      "SELECT session_id, days, open_min, close_min, duration_min, note FROM booking_hours WHERE enabled = 1"
    ).all();
    for (const row of results || []) {
      const mapped = SESSION_BOOKING[row.session_id];
      if (!mapped || !mapped.place) continue;
      await env.DB.prepare(
        `UPDATE booking_place_hours SET days = ?, open_min = ?, close_min = ?, duration_min = ?, note = ?, updated_at = datetime('now')
         WHERE place_id = ?`
      ).bind(row.days, row.open_min, row.close_min, row.duration_min, row.note || "", mapped.place).run();
    }
  } catch {}
  schemaReady = true;
}

// الحجز المؤقت اللي صاحبه مابعتش رسالة الواتساب بيسيب الميعاد مقفول للأبد لو سبناه.
/* الحجز المبدئي اللي بيخلص وقته لازم يخرج من التقويم كمان، مش من الجدول بس.
   من غير كده كل حجز مهجور بيسيب حدث وراه، وبعد شهر التقويم يبقى مليان أشباح
   بتقفل مواعيد حقيقية. بنمسح الحدث بنفس رقمه (google_event_id). */
const EXPIRE_CALENDAR_BATCH = 5;

/* نبضة الكرون: بنسجّل كل مرة الكرون الخمس دقايق بيصحى، عشان نقدر نتأكد
   إنه بيشتغل فعلًا من غير ما نستنى حجز يخلص وقته. جدول صغير، قراءة بس من الأدمن. */
export async function recordCronHeartbeat(env) {
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS cron_heartbeat (id TEXT PRIMARY KEY, last_run TEXT NOT NULL, runs INTEGER NOT NULL DEFAULT 0)"
    ).run();
    await env.DB.prepare(
      "INSERT INTO cron_heartbeat (id, last_run, runs) VALUES ('five_min', datetime('now'), 1) " +
      "ON CONFLICT(id) DO UPDATE SET last_run = datetime('now'), runs = cron_heartbeat.runs + 1"
    ).run();
  } catch {}
}

export async function releaseExpiredBookings(env) {
  let expired = [];
  try {
    const { results } = await env.DB.prepare(
      "SELECT " + BOOKING_COLUMNS + " FROM bookings WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= datetime('now') LIMIT " + EXPIRE_CALENDAR_BATCH
    ).all();
    expired = results || [];
  } catch {}
  try {
    await env.DB.prepare(
      "UPDATE bookings SET status = 'expired', updated_at = datetime('now') WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= datetime('now')"
    ).run();
  } catch {}
  // الحدث بيتشال بعد ما الصف يتقفل، ولو الجسر واقع الخطأ بيتسجل على الحجز
  // وبنسيبه لنداء جاي، بدل ما نعطّل الطلب اللي في إيدنا.
  for (const row of expired) {
    if (!row || !row.google_event_id) continue;
    try {
      await syncBookingStatusToCalendar(env, { ...row, status: "cancelled" });
    } catch {}
  }
  // إعادة محاولة للصفوف اللي اتقفلت قبل كده وحدثها لسه ما اتشالش (الجسر كان واقع).
  // النجاح بيفضّي google_event_id، فالصف بيخرج من الطابور لوحده.
  let stuck = [];
  try {
    const { results } = await env.DB.prepare(
      "SELECT " + BOOKING_COLUMNS + " FROM bookings WHERE status = 'expired' AND google_event_id IS NOT NULL AND google_event_id <> '' LIMIT " + EXPIRE_CALENDAR_BATCH
    ).all();
    stuck = results || [];
  } catch {}
  for (const row of stuck) {
    if (!row || !row.google_event_id) continue;
    try {
      await syncBookingStatusToCalendar(env, { ...row, status: "cancelled" });
    } catch {}
  }
}

/* اللي بيتعرض في صفحة «حجزي»: بيانات الحجز من غير التليفون، وزرار الإلغاء بيتفعّل
   لو الحجز لسه قدامه وقت ولسه مش ملغي. */
function publicBooking(row) {
  const status = String(row.status || "pending");
  const ahead = bookingIsAhead(row);
  return {
    id: row.id,
    place: row.place || "",
    photographer: row.photographer_name || "",
    date: row.date || "",
    time: timeLabel(Number(row.start_min || 0)),
    endTime: timeLabel(Number(row.end_min || 0)),
    name: row.client_name || "",
    package: row.package || "",
    status,
    canCancel: ahead && (status === "pending" || status === "confirmed")
  };
}

/* مقارنة بوقت القاهرة، مش UTC: الحجز اللي فات ميعاده ما بيتلغيش من الصفحة. */
function bookingIsAhead(row) {
  const now = bookingNowCairo();
  const today = now.slice(0, 10);
  const date = String(row.date || "");
  if (date > today) return true;
  if (date < today) return false;
  const minutes = Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16));
  return Number(row.start_min || 0) > minutes;
}

function bookingNowCairo() {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    }).formatToParts(new Date());
    const get = type => (parts.find(part => part.type === type) || {}).value || "";
    return get("year") + "-" + get("month") + "-" + get("day") + " " + get("hour") + ":" + get("minute");
  } catch {
    return new Date().toISOString().slice(0, 16).replace("T", " ");
  }
}

/* أقل مدة بين الحجز والميعاد: ٢٤ ساعة. القاعدة دي بتتنفّذ على السيرفر،
   فمش ممكن حد يلتف عليها من الواجهة أو بطلب مباشر. */
const BOOKING_MIN_LEAD_MS = 24 * 60 * 60 * 1000;

function cairoOffsetMs(utcMs) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo", hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    }).formatToParts(new Date(utcMs));
    const get = type => Number((parts.find(part => part.type === type) || {}).value || 0);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
    return asUtc - utcMs;
  } catch {
    return 2 * 60 * 60 * 1000;
  }
}

/* لحظة بداية الميعاد بتوقيت القاهرة، كرقم UTC صريح. */
function slotStartMs(date, minutes) {
  const [y, m, d] = String(date).split("-").map(Number);
  const naive = Date.UTC(y, m - 1, d, 0, 0, 0) + Number(minutes) * 60000;
  return naive - cairoOffsetMs(naive);
}

/* الميعاد قريب جدًا؟ (أقل من ٢٤ ساعة من دلوقتي) */
function slotTooSoon(date, minutes) {
  return slotStartMs(date, minutes) - Date.now() < BOOKING_MIN_LEAD_MS;
}

function bookingTodayCairo() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  } catch {
    const now = new Date(Date.now() + 2 * 60 * 60 * 1000);
    return now.toISOString().slice(0, 10);
  }
}

/* أول يوم في الشهر الحالي بتوقيت القاهرة، بصيغة YYYY-MM-01. */
function cairoMonthStart() {
  return bookingTodayCairo().slice(0, 8) + "01";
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

function slotStep(row) {
  const step = Number(row.step_min) || BOOKING_CONFIG.stepMin;
  return step > 0 ? step : BOOKING_CONFIG.stepMin;
}

function slotGap(row) {
  const gap = row.gap_min === undefined || row.gap_min === null ? BOOKING_CONFIG.gapMin : Number(row.gap_min);
  return Number.isFinite(gap) && gap >= 0 ? gap : BOOKING_CONFIG.gapMin;
}

function buildSlots(row) {
  const slots = [];
  const openMin = Number(row.open_min);
  const closeMin = Number(row.close_min);
  const duration = Number(row.duration_min);
  const last = closeMin - duration;
  for (let start = openMin; start <= last; start += slotStep(row)) {
    slots.push({ start, end: start + duration, time: timeLabel(start), endTime: timeLabel(start + duration) });
  }
  return slots;
}

function overlaps(slot, rows, gapMin) {
  const gap = gapMin === undefined ? BOOKING_CONFIG.gapMin : gapMin;
  for (const row of rows) {
    if (row.start_min < slot.end + gap && row.end_min + gap > slot.start) return true;
  }
  return false;
}

async function loadActiveBookings(env, photographerKey, date) {
  const { results } = await env.DB.prepare(
    `SELECT start_min, end_min, session_id, place FROM bookings
     WHERE photographer_key = ? AND date = ?
       AND (status = 'confirmed' OR (status = 'pending' AND expires_at > datetime('now')))`
  ).bind(photographerKey, date).all();
  return results || [];
}

// المكان اللي الحجز اتعمل فيه: بنجيبه من خريطة الجلسات، ولو الجلسة مش معروفة بنقارن الاسم.
function bookingPlaceId(row, placeId) {
  const mapped = SESSION_BOOKING[row.session_id];
  if (mapped && mapped.place) return mapped.place;
  return row.place === placeName(placeId) ? placeId : "";
}

// قاعدة المصور: لو اتحجز في مكان يوم، باقي أماكنه مقفولة اليوم كله.
// المكان اللي بيصور فيه بيفضل مفتوح وياخد حجوزات ورا بعض.
function bookedElsewhere(rows, placeId) {
  return (rows || []).some(row => bookingPlaceId(row, placeId) !== placeId);
}

// قراءة التقويم: بنشوف حجوزات الواتساب اللي ماجاتش من الموقع.
// الحدث بيمنع الميعاد لو نصه (العنوان/المكان) فيه اسم المكان أو اسم المصور.
const BUSY_WINDOW_DAYS = 7;
const BUSY_TTL_SECONDS = 180;
const MATCH_STOPWORDS = new Set([
  "فيلا", "قاعة", "فندق", "لوكيشن", "سيشن", "مكان", "قصر", "حديقة", "جزيرة", "بلازا", "بانوراما",
  "المعادي", "مدينة", "نصر", "شبرا", "القاهرة", "الجيزة", "حلوان", "مصر", "session", "location", "hotel", "villa"
]);

function matchTokens(placeId) {
  return placeName(placeId)
    .split(/[\s–—\-.,()]+/)
    .map(token => token.replace(/[^\u0600-\u06FFA-Za-z0-9]/g, ""))
    .filter(token => token.length >= 3 && !MATCH_STOPWORDS.has(token) && !MATCH_STOPWORDS.has(token.toLowerCase()));
}

function busyEventsBlock(events, slot, gapMin, placeId, photographerName) {
  const tokens = matchTokens(placeId);
  const name = String(photographerName || "").trim();
  const gap = gapMin === undefined ? BOOKING_CONFIG.gapMin : gapMin;
  for (const event of events || []) {
    const start = Number(event && event.startMin);
    const end = Number(event && event.endMin);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (!(start < slot.end + gap && end + gap > slot.start)) continue;
    const text = [event.title, event.location].filter(Boolean).join(" ");
    if (name && text.includes(name)) return true;
    if (tokens.some(token => text.includes(token))) return true;
  }
  return false;
}

function addDays(date, days) {
  const stamp = Date.parse(date + "T00:00:00Z");
  if (Number.isNaN(stamp)) return date;
  return new Date(stamp + days * 86400000).toISOString().slice(0, 10);
}

function busyAgeSeconds(fetchedAt) {
  const stamp = Date.parse(String(fetchedAt || "").replace(" ", "T") + "Z");
  if (Number.isNaN(stamp)) return Infinity;
  return Math.round((Date.now() - stamp) / 1000);
}

async function readBusyCache(env, date) {
  try {
    const row = await env.DB.prepare(
      "SELECT fetched_at, payload FROM booking_calendar_cache WHERE date = ? LIMIT 1"
    ).bind(date).first();
    if (!row) return { events: [], fresh: false };
    let events = [];
    try { events = JSON.parse(row.payload || "[]"); } catch {}
    return { events: Array.isArray(events) ? events : [], fresh: busyAgeSeconds(row.fetched_at) < BUSY_TTL_SECONDS };
  } catch {
    return { events: [], fresh: false };
  }
}

// بنقرا أسبوع كامل من التقويم في نداء واحد، وبنحفظ كل يوم لوحده.
async function refreshBusyWindow(env, fromDate) {
  const days = [];
  for (let i = 0; i < BUSY_WINDOW_DAYS; i++) days.push(addDays(fromDate, i));
  const result = await fetchBusyRange(env, days[0], days[days.length - 1]);
  await saveBusyCheck(env, result);
  if (!result.ok) return { ok: false, error: result.error || "", events: [] };
  const byDate = new Map(days.map(day => [day, []]));
  for (const event of result.events || []) {
    const day = String((event && event.date) || "");
    if (byDate.has(day)) byDate.get(day).push(event);
  }
  try {
    await env.DB.batch(days.map(day => env.DB.prepare(
      "INSERT INTO booking_calendar_cache (date, fetched_at, payload) VALUES (?, datetime('now'), ?) " +
      "ON CONFLICT(date) DO UPDATE SET fetched_at = datetime('now'), payload = excluded.payload"
    ).bind(day, JSON.stringify(byDate.get(day)))));
  } catch {}
  return { ok: true, events: byDate.get(fromDate) || [] };
}

// الجلسة -> المكان اللي فيه المواعيد + المصور اللي الميعاد بيتقفل باسمه.
// الجلسات المعروفة بتيجي من الخريطة المولّدة، والجلسات المضافة من اللوحة من جدول site_sessions.
async function resolveSession(env, sessionId) {
  if (!/^[a-z0-9-]{2,40}$/.test(sessionId)) return null;
  const known = SESSION_BOOKING[sessionId];
  if (known) {
    return {
      sessionId,
      placeId: known.place || "",
      photographerKey: known.photographerKey || "",
      photographerName: known.photographerName || "",
      packages: known.packages || {}
    };
  }
  try {
    const row = await env.DB.prepare(
      "SELECT id, place_id, photographer, packages FROM site_sessions WHERE id = ? AND status = 'published' LIMIT 1"
    ).bind(sessionId).first();
    if (row) {
      const name = String(row.photographer || "").trim() || "إبراهيم مطر";
      const packages = {};
      try {
        const list = JSON.parse(row.packages || "[]");
        for (const item of Array.isArray(list) ? list : []) {
          const minutes = Number(item?.durationMin);
          if (item?.name && Number.isFinite(minutes) && minutes >= 30) packages[item.name] = minutes;
        }
      } catch {}
      return {
        sessionId,
        placeId: row.place_id || "",
        photographerKey: PHOTOGRAPHER_KEYS[name] || name,
        photographerName: name,
        packages
      };
    }
  } catch {}
  return null;
}

async function sessionHoursFor(env, sessionId) {
  if (!sessionId) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT session_id, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note FROM booking_session_hours WHERE session_id = ? LIMIT 1"
    ).bind(sessionId).first();
    if (!row || Number(row.enabled) !== 1) return null;
    return row;
  } catch {
    return null;
  }
}

/* خطة الحجز الموحّدة لكل جلسات الموقع: تلات مواعيد كل يوم.
   الميعاد التالت (٥:٣٠) بيتعرض بس لو ساعة قفل المكان بتسمح بجلسة كاملة.
   مفيش قايمة استثناءات: القيمة جاية من ساعة قفل المكان نفسه. */
const SESSION_PLAN = {
  days: "0,1,2,3,4,5,6",
  open_min: 810,
  duration_min: 90,
  gap_min: 15,
  step_min: 120,
  note: "",
  preferred: "15:30",
  discouraged: "17:30"
};

/* مدة الجلسة: جلسات فرق الأماكن (بورتو وفلامنجو) ساعة واحدة، وكل الباقي ساعة ونص.
   مواعيد اليوم نفسها ما بتتغيّرش، لأن المسافة بين المواعيد (step_min) هي اللي بتحددها. */
const SESSION_DURATION_MIN = { porto: 60, "flamingo-team": 60, "flamingo-team-2": 60 };

/* مواعيد محددة لكل جلسة، بقرار صاحب الموقع (٢٧ ديسمبر ٢٠٢٦): دي المواعيد الوحيدة
   اللي بتتعرض على الصفحات دي، ومفيش رجوع لخطة الموقع الافتراضية.
   الفتح والقفل والمدة مضبوطين عشان buildSlots يطلع المواعيد دي بالظبط:
   اللؤلؤة وفلامنجو (جلسة محمود عادل): ١ و٣ و٥ و٧، كل واحدة ساعة.
   حديقة الأزهر: ١:٣٠ و٣:٣٠ بس، والجلسة ساعتين. */
const SESSION_PLAN_OVERRIDES = {
  "loaloa-hotel": {
    days: "0,1,2,3,4,5,6",
    open_min: 13 * 60,
    close_min: 20 * 60,
    duration_min: 60,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ١ و٣ و٥ و٧، والجلسة ساعة."
  },
  "flamingo-adel": {
    days: "0,1,2,3,4,5,6",
    open_min: 13 * 60,
    close_min: 20 * 60,
    duration_min: 60,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ١ و٣ و٥ و٧، والجلسة ساعة."
  },
  /* هابينيس حلوان: قرار مسعد ١ يناير ٢٠٢٧ — المواعيد ٣ و٥ و٧ مساءً بس،
     بدل ١:٣٠ و٣:٣٠ و٥:٣٠. تجاوز للجلسة دي لوحدها، والخطة الافتراضية زي ما هي. */
  "happiness": {
    days: "0,1,2,3,4,5,6",
    open_min: 15 * 60,
    close_min: 21 * 60,
    duration_min: 90,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ٣ و٥ و٧ مساءً، والجلسة ساعة ونص."
  },
  "al-azhar-park": {
    days: "0,1,2,3,4,5,6",
    open_min: 13 * 60 + 30,
    close_min: 18 * 60,
    duration_min: 120,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ١:٣٠ و٣:٣٠، والجلسة ساعتين."
  },
  /* مسجد المشير: جلسات إبراهيم مطر الأربعة، الخميس والجمعة بس، ١ و٣، والجلسة ساعتين.
     (ده بدل أي أيام أو مواعيد كانت للمكان قبل كده.) */
  "mosheer": {
    days: "4,5",
    open_min: 13 * 60,
    close_min: 17 * 60,
    duration_min: 120,
    gap_min: 15,
    step_min: 120,
    note: "الخميس والجمعة بس: ١ و٣، والجلسة ساعتين."
  },
  "mosheer-2": {
    days: "4,5",
    open_min: 13 * 60,
    close_min: 17 * 60,
    duration_min: 120,
    gap_min: 15,
    step_min: 120,
    note: "الخميس والجمعة بس: ١ و٣، والجلسة ساعتين."
  },
  "mosheer-3": {
    days: "4,5",
    open_min: 13 * 60,
    close_min: 17 * 60,
    duration_min: 120,
    gap_min: 15,
    step_min: 120,
    note: "الخميس والجمعة بس: ١ و٣، والجلسة ساعتين."
  },
  "mosheer-4": {
    days: "4,5",
    open_min: 13 * 60,
    close_min: 17 * 60,
    duration_min: 120,
    gap_min: 15,
    step_min: 120,
    note: "الخميس والجمعة بس: ١ و٣، والجلسة ساعتين."
  },
  /* جزيرة المعادي: جلسة إبراهيم مطر، كل يوم، ١ و٣ و٥، والجلسة ساعة. */
  "maadi-island": {
    days: "0,1,2,3,4,5,6",
    open_min: 13 * 60,
    close_min: 18 * 60,
    duration_min: 60,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ١ و٣ و٥، والجلسة ساعة."
  },
  /* لوكيشن الفيلا: جلسة إبراهيم مطر، كل يوم، ١ و٣ و٥، والجلسة ساعة. */
  "villa": {
    days: "0,1,2,3,4,5,6",
    open_min: 13 * 60,
    close_min: 18 * 60,
    duration_min: 60,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ١ و٣ و٥، والجلسة ساعة."
  },
  /* بلازا لوكيشن: جلسة إبراهيم مطر، كل يوم، ١ و٣ و٥، والجلسة ساعة. */
  "plaza": {
    days: "0,1,2,3,4,5,6",
    open_min: 13 * 60,
    close_min: 18 * 60,
    duration_min: 60,
    gap_min: 15,
    step_min: 120,
    note: "المواعيد: ١ و٣ و٥، والجلسة ساعة."
  }
};

/* لو المكان مالوش ساعة قفل مسجّلة، بنفترض ٧:٠٠ م — يعني الميعاد التالت بيتعرض.
   أول ما تتحط ساعة قفل حقيقية للمكان، الميعاد بيزيد أو يختفي لوحده. */
const PLACE_CLOSE_FALLBACK = 1140;

function placeCloseFromData(placeId) {
  const place = PLACES.find(item => item && item.id === placeId);
  const value = Number(place && place.closeMin);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

async function placeCloseMinutes(env, placeId) {
  const fromData = placeCloseFromData(placeId);
  if (fromData) return fromData;
  try {
    // ساعة القفل بتتقرا حتى لو شبكة مواعيد المكان مقفولة: القيمة دي حقيقة عن المكان،
    // مش إعداد للحجز. enabled بيتحكم في الجدول القديم بس.
    const row = await env.DB.prepare(
      "SELECT close_min FROM booking_place_hours WHERE place_id = ? ORDER BY enabled DESC LIMIT 1"
    ).bind(placeId).first();
    const value = Number(row && row.close_min);
    if (Number.isFinite(value) && value > 0) return value;
  } catch {}
  return PLACE_CLOSE_FALLBACK;
}

async function hoursFor(env, placeId, sessionId, session) {
  if (!placeId) return null;
  // أي طلب جاي من جلسة بيمشي على خطة الموقع الموحّدة، ومواعيد المكان المضبوطة
  // بقت متجاوَزة بقرار صاحب الموقع. قراءة الدفعة في صفحة الجلسات لسه على الجدول.
  if (session) {
    /* مواعيد الجلسة دي متحددة بالنص من صاحب الموقع: بتتعرض زي ما هي،
       ومش بتتأثر بساعة قفل المكان ولا بخطة الموقع. */
    const fixed = SESSION_PLAN_OVERRIDES[sessionId];
    if (fixed) {
      return { ...fixed, session_id: sessionId, preferred: "", discouraged: "", place_id: placeId, place: placeName(placeId) };
    }
    // الخطة بتعرض تلات مواعيد بالكتير: القفل بيتقفل عند ٧:٠٠ مهما كان المكان فاتح،
    // عشان مايطلعش ميعاد رابع بعد ٥:٣٠ في الأماكن اللي بتقفل متأخر.
    const close = Math.min(await placeCloseMinutes(env, placeId), PLACE_CLOSE_FALLBACK);
    const duration = SESSION_DURATION_MIN[sessionId] || SESSION_PLAN.duration_min;
    return { ...SESSION_PLAN, duration_min: duration, close_min: close, place_id: placeId, place: placeName(placeId) };
  }
  const row = await env.DB.prepare(
    "SELECT " + HOURS_COLUMNS + " FROM booking_place_hours WHERE place_id = ? AND enabled = 1 LIMIT 1"
  ).bind(placeId).first();
  return row || null;
}

// رسالة اليوم المقفول: لو القاعدة على الجلسة نفسها (زي جلسة إبراهيم في فلامنجو وريحانة)
// بنقول إن الجلسة مش متاحة، ولو القاعدة على المكان بنقول إن المكان مقفول.
function closedMessage(row) {
  if (row && row.session_id) return "الجلسة مش متاحة في اليوم ده. اختار يوم تاني.";
  return "المكان مقفول في اليوم ده. اختار يوم تاني.";
}

/* الميعاد المفضل: القيمة المكتوبة في الخطة، ولو مفيش، الميعاد الأقرب لـ٣ العصر.
   القاعدة (مسعد، ٢٩ ديسمبر): ٣:٠٠ م هو أفضل وقت تصوير، فالمواعيد ١/٣/٥ بتاخد
   العلامة على ٣:٠٠ زي ما ١:٣٠/٣:٣٠/٥:٣٠ بتاخدها على ٣:٣٠. */
function bestSlotTime(slots) {
  const target = 15 * 60;
  let best = "";
  let delta = Infinity;
  for (const slot of slots || []) {
    const parts = String(slot && slot.time || "").split(":").map(Number);
    if (parts.length < 2 || !Number.isFinite(parts[0])) continue;
    const minutes = parts[0] * 60 + parts[1];
    const diff = Math.abs(minutes - target);
    if (diff < delta) { delta = diff; best = String(slot.time); }
  }
  return best;
}

function slotsPayload(row, slots) {
  return {
    blocking: true,
    place: row.place || "",
    duration: Number(row.duration_min),
    gap: slotGap(row),
    step: slotStep(row),
    openTime: timeLabel(Number(row.open_min)),
    closeTime: timeLabel(Number(row.close_min)),
    days: openDays(row),
    note: row.note || "",
    preferred: row.preferred || bestSlotTime(slots),
    discouraged: row.discouraged || "",
    slots
  };
}

async function availability(request, env, ctx, url) {
  const sessionId = String(url.searchParams.get("session") || "");
  const date = String(url.searchParams.get("date") || "");
  if (!env.DB) return json({ error: "الحجز غير متاح حاليًا." }, 503);
  /* الكاش قبل أي شغل على قاعدة البيانات: نفس اليوم بيتسأل عنه كذا مرة
     (الفورم والتقويم)، والرد صالح ٤٥ ثانية بس والتحقق النهائي بيحصل وقت الحجز. */
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cached = await caches.default.match(cacheKey).catch(() => null);
  if (cached) return cached;
  await ensureSchema(env);
  const session = await resolveSession(env, sessionId);
  const row = session ? await hoursFor(env, session.placeId, sessionId, session) : null;
  // البوابة: مفيش مواعيد متأكدة للمكان ده = مفيش شبكة، والفورم القديم زي ما هو.
  if (!row) return json({ blocking: false, slots: [] });
  if (!date) return json(slotsPayload(row, []));

  if (!validDate(date)) return json({ error: "التاريخ غير صحيح." }, 400);
  const day = await availabilityForDate(env, ctx, session, row, date);
  if (day.error) return json({ error: day.error }, 400);
  return cachedJson(ctx, cacheKey, day);
}

/* مزامنة التقويم لو بايتة، المواعيد بقت مجهولة — مش فاضية.
   في الحالة دي بنسكّر الشبكة ونقول للزائر يكلّمنا، بدل ما نعرض كل حاجة فاضية
   ويحصل حجزين في نفس الميعاد.
   المدة ٦ ساعات مش ٩٠ دقيقة: المزامنة بتتشغّل من برّه، ولو فاتتها دورة واحدة
   كان الموقع بيعرض صفر مواعيد للزوار. البلوكات القديمة شوية أأمن بكتير من شاشة فاضية. */
const CALENDAR_STALE_MINUTES = 360;
const CALENDAR_STALE_MESSAGE = "المواعيد مش ظاهرة عندنا دلوقتي. كلّمنا على واتساب ونحدد لك الميعاد بنفسنا.";
function syncAgeMinutes(at) {
  const stamp = Date.parse(String(at || "").replace(" ", "T"));
  if (Number.isNaN(stamp)) return Infinity;
  return Math.round((Date.now() - stamp) / 60000);
}
async function calendarIsStale(env) {
  const state = await syncState(env).catch(() => null);
  if (!state || !state.at) return true;
  return syncAgeMinutes(state.at) > CALENDAR_STALE_MINUTES;
}

/* القاعدة الواحدة اللي بتحدد مواعيد اليوم: نفس الدالة بتخدم يوم واحد
   (الفورم) وشهر كامل (التقويم)، فأي ميعاد بيظهر في التقويم هو نفسه اللي بيتحجز. */
/* الميعاد المفضل للمصور (preferred) لو فاضي، وإلا أول ميعاد فاضي.
   الحجز بيفضّل الوقت اللي المصور بيحبه بدل ما ياخد أول ميعاد في اليوم. */
function preferredSlot(result, filter) {
  const slots = (result && Array.isArray(result.slots)) ? result.slots : [];
  const ok = typeof filter === "function" ? filter : (item => item && item.available);
  const wanted = result && result.preferred ? slots.find(item => item.time === result.preferred && ok(item)) : null;
  return wanted || slots.find(ok) || null;
}

function computeDaySlots(row, session, date, data) {
  const rows = data.rows || [];
  const blocks = data.blocks || [];
  const events = data.events || [];
  if (!openDays(row).includes(String(weekdayOf(date)))) {
    return { ...slotsPayload(row, []), closed: true, message: closedMessage(row) };
  }
  const gap = slotGap(row);
  /* المصور محجوز في مكان تاني النهارده: المواعيد بتفضل ظاهرة ومكتوب عليها
     «تم حجز المصور» بدل ما اليوم كله يختفي من غير سبب ظاهر للعميل. */
  const busyDay = message => ({
    ...slotsPayload(row, buildSlots(row).map(slot => ({ ...slot, available: false, taken: true, elsewhere: true }))),
    dayBlocked: true,
    message
  });
  if (bookedElsewhere(rows, session.placeId)) {
    return busyDay("المصور محجوز في مكان تاني اليوم ده. اختار يوم تاني.");
  }
  const photographerBlocks = blocks.filter(block => block.photographer_key && block.photographer_key === session.photographerKey);
  const placeBlocks = blocks.filter(block => block.place_id && block.place_id === session.placeId && (!block.photographer_key || block.photographer_key === session.photographerKey));
  const unassigned = blocks.filter(block => !block.photographer_key && !block.place_id);
  if (photographerBlocks.length && photographerBlocks.every(block => block.place_id && block.place_id !== session.placeId)) {
    return busyDay("المصور مشغول في مكان تاني اليوم ده حسب التقويم. اختار يوم تاني.");
  }
  const blockRows = photographerBlocks.concat(placeBlocks, unassigned);
  const slots = buildSlots(row).filter(slot => !slotTooSoon(date, slot.start)).map(slot => ({
    time: slot.time,
    endTime: slot.endTime,
    taken: overlaps(slot, rows, gap) || overlaps(slot, blockRows, gap) || busyEventsBlock(events, slot, gap, session.placeId, session.photographerName),
    elsewhere: false,
    available: !overlaps(slot, rows, gap)
      && !overlaps(slot, blockRows, gap)
      && !busyEventsBlock(events, slot, gap, session.placeId, session.photographerName)
  }));
  return slotsPayload(row, slots);
}

/* كل حسابات اليوم في مكان واحد: الحجز المفتوح، تقويم المصور، وحجوزات الموقع.
   الفانكشن دي هي المصدر الوحيد لمعنى «اليوم ده فيه ميعاد فاضي ولا لأ»،
   فالزرار في التقويم والشبكة في الفورم مش ممكن يختلفوا. */
async function availabilityForDate(env, ctx, session, row, date) {
  const today = bookingTodayCairo();
  const ahead = daysBetween(today, date);
  if (ahead < 0) return { error: "التاريخ فات." };
  if (daysBetween(today, BOOKING_CONFIG.lastBookableDay) < 0) return { error: "الحجز مقفول دلوقتي." };
  if (daysBetween(today, date) > daysBetween(today, BOOKING_CONFIG.lastBookableDay)) {
    return { error: "التاريخ بعيد جدًا." };
  }

  if (!openDays(row).includes(String(weekdayOf(date)))) {
    return { ...slotsPayload(row, []), closed: true, message: closedMessage(row) };
  }

  await releaseExpiredBookings(env);
  if (await calendarIsStale(env)) {
    return { ...slotsPayload(row, []), stale: true, message: CALENDAR_STALE_MESSAGE };
  }
  const rows = await loadActiveBookings(env, session.photographerKey, date);
  // مواعيد جاية من التقويم (حجوزات الواتساب): بنستخدم الكاش، ولو بايت بنجدده في الخلفية.
  const cache = await readBusyCache(env, date);
  if (!cache.fresh && ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(refreshBusyWindow(env, date).catch(() => {}));
  }
  /* الفواصل الجاية من التقويم (حجوزات الواتساب): بنخصمها زي حجوزات الموقع. */
  const blocks = await loadBlocks(env, date).catch(() => []);
  return computeDaySlots(row, session, date, { rows, blocks, events: cache.events });
}

/* الأيام اللي فيها ميعاد فاضي في شهر كامل: التقويم بيبني نفسه من الرد ده،
   فمفيش يوم بيظهر للزائر ومفيش فيه حجز. */
async function loadRangeData(env, session, from, to) {
  const [bookingsResult, blocksResult, cacheResult] = await Promise.all([
    env.DB.prepare(
      `SELECT start_min, end_min, session_id, place, date FROM bookings
       WHERE photographer_key = ? AND date BETWEEN ? AND ?
         AND (status = 'confirmed' OR (status = 'pending' AND expires_at > datetime('now')))`
    ).bind(session.photographerKey, from, to).all().catch(() => ({ results: [] })),
    env.DB.prepare(
      "SELECT photographer_key, place_id, date, start_min, end_min, source, event_id, summary FROM calendar_blocks WHERE date BETWEEN ? AND ?"
    ).bind(from, to).all().catch(() => ({ results: [] })),
    env.DB.prepare(
      "SELECT date, payload FROM booking_calendar_cache WHERE date BETWEEN ? AND ?"
    ).bind(from, to).all().catch(() => ({ results: [] }))
  ]);
  const byDate = (rows, key) => {
    const map = {};
    (rows || []).forEach(item => {
      const date = item.date;
      if (!date) return;
      (map[date] = map[date] || []).push(key ? item[key] : item);
    });
    return map;
  };
  const events = {};
  (cacheResult.results || []).forEach(item => {
    let list = [];
    try { list = JSON.parse(item.payload || "[]"); } catch {}
    events[item.date] = Array.isArray(list) ? list : [];
  });
  return {
    bookings: byDate(bookingsResult.results),
    blocks: byDate(blocksResult.results),
    events
  };
}

/* بعد أي حجز أو إلغاء بنمسح كاش المواعيد بتاع اليوم ده، وإلا حد تاني يشوف
   ميعاد ماخود على إنه متاح لدقايق (الكاش عمره ٤٥ ثانية). */
async function purgeAvailabilityCache(origin, sessionId, date) {
  if (!origin || !sessionId || !date) return;
  const month = String(date).slice(0, 7);
  const base = origin + "/api/bookings/availability";
  const keys = [
    base + "?session=" + encodeURIComponent(sessionId) + "&date=" + encodeURIComponent(date),
    base + "?session=" + encodeURIComponent(sessionId) + "&month=" + encodeURIComponent(month),
    base + "?session=" + encodeURIComponent(sessionId) + "&days=" + encodeURIComponent(month),
    base + "?session=" + encodeURIComponent(sessionId) + "&window=1",
    base + "?session=" + encodeURIComponent(sessionId)
  ];
  for (const key of keys) {
    try { await caches.default.delete(new Request(key, { method: "GET" })); } catch {}
  }
}

/* رد قصير العمر: نفس الطلب بيتكرر كتير (كل مرة يفتح الفورم أو يتنقل شهر)،
   والعمر ٤٥ ثانية بس، والشبكة بتعيد التحقق من الميعاد قبل الحجز على أي حال. */
function cachedJson(ctx, cacheKey, payload) {
  const response = json(payload);
  const cacheable = new Response(response.body, {
    status: response.status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=45" }
  });
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(caches.default.put(cacheKey, cacheable.clone()).catch(() => {}));
  }
  return cacheable;
}

async function availabilityCalendar(request, env, ctx, url) {
  const sessionId = String(url.searchParams.get("session") || "");
  const month = String(url.searchParams.get("month") || "");
  const windowDays = Number(url.searchParams.get("window") || 0);
  const batch = String(url.searchParams.get("sessions") || "");
  if (!env.DB) return json({ error: "الحجز غير متاح حالياً." }, 503);
  if (!windowDays && !batch && !/^[0-9]{4}-[0-9]{2}$/.test(month)) return json({ error: "الشهر غير صحيح." }, 400);
  /* الكاش قبل قراءة الجلسة والمواعيد: الكشف كان بيحصل بعدهم، فكل ضغطة كانت
     بتدفع تكلفة قاعدة البيانات كاملة حتى لو الرد متخزن. */
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cached = await caches.default.match(cacheKey).catch(() => null);
  if (cached) return cached;
  await ensureSchema(env);
  const session = await resolveSession(env, sessionId);
  const row = session ? await hoursFor(env, session.placeId, sessionId, session) : null;
  if (!row && !batch) return json({ blocking: false, dates: [], days: [] });

  const today = bookingTodayCairo();
  await releaseExpiredBookings(env);

  /* دفعة واحدة لصفحة كل الجلسات: أقرب ميعاد لكل جلسة، بقراءة واحدة لكل مصور. */
  if (batch) {
    /* يوم محدد: صفحة «كل الجلسات» بتسأل عن يوم واحد وتعرض اللي ليه ميعاد فيه بس. */
    const wantDate = String(url.searchParams.get("date") || "");
    if (wantDate && !validDate(wantDate)) return json({ error: "التاريخ غير صحيح." }, 400);
    if (await calendarIsStale(env)) return cachedJson(ctx, cacheKey, { items: [], stale: true, message: CALENDAR_STALE_MESSAGE });
    const ids = batch.split(",").map(item => item.trim()).filter(Boolean).slice(0, 40);
    const rangeFrom = wantDate || today;
    const rangeTo = wantDate || addDays(today, 13);
    const perPhotographer = new Map();
    const resolved = [];
    for (const id of ids) {
      const item = await resolveSession(env, id);
      /* لازم نمرّر الجلسة نفسها، وإلا hoursFor بيرجع على جدول المواعيد القديم
         بدل خطة الموقع: كان بيدي ١٢:٠٠ بدل ١٣:٣٠، وبيسقط كل جلسة مالهاش صف قديم. */
      const itemRow = item ? await hoursFor(env, item.placeId, id, item) : null;
      if (!itemRow) continue;
      resolved.push({ id, session: item, row: itemRow });
      if (!perPhotographer.has(item.photographerKey)) perPhotographer.set(item.photographerKey, null);
    }
    for (const key of perPhotographer.keys()) {
      const first = resolved.find(entry => entry.session.photographerKey === key);
      if (first) perPhotographer.set(key, await loadRangeData(env, first.session, rangeFrom, rangeTo));
    }
    const items = [];
    for (const entry of resolved) {
      const range = perPhotographer.get(entry.session.photographerKey) || { bookings: {}, blocks: {}, events: {} };
      let found = null;
      const span = wantDate ? 1 : 14;
      for (let offset = 0; offset < span && !found; offset++) {
        const date = wantDate || addDays(today, offset);
        if (date > BOOKING_CONFIG.lastBookableDay) break;
        const result = computeDaySlots(entry.row, entry.session, date, {
          rows: range.bookings[date] || [],
          blocks: range.blocks[date] || [],
          events: range.events[date] || []
        });
        /* ميعاد النهاردة اللي فات ما بيتعرضش كـ«أقرب ميعاد»: بعد الضهر كان بيرجّع ١:٣٠ العصر
           وهو عدّى، والزائر يدوس على ميعاد مش موجود. */
        const now = bookingNowCairo();
        const nowDate = now.slice(0, 10);
        const nowMinutes = Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16));
        const slot = result && Array.isArray(result.slots)
          ? preferredSlot(result, item => item.available && !(date === nowDate && Number(String(item.time).slice(0, 2)) * 60 + Number(String(item.time).slice(3, 5)) <= nowMinutes))
          : null;
        if (slot) found = { date, time: slot.time };
      }
      items.push({ id: entry.id, date: found ? found.date : "", time: found ? found.time : "" });
    }
    return cachedJson(ctx, cacheKey, { items });
  }

  /* الوضع اللي بيخدم صفحة الجلسة: أول أيام فيها ميعاد فاضي، من قراءة واحدة للرينج كله. */
  if (windowDays > 0) {
    if (await calendarIsStale(env)) return cachedJson(ctx, cacheKey, { blocking: true, days: [], stale: true, message: CALENDAR_STALE_MESSAGE, lastDay: BOOKING_CONFIG.lastBookableDay });
    const count = Math.min(Math.max(windowDays, 1), 21);
    const range = await loadRangeData(env, session, today, addDays(today, count - 1));
    const days = [];
    for (let offset = 0; offset < count; offset++) {
      const date = addDays(today, offset);
      if (date > BOOKING_CONFIG.lastBookableDay) break;
      const result = computeDaySlots(row, session, date, {
        rows: range.bookings[date] || [],
        blocks: range.blocks[date] || [],
        events: range.events[date] || []
      });
      const slot = result && Array.isArray(result.slots) ? preferredSlot(result) : null;
      if (slot) days.push({ date, time: slot.time });
    }
    /* المدة بتروح مع الرد عشان صفحة الجلسة تقدر تكتب «جلسة ساعة ونص» في ملخص الفورم. */
    return cachedJson(ctx, cacheKey, { blocking: true, days, duration: Math.round(Number(row && (row.durationMin || row.duration_min)) || 0), lastDay: BOOKING_CONFIG.lastBookableDay });
  }

  if (await calendarIsStale(env)) return cachedJson(ctx, cacheKey, { blocking: true, month, dates: [], stale: true, message: CALENDAR_STALE_MESSAGE, lastDay: BOOKING_CONFIG.lastBookableDay });
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const range = await loadRangeData(env, session, month + "-01", month + "-" + String(lastDay).padStart(2, "0"));
  const dates = [];
  for (let day = 1; day <= lastDay; day++) {
    const date = month + "-" + String(day).padStart(2, "0");
    if (date > BOOKING_CONFIG.lastBookableDay) break;
    if (date < today) continue;
    const result = computeDaySlots(row, session, date, {
      rows: range.bookings[date] || [],
      blocks: range.blocks[date] || [],
      events: range.events[date] || []
    });
    if (result && Array.isArray(result.slots) && result.slots.some(slot => slot.available)) dates.push(date);
  }
  return cachedJson(ctx, cacheKey, { blocking: true, month, dates, lastDay: BOOKING_CONFIG.lastBookableDay });
}

function cleanText(value, max) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/* ─────────── جوهر الحجز ───────────
   نفس القواعد اللي الصفحة بتستخدمها، وبيستخدمها بوت الواتساب كمان:
   ٢٤ ساعة مقدمًا، مدة الباقة، مكان واحد للمصور في اليوم، فحص التقويم لحظيًا،
   والقفل الذري (INSERT ... WHERE NOT EXISTS). أي تعديل هنا بيمشي على الاتنين. */
async function bookSession(env, ctx, input) {
  const res = (body, status = 200) => ({ status, body });
  /* أصل الموقع بيتنقل هنا عشان نقدر نمسح كاش المواعيد بعد الحجز. */
  const origin = String(input.origin || "");
  if (!env.DB) return res({ error: "الحجز غير متاح حاليًا." }, 503);
  await ensureSchema(env);
  const sessionId = cleanText(input.sessionId, 40);
  const session = await resolveSession(env, sessionId);
  const row = session ? await hoursFor(env, session.placeId, sessionId, session) : null;
  if (!row) return res({ error: "الحجز غير متاح هنا حاليًا." }, 400);

  const date = cleanText(input.date, 10);
  const time = cleanText(input.time, 5);
  const name = cleanText(input.name, 80);
  const phone = String(input.phone || "").replace(/[^0-9]/g, "");
  const packageLabel = cleanText(input.packageLabel, 80);
  const packageName = cleanText(input.packageName, 80);
  const notes = cleanText(input.notes, 300);
  const place = cleanText(input.place, 120);
  const sessionLabel = cleanText(input.sessionLabel, 120);
  const extraPeople = cleanText(input.extra, 10);

  if (!validDate(date)) return res({ error: "اختار تاريخ المناسبة." }, 400);
  const today = bookingTodayCairo();
  const ahead = daysBetween(today, date);
  if (ahead < 0) return res({ error: "التاريخ فات، اختار يوم جاي." }, 400);
  if (daysBetween(today, date) > daysBetween(today, BOOKING_CONFIG.lastBookableDay)) return res({ error: "التاريخ بعيد جدًا." }, 400);
  if (name.length < 3) return res({ error: "اكتب اسمك بالكامل." }, 400);
  if (!/^01[0-9]{9}$/.test(phone)) return res({ error: "رقم الموبايل لازم يبدأ بـ 01 ويكون 11 رقم." }, 400);
  if (!openDays(row).includes(String(weekdayOf(date)))) {
    return res({ error: closedMessage(row) }, 400);
  }

  await releaseExpiredBookings(env);

  const slot = buildSlots(row).find(item => item.time === time);
  if (!slot) return res({ error: "اختار ميعاد من المواعيد المتاحة." }, 400);
  /* قاعدة المسعد: الحجز قبل الميعاد بـ٢٤ ساعة على الأقل. */
  if (slotTooSoon(date, slot.start)) {
    return res({ error: "الحجز لازم يكون قبل الميعاد بـ٢٤ ساعة على الأقل. اختار ميعاد بعد كده.", code: "too_soon" }, 400);
  }

  // الباقة اللي ليها مدة (زي «باقة الساعتين») بتقفل الميعاد بمقدتها، مش بمدة المكان.
  const packageMinutes = Number(session.packages?.[packageName] || 0);
  const holdMinutes = packageMinutes >= 30 ? packageMinutes : Number(row.duration_min);
  if (slot.start + holdMinutes > Number(row.close_min)) {
    return res({ error: "الباقة دي أطول من الوقت الفاضل في اليوم ده. اختار ميعاد بدري أو باقة تانية." }, 400);
  }
  slot.end = slot.start + holdMinutes;
  slot.endTime = timeLabel(slot.end);

  // قاعدة المصور: لو محجوز في مكان تاني في اليوم ده، مفيش حجز هنا خالص.
  const dayRows = await loadActiveBookings(env, session.photographerKey, date);
  if (bookedElsewhere(dayRows, session.placeId)) {
    return res({ error: "المصور محجوز في مكان تاني اليوم ده. اختار يوم تاني.", code: "photographer_elsewhere" }, 409);
  }
  // حجوزات الواتساب والتقويم: بنتأكد لحظيًا قبل ما الميعاد يتقفل.
  const busyNow = await refreshBusyWindow(env, date);
  const busyEvents = busyNow.ok ? busyNow.events : (await readBusyCache(env, date)).events;
  if (busyEventsBlock(busyEvents, slot, slotGap(row), session.placeId, session.photographerName)) {
    return res({ error: "الميعاد ده محجوز في التقويم. اختار ميعاد تاني.", code: "slot_taken" }, 409);
  }

  const ipHash = input.ipHash || await hashIp("bot", env.SESSION_SECRET || "bookings");
  const random = crypto.getRandomValues(new Uint8Array(12));
  /* الزائر بيبعت رقم الحجز مع الطلب عشان يبقى في رسالة واتساب اللي بتتفتح قبل الحفظ،
     وبنقبله لو شكله صح، وإلا بنولّد واحد. */
  const clientId = cleanText(input.clientId, 40);
  const id = /^bk-[a-f0-9]{24}$/.test(clientId) ? clientId : "bk-" + Array.from(random, byte => byte.toString(16).padStart(2, "0")).join("");
  const placeLabel = place || row.place;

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
    id, sessionId, session.photographerKey, session.photographerName, placeLabel, date, slot.start, slot.end,
    name, phone, packageLabel, notes, BOOKING_CONFIG.holdHours, ipHash,
    ipHash, BOOKING_CONFIG.maxPerIpPerHour,
    session.photographerKey, date, slot.end + BOOKING_CONFIG.gapMin, BOOKING_CONFIG.gapMin, slot.start
  ).run();

  if ((result.meta?.changes || 0) !== 1) {
    const rows = await loadActiveBookings(env, session.photographerKey, date);
    const gap = slotGap(row);
    if (overlaps(slot, rows, gap)) {
      return res({
        error: "الميعاد ده اتحجز. اختار ميعاد تاني.",
        code: "slot_taken",
        slots: buildSlots(row).map(item => ({ time: item.time, endTime: item.endTime, available: !overlaps(item, rows, gap) }))
      }, 409);
    }
    return res({ error: "وصلنا طلبات كثيرة من نفس الجهاز. جرّب تاني بعد شوية." }, 429);
  }

  // التقويم بعد الحفظ، من غير ما نأخّر رد الموقع على العميل.
  const booking = {
    id,
    session_id: sessionId,
    photographer_name: session.photographerName,
    place: placeLabel,
    date,
    start_min: slot.start,
    end_min: slot.end,
    client_name: name,
    client_phone: phone,
    package: packageLabel,
    notes,
    status: "pending"
  };
  const sync = pushBookingToCalendar(env, booking).catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(sync);

  /* إيميل الطلب لصاحب الموقع: بيتبعت في الخلفية عشان مايأخرش رد الموقع على الزائر. */
  const mail = recordAndSendRequest(env, {
    kind: "booking",
    name,
    phone,
    placeLabel,
    sessionLabel,
    photographer: session.photographerName,
    day: date,
    timeLabel: slot.time + " – " + slot.endTime,
    package: packageLabel,
    extra: extraPeople && extraPeople !== "0" ? extraPeople : "",
    notes,
    bookingId: id,
    ipHash
  }, { ctx, delayMs: 20000 }).catch(() => ({}));
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(mail);

  /* الميعاد بقى ماخود: بنمسح كاش المواعيد فورًا بدل ما حد يشوفه «متاح» ٤٥ ثانية. */
  try { await purgeAvailabilityCache(origin, sessionId, date); } catch {}

  return res({
    ok: true,
    booking: {
      id,
      date,
      time: slot.time,
      endTime: slot.endTime,
      photographer: session.photographerName,
      place: placeLabel,
      holdUntil: new Date(Date.now() + BOOKING_CONFIG.holdHours * 3600 * 1000).toISOString()
    }
  }, 201);
}


/* مسار الصفحة: نفس الجوهر، والفرق بس إن الطلب لازم ييجي من نفس الدومين. */
async function createBooking(request, env, ctx) {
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

  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET || "bookings");
  const result = await bookSession(env, ctx, {
    origin: new URL(request.url).origin,
    sessionId: body?.session,
    date: body?.date,
    time: body?.time,
    name: body?.name,
    phone: body?.phone,
    packageLabel: body?.package,
    packageName: body?.packageName,
    notes: body?.notes,
    place: body?.place,
    sessionLabel: body?.sessionLabel,
    extra: body?.extra,
    clientId: body?.id,
    ipHash
  });
  return json(result.body, result.status);
}

/* ─────────── قراءة المواعيد للبوت ───────────
   نفس دوال الموقع بالحرف، فاللي البوت يعرضه هو اللي الصفحة بتعرضه. */
export async function botSessionInfo(env, sessionId) {
  await ensureSchema(env);
  const session = await resolveSession(env, sessionId);
  const row = session ? await hoursFor(env, session.placeId, sessionId, session) : null;
  if (!row) return null;
  return { session, row };
}

export async function botDay(env, ctx, info, date) {
  return availabilityForDate(env, ctx, info.session, info.row, date);
}

function cleanDays(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  const days = [...new Set(list.map(item => String(item).trim()).filter(item => /^[0-6]$/.test(item)))];
  return days.sort().join(",");
}

function calendarSummary(settings, check, busy) {
  return {
    enabled: Boolean(settings.enabled),
    url: settings.url,
    secretSet: Boolean(settings.secret),
    lastCheck: check || { at: "", ok: null, error: "" },
    busyCheck: busy || { at: "", ok: null, error: "" }
  };
}

// نتيجة آخر قراءة لمواعيد التقويم. لو الجسر لسه مش بيفهم أمر القراءة،
// اللوحة بتقول ده بصراحة بدل ما تخلّي الشكل يوحي إن التعارض بيتقرا.
async function saveBusyCheck(env, result) {
  const rows = [
    ["calendar_busy_at", bookingNowCairo()],
    ["calendar_busy_ok", result.ok ? "1" : "0"],
    ["calendar_busy_error", result.ok ? "" : String(result.error || "").slice(0, 200)]
  ];
  for (const [key, value] of rows) {
    try {
      await env.DB.prepare(
        "INSERT INTO booking_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) " +
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
      ).bind(key, value).run();
    } catch {}
  }
}

async function busyCheck(env) {
  const out = { at: "", ok: null, error: "" };
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM booking_settings WHERE key IN ('calendar_busy_at', 'calendar_busy_ok', 'calendar_busy_error')"
    ).all();
    for (const row of results || []) {
      if (row.key === "calendar_busy_at") out.at = String(row.value || "");
      if (row.key === "calendar_busy_ok") out.ok = String(row.value || "") === "1";
      if (row.key === "calendar_busy_error") out.error = String(row.value || "");
    }
  } catch {}
  return out;
}

// نتيجة آخر «اختبار اتصال» بتتحفظ، عشان اللوحة ماتقولش «شغال» وهي مش متأكدة.
async function saveCalendarCheck(env, result) {
  const rows = [
    ["calendar_check_at", bookingNowCairo()],
    ["calendar_check_ok", result.ok ? "1" : "0"],
    ["calendar_check_error", result.ok ? "" : String(result.error || "").slice(0, 200)]
  ];
  for (const [key, value] of rows) {
    try {
      await env.DB.prepare(
        "INSERT INTO booking_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) " +
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
      ).bind(key, value).run();
    } catch {}
  }
}

/* حالة المزامنة للتنبيه: آخر قراءة لمواعيد التقويم (اللي بيتحسب عليها التعارض)
   وآخر فحص للجسر. القراءة اللي فشلت أو بقالها أكتر من ٣ ساعات = المزامنة واقفة. */
async function notifySyncState(env, now) {
  const busy = await busyCheck(env);
  const check = await calendarCheck(env);
  const minutesSince = at => {
    const stamp = Date.parse(String(at || "").replace(" ", "T"));
    const current = Date.parse(String(now || "").replace(" ", "T"));
    if (!stamp || !current) return null;
    return Math.round((current - stamp) / 60000);
  };
  const busyAge = minutesSince(busy.at);
  const stale = busy.ok !== true || busyAge === null || busyAge > 180;
  return {
    stale,
    reason: busy.ok === true ? "" : String(busy.error || "قراءة مواعيد التقويم مش شغالة"),
    lastBusy: busy.at,
    busyAge,
    busyOk: busy.ok,
    lastCheck: check.at,
    checkOk: check.ok,
    checkError: check.error
  };
}

async function calendarCheck(env) {
  const out = { at: "", ok: null, error: "" };
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM booking_settings WHERE key IN ('calendar_check_at', 'calendar_check_ok', 'calendar_check_error')"
    ).all();
    for (const row of results || []) {
      if (row.key === "calendar_check_at") out.at = String(row.value || "");
      if (row.key === "calendar_check_ok") out.ok = String(row.value || "") === "1";
      if (row.key === "calendar_check_error") out.error = String(row.value || "");
    }
  } catch {}
  return out;
}

async function handleBookingApi(request, env, ctx) {
  const url = new URL(request.url);

  /* صفحة «حجزي»: رقم الحجز نفسه هو المفتاح (٩٦ بت عشوائي)، فمينفعش حد يوصل لحجز
     مش بتاعه إلا لو الرقم وصل له. مفيش تليفون ولا بيانات زيادة بتظهر. */
  if (url.pathname === "/api/bookings/mine" && request.method === "GET") {
    await ensureSchema(env);
    const id = String(url.searchParams.get("id") || "").trim().toLowerCase();
    if (!/^bk-[a-f0-9]{24}$/.test(id)) return json({ error: "رقم الحجز مش مظبوط. راجع الرقم اللي في رسالة الواتساب." }, 400);
    const row = await env.DB.prepare(
      "SELECT id, photographer_name, place, date, start_min, end_min, client_name, package, status FROM bookings WHERE id = ?"
    ).bind(id).first();
    if (!row) return json({ error: "مفيش حجز بالرقم ده. راجع الرقم اللي في رسالة الواتساب." }, 404);
    return json({ ok: true, booking: publicBooking(row) });
  }

  if (url.pathname === "/api/bookings/mine/cancel" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    await ensureSchema(env);
    let body;
    try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
    const id = String(body?.id || "").trim().toLowerCase();
    if (!/^bk-[a-f0-9]{24}$/.test(id)) return json({ error: "رقم الحجز مش مظبوط." }, 400);
    const row = await env.DB.prepare("SELECT " + BOOKING_COLUMNS + " FROM bookings WHERE id = ?").bind(id).first();
    if (!row) return json({ error: "مفيش حجز بالرقم ده." }, 404);
    if (row.status === "cancelled") return json({ ok: true, status: "cancelled", already: true });
    if (row.status === "expired") return json({ error: "الحجز ده خلص وقته خلاص. ينفع تحجز ميعاد تاني من الموقع." }, 400);
    if (!bookingIsAhead(row)) {
      return json({ error: "الميعاد ده فات، فمش ينفع يتلغي من هنا. كلّم المصور على واتساب." }, 400);
    }
    await env.DB.prepare("UPDATE bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ? AND status IN ('pending', 'confirmed')").bind(id).run();
    const sync = syncBookingStatusToCalendar(env, { ...row, status: "cancelled" }).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(sync);
    await purgeAvailabilityCache(url.origin, row.session_id, row.date);
    return json({ ok: true, status: "cancelled" });
  }

  if (url.pathname === "/api/bookings/availability" && request.method === "GET") {
    return availability(request, env, ctx, url);
  }
  if (url.pathname === "/api/bookings/calendar" && request.method === "GET") {
    return availabilityCalendar(request, env, ctx, url);
  }
  /* عدّاد الحجوزات الحقيقية: آخر ٣٠ يوم، والمؤكد والمبدئي بس (الملغي والمنتهي ما بيتحسبوش).
     مفيش ولا حجز = صفر، والواجهة ما بتعرضش أي سطر خالص. */
  /* الأماكن اللي ليها مواعيد فعلية على الموقع — بتستخدمها صفحة المكان عشان
     ماتقولش «الحجز متاح» لمكان مالوش مواعيد. */
  if (url.pathname === "/api/bookings/places" && request.method === "GET") {
    if (!env.DB) return json({ places: [] });
    try {
      await ensureSchema(env);
      /* مواعيد المكان نفسه، وكمان مواعيد جلسة جوه المكان (زي مسجد المشير) —
         أي مكان ليه مواعيد فعلية بيتقال عليه إن الحجز متاح. */
      const { results } = await env.DB.prepare(
        /* أي مكان ليه جلسة منشورة بياخد مواعيد افتراضية من المحرك، فبيتحسب هنا كمان —
           وإلا صفحته بتخفي شطر «الحجز متاح من الموقع» وهو فعلًا متاح. */
        "SELECT place_id FROM booking_place_hours WHERE enabled = 1 " +
        "UNION SELECT s.place_id FROM booking_session_hours h JOIN site_sessions s ON s.id = h.session_id WHERE h.enabled = 1 " +
        "UNION SELECT place_id FROM site_sessions WHERE place_id IS NOT NULL AND place_id <> ''"
      ).all();
      /* المواعيد الافتراضية (البذرة) بتتحسب كمان، لأنها اللي بتشتغل لما مفيش صفوف في الجدول. */
      const ids = new Set((results || []).map(row => String(row.place_id)).filter(Boolean));
      for (const seed of PLACE_HOURS_SEED) if (seed && seed.placeId) ids.add(String(seed.placeId));
      /* كل جلسة منشورة بتاخد مواعيد الخطة الافتراضية من المحرك، فمكانها بيبقى فيه حجز فعلًا
         حتى لو ملوش صف مواعيد. من غير ده صفحة المكان بتخفي سطر «الحجز متاح من الموقع». */
      for (const [route, entry] of Object.entries(SEO.routes || {})) {
        const match = /^\/places\/([^/]+)\/$/.exec(route);
        if (!match) continue;
        const sessionsOfPlace = Array.isArray(entry && entry.sessions) ? entry.sessions : [];
        if (sessionsOfPlace.length) ids.add(match[1]);
      }
      return json({ places: [...ids] });
    } catch {
      return json({ places: [] });
    }
  }

  if (url.pathname === "/api/bookings/count" && request.method === "GET") {
    const sessionId = cleanText(url.searchParams.get("session"), 64);
    if (!env.DB) return json({ count: 0, lastAt: "" });
    try {
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS n, MAX(created_at) AS last FROM bookings WHERE session_id = ? AND status IN ('pending','confirmed') AND created_at >= datetime('now','-30 days')"
      ).bind(sessionId).first();
      return json({ count: Number(row && row.n) || 0, lastAt: (row && row.last) || "" });
    } catch {
      return json({ count: 0, lastAt: "" });
    }
  }
  if (url.pathname === "/api/bookings" && request.method === "POST") {
    return createBooking(request, env, ctx);
  }
  if (url.pathname === "/api/bookings") return json({ error: "الطريقة غير مدعومة." }, 405);

  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureSchema(env);

  if (url.pathname === "/api/admin/cron-status" && request.method === "GET") {
    /* قراءة بس: آخر مرة الكرون الخمس دقايق اشتغل وعدد مراته. */
    let row = null;
    try {
      row = (await env.DB.prepare("SELECT id, last_run, runs FROM cron_heartbeat WHERE id = 'five_min'").first()) || null;
    } catch {}
    return json({ cron: "*/5 * * * *", heartbeat: row, now: new Date().toISOString() });
  }

  /* التنبيهات: الحجوزات الجديدة من آخر مرة، وحالة مزامنة التقويم.
     القراءة بس من الأدمن، والعلامة (آخر تنبيه) بتتحفظ في booking_settings
     عشان نفس الحجز ما يتبعتش مرتين. */
  if (url.pathname === "/api/admin/notifications") {
    const session = await validSession(request, env);
    if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
    if (request.method !== "GET" && request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (request.method === "POST" && !sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    /* العلامة بتتحفظ بتوقيت UTC زي created_at بالظبط، عشان المقارنة تبقى في نفس الفضاء. */
    const now = bookingNowCairo();
    const markRow = await env.DB.prepare("SELECT value FROM booking_settings WHERE key = 'booking_notify_at'").bind().first().catch(() => null);
    const mark = String((markRow && markRow.value) || "");
    if (request.method === "POST") {
      await env.DB.prepare(
        "INSERT INTO booking_settings (key, value, updated_at) VALUES ('booking_notify_at', datetime('now'), datetime('now')) " +
        "ON CONFLICT(key) DO UPDATE SET value = datetime('now'), updated_at = datetime('now')"
      ).run();
      const saved = await env.DB.prepare("SELECT value FROM booking_settings WHERE key = 'booking_notify_at'").bind().first().catch(() => null);
      return json({ ok: true, mark: String((saved && saved.value) || ""), now });
    }
    if (!mark) return json({ ok: true, mark: "", fresh: true, bookings: [], submissions: [], sync: await notifySyncState(env, now) });
    const { results } = await env.DB.prepare(
      "SELECT id, session_id, photographer_name, place, date, start_min, end_min, client_name, client_phone, package, notes, status, created_at FROM bookings WHERE created_at > ? ORDER BY created_at ASC LIMIT 50"
    ).bind(mark).all();
    /* طلبات المشاركة كمان (شارك بجلساتك / أضف مكان) عشان تنبيه واحد يغطي كل حاجة جديدة. */
    let submissions = [];
    try {
      const list = await env.DB.prepare(
        "SELECT id, kind, place_name, address, location, person_name, whatsapp, drive_link, details, status, created_at FROM submissions WHERE created_at > ? ORDER BY created_at ASC LIMIT 50"
      ).bind(mark).all();
      submissions = list.results || [];
    } catch {}
    /* طلبات الفورمات (اتفق مع المصور/المكان) كمان، ومعاها أي إيميل طلب مابعتش. */
    let requests = [];
    let mailFailures = [];
    try {
      const list = await env.DB.prepare(
        "SELECT id, kind, name, phone, place_label, session_label, photographer, day, time_label, package, notes, booking_id, email_status, created_at FROM requests WHERE created_at > ? ORDER BY created_at ASC LIMIT 50"
      ).bind(mark).all();
      requests = list.results || [];
    } catch {}
    try {
      const list = await env.DB.prepare(
        "SELECT id, kind, name, email_error, tries, created_at FROM requests WHERE email_status = 'failed' AND created_at > datetime('now', '-3 days') ORDER BY created_at DESC LIMIT 20"
      ).all();
      mailFailures = list.results || [];
    } catch {}
    return json({
      ok: true,
      mark,
      now,
      bookings: (results || []).map(row => ({ ...row, time: timeLabel(Number(row.start_min || 0)), endTime: timeLabel(Number(row.end_min || 0)) })),
      submissions,
      requests,
      mailFailures,
      sync: await notifySyncState(env, now)
    });
  }

  if (url.pathname === "/api/admin/bookings" && request.method === "GET") {
    /* قراءة الأدمن للقراءة بس: مينفعش تفضّي حجز حد بيتشاف دلوقتي.
       الإفراج بقى على مؤقّت الكرون وعلى مسار إنشاء الحجز. */
    const { results } = await env.DB.prepare(
      "SELECT " + BOOKING_COLUMNS + " FROM bookings ORDER BY date ASC, start_min ASC LIMIT 300"
    ).all();
    return json({
      bookings: results || [],
      /* أرقام حجز الأماكن لزرار «بلّغ المكان» في اللوحة — مسار أدمن بس، مش للزائر.
         المفاتيح بالـplace id وبالـsession id، لأن الحجز محفوظ بالاتنين. */
      contacts: adminPlaceContacts(),
      config: BOOKING_CONFIG,
      calendar: calendarSummary(await calendarSettings(env), await calendarCheck(env), await busyCheck(env))
    });
  }

  /* حجز تجريبي أو حجز بالغلط: الأدمن بيلغيه فيتقفل من التقويم، ولو المطلوب حذف
     بيتشال من قاعدة البيانات خالص عشان الميعاد يرجع فاضي. */
  const adminBookingMatch = url.pathname.match(/^\/api\/admin\/bookings\/(bk-[a-f0-9]{24})(\/cancel)?$/);
  if (adminBookingMatch) {
    if (request.method !== "POST" && request.method !== "DELETE") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    const id = adminBookingMatch[1];
    const cancelOnly = Boolean(adminBookingMatch[2]);
    const row = await env.DB.prepare("SELECT " + BOOKING_COLUMNS + " FROM bookings WHERE id = ?").bind(id).first();
    if (!row) return json({ error: "الحجز مش موجود." }, 404);
    let calendar = { ok: true, skipped: true, error: "" };
    if (row.status !== "cancelled") {
      await env.DB.prepare("UPDATE bookings SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").bind(id).run();
      try { calendar = await syncBookingStatusToCalendar(env, { ...row, status: "cancelled" }); }
      catch (error) { calendar = { ok: false, error: String(error?.message || error) }; }
    }
    if (!cancelOnly) await env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(id).run();
    await purgeAvailabilityCache(url.origin, row.session_id, row.date);
    return json({ ok: true, id, status: "cancelled", deleted: !cancelOnly, calendar });
  }

  if (url.pathname === "/api/admin/hours" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT " + HOURS_COLUMNS + " FROM booking_place_hours ORDER BY place ASC"
    ).all();
    let sessionHours = [];
    try {
      const list = await env.DB.prepare(
        "SELECT session_id, days, open_min, close_min, duration_min, gap_min, step_min, enabled, note FROM booking_session_hours ORDER BY session_id ASC"
      ).all();
      sessionHours = (list.results || []).map(row => {
        const mapped = SESSION_BOOKING[row.session_id] || {};
        return {
          ...row,
          placeId: mapped.place || "",
          photographerName: mapped.photographerName || ""
        };
      });
    } catch {}
    /* خطط الجلسات: دي المصدر الحقيقي للمواعيد اللي الزائر بيشوفها في الجلسات
       اللي ليها باقة (زي بورتو والمشير). قبل كده اللوحة ما كانتش بتعرضها خالص،
       فكانت بتقول «مقفول» على مكان بياخد حجز فعلاً. */
    const sessionPlans = Object.entries(SESSION_BOOKING).map(([sessionId, cfg]) => {
      const override = SESSION_PLAN_OVERRIDES[sessionId];
      const plan = override || SESSION_PLAN;
      return {
        sessionId,
        placeId: String(cfg.place || ""),
        photographer: String(cfg.photographerName || ""),
        /* عدد الباقات من بيانات الموقع نفسها (SESSION_PACKAGES)، وبعدها من كتالوج
           الحجز لو الجلسة مش في البيانات. ده اللي بيقرر إذا كانت بتتعرض للحجز. */
        packages: (SESSION_PACKAGES[sessionId] || []).length || Object.keys(cfg.packages || {}).length,
        days: String(plan.days || ""),
        open_min: Number(plan.open_min) || 0,
        close_min: Number(plan.close_min) || 0,
        duration_min: Number(plan.duration_min) || 0,
        note: String(plan.note || ""),
        source: override ? "session" : "default"
      };
    });
    return json({ hours: results || [], sessionHours, sessionPlans, placeFacts: PLACE_FACTS });
  }

  /* أرقام الموقع الحقيقية: منشور ومخفي لكل نوع، وحجوزات الشهر، والطلبات المستنية. */
  if (url.pathname === "/api/admin/overview" && request.method === "GET") {
    const monthStart = cairoMonthStart();
    const one = async (sql, ...args) => {
      try { const row = await env.DB.prepare(sql).bind(...args).first(); return Number(row?.n) || 0; } catch { return 0; }
    };
    const counts = (SEO.counts || {});
    return json({
      placesLive: Number(counts.placesLive) || 0,
      placesHidden: Number(counts.placesHidden) || 0,
      sessionsLive: Number(counts.sessionsLive) || 0,
      sessionsHidden: Number(counts.sessionsHidden) || 0,
      sessionsFromPanel: await one("SELECT COUNT(*) AS n FROM site_sessions WHERE published = 1"),
      bookingsThisMonth: await one("SELECT COUNT(*) AS n FROM bookings WHERE date(created_at) >= ?", monthStart),
      requestsWaiting: await one("SELECT COUNT(*) AS n FROM submissions WHERE status = 'pending'"),
      contributionsWaiting: await one("SELECT COUNT(*) AS n FROM contributions WHERE status = 'pending'")
    });
  }

  if (url.pathname === "/api/admin/calendar") {
    if (request.method === "GET") {
      return json(calendarSummary(await calendarSettings(env), await calendarCheck(env), await busyCheck(env)));
    }
    if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "بيانات الطلب غير صحيحة." }, 400);
    }
    const target = String(body?.url || "").trim();
    if (target && !/^https:\/\/script\.google\.com\//.test(target)) {
      return json({ error: "الرابط لازم يكون رابط جسر Apps Script (يبدأ بـ https://script.google.com/)." }, 400);
    }
    const values = { url: target, enabled: Boolean(body?.enabled) };
    if (typeof body?.secret === "string" && body.secret.trim()) values.secret = cleanText(body.secret, 80);
    await saveCalendarSettings(env, values);
    return json({ ok: true, calendar: calendarSummary(await calendarSettings(env), await calendarCheck(env), await busyCheck(env)) });
  }

  if (url.pathname === "/api/admin/calendar/test" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    const result = await callCalendar(env, { action: "ping" });
    await saveCalendarCheck(env, result);
    if (!result.ok) return json({ ok: false, error: result.error }, 400);
    return json({ ok: true, calendar: result.calendar || "" });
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
    const gapMin = body?.gapMin === undefined ? 15 : Number(body?.gapMin);
    const stepMin = body?.stepMin === undefined ? 30 : Number(body?.stepMin);
    const enabled = body?.enabled ? 1 : 0;
    if (!days) return json({ error: "اختار يوم واحد على الأقل." }, 400);
    if (!Number.isInteger(openMin) || !Number.isInteger(closeMin) || openMin < 0 || closeMin > 24 * 60 || closeMin <= openMin) {
      return json({ error: "المواعيد غير صحيحة." }, 400);
    }
    if (!Number.isInteger(durationMin) || durationMin < 30 || durationMin > 600) {
      return json({ error: "مدة الجلسة غير صحيحة." }, 400);
    }
    if (durationMin > closeMin - openMin) {
      return json({ error: "مدة الجلسة أطول من ساعات المكان." }, 400);
    }
    if (!Number.isInteger(gapMin) || gapMin < 0 || gapMin > 180) {
      return json({ error: "الفاصل بعد الجلسة غير صحيح." }, 400);
    }
    if (!Number.isInteger(stepMin) || stepMin < 30 || stepMin > 240) {
      return json({ error: "ميعاد جديد كل قد إيه غير صحيح." }, 400);
    }
    const existing = await env.DB.prepare("SELECT place_id FROM booking_place_hours WHERE place_id = ?").bind(hoursMatch[1]).first();
    if (!existing) return json({ error: "المكان غير موجود." }, 404);
    await env.DB.prepare(
      `UPDATE booking_place_hours SET days = ?, open_min = ?, close_min = ?, duration_min = ?, gap_min = ?, step_min = ?, enabled = ?, note = ?, updated_at = datetime('now')
       WHERE place_id = ?`
    ).bind(days, openMin, closeMin, durationMin, gapMin, stepMin, enabled, cleanText(body?.note, 200), hoursMatch[1]).run();
    return json({ ok: true, placeId: hoursMatch[1] });
  }

  const match = url.pathname.match(/^\/api\/admin\/bookings\/(bk-[a-f0-9]{24})$/);
  if (!match) return json({ error: "الحجز غير موجود." }, 404);

  /* الحجز الملغي بس هو اللي ينفع يتمسح، عشان ما نمسحش حجز حقيقي بالغلط. */
  if (request.method === "DELETE") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    const row = await env.DB.prepare("SELECT status FROM bookings WHERE id = ?").bind(match[1]).first();
    if (!row) return json({ error: "الحجز غير موجود." }, 404);
    if (row.status !== "cancelled" && row.status !== "expired") {
      return json({ error: "ينفع نمسح الحجز الملغي بس. ألغي الحجز الأول وبعدين امسحه." }, 400);
    }
    await env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(match[1]).run();
    return json({ ok: true, id: match[1], deleted: true });
  }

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

  const row = await env.DB.prepare("SELECT " + BOOKING_COLUMNS + " FROM bookings WHERE id = ?").bind(match[1]).first();
  if (row) {
    const sync = syncBookingStatusToCalendar(env, row).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(sync);
  }
  return json({ ok: true, id: match[1], status });
}

export { handleBookingApi, ensureSchema, BOOKING_CONFIG, BOOKING_MIN_LEAD_MS, bookSession, bookingTodayCairo };
