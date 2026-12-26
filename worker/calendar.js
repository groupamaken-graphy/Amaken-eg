// جسر التقويم: الحجز بيتحفظ في قاعدة البيانات الأول، وبعدها بيتبعت لجسر Apps Script
// (مجاني، شغال على حساب groupamaken@gmail.com) اللي بيكتبه في تقويم «حجوزات Amaken».
//
// قاعدة مهمة: التقويم مش شرط للحجز. لو الجسر مش متظبط أو وقع، الحجز بيفضل محفوظ
// على الموقع والميعاد بيتقفل عادي، والرسالة بتتسجل في bookings.google_event_id لما تنجح.
//
// الإعدادات محفوظة في جدول booking_settings وبتتعدل من لوحة التحكم، مش في الكود،
// لأن المستودع عام والسر ما ينفعش يبقى جواه.

const TIMEOUT_MS = 8000;
const SETTING_KEYS = ["calendar_url", "calendar_secret", "calendar_enabled"];

export async function calendarSettings(env) {
  const settings = { url: "", secret: "", enabled: false };
  if (!env?.DB) return settings;
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM booking_settings WHERE key IN ('calendar_url', 'calendar_secret', 'calendar_enabled')"
    ).all();
    for (const row of results || []) {
      if (row.key === "calendar_url") settings.url = String(row.value || "").trim();
      if (row.key === "calendar_secret") settings.secret = String(row.value || "");
      if (row.key === "calendar_enabled") settings.enabled = String(row.value || "") === "1";
    }
  } catch {}
  return settings;
}

export async function saveCalendarSettings(env, values) {
  const rows = [
    ["calendar_url", String(values?.url || "").trim()],
    ["calendar_enabled", values?.enabled ? "1" : "0"]
  ];
  // السر مابيتغيّرش لو الحقل اتساب فاضي، عشان حفظ رابط جديد ميمسحش السر المحفوظ.
  if (values && typeof values.secret === "string" && values.secret.trim()) {
    rows.push(["calendar_secret", values.secret.trim()]);
  }
  for (const [key, value] of rows) {
    if (!SETTING_KEYS.includes(key)) continue;
    await env.DB.prepare(
      "INSERT INTO booking_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
    ).bind(key, value).run();
  }
}

// كل نداء للجسر بيمشي بنفس الشكل: سر + نوع العملية + الحجز.
// بيرجع { ok, eventId, error } ومابيرميش استثناء، عشان الحجز مايفشلش بسبب التقويم.
export async function callCalendar(env, payload) {
  const settings = await calendarSettings(env);
  if (!settings.url) return { ok: false, error: "جسر التقويم مش متظبط." };
  if (payload.action !== "ping" && !settings.secret) return { ok: false, error: "سر جسر التقويم مش متظبط." };

  let response;
  try {
    response = await fetch(settings.url, {
      method: "POST",
      // text/plain مش application/json: Apps Script بيقرأ e.postData.contents عادي،
      // وبكده مفيش preflight ولا مشاكل CORS لو النداء جاي من صفحة.
      headers: { "content-type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret: settings.secret, ...payload }),
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (error) {
    return { ok: false, error: "الجسر ما ردّش: " + (error?.message || "خطأ شبكة") };
  }

  const text = await response.text().catch(() => "");
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!response.ok || !data || data.ok !== true) {
    const message = data && data.error ? String(data.error) : "رد غير متوقع من الجسر (" + response.status + ")";
    return { ok: false, error: message };
  }
  return {
    ok: true,
    eventId: data.eventId ? String(data.eventId) : "",
    calendar: data.calendar ? String(data.calendar) : "",
    events: Array.isArray(data.events) ? data.events : []
  };
}

// قراءة مواعيد التقويم في مدى أيام: بترجع الأحداث في «حجوزات Amaken» وفي التقويم الأساسي،
// عشان حجوزات الواتساب (اللي بتتكتب بره الموقع) تمنع تعارض المواعيد.
// لو النسخة المتسطّبة من الجسر لسه مش فاهمة الأمر ده، بترجع ok=false والموقع بيكمل من قاعدة البيانات.
export async function fetchBusyRange(env, from, to) {
  const settings = await calendarSettings(env);
  if (!settings.enabled || !settings.url) return { ok: false, error: "جسر التقويم مش متظبط.", events: [] };
  return callCalendar(env, { action: "busy", from, to });
}

function isoDateTime(date, minutes) {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return date + "T" + h + ":" + m + ":00";
}

function bookingPayload(booking) {
  // رقم الحجز واسم المكان بيتكتبوا في الحدث نفسه، عشان أي حد يقرا التقويم
  // يعرف الحجز ده بتاع إيه من غير ما يرجع للموقع.
  const tag = "Amaken #" + booking.id + " — " + (booking.place || "");
  const notes = String(booking.notes || "").trim();
  return {
    id: booking.id,
    place: booking.place || "",
    tag,
    session: booking.session_name || booking.session_id || "",
    photographer: booking.photographer_name || "",
    date: booking.date,
    startTime: isoDateTime(booking.date, booking.start_min),
    endTime: isoDateTime(booking.date, booking.end_min),
    clientName: booking.client_name || "",
    clientPhone: booking.client_phone || "",
    package: booking.package || "",
    notes: notes ? notes + "\n" + tag : tag,
    status: booking.status || "pending",
    site: "https://ph.groupamaken.workers.dev"
  };
}

// بيكتب الحجز في التقويم ويسجّل رقم الحدث على الحجز نفسه.
export async function pushBookingToCalendar(env, booking) {
  const settings = await calendarSettings(env);
  if (!settings.enabled || !settings.url || !env?.DB) return;
  const result = await callCalendar(env, { action: "create", booking: bookingPayload(booking) });
  if (!result.ok) {
    try {
      await env.DB.prepare(
        "UPDATE bookings SET calendar_error = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(result.error.slice(0, 200), booking.id).run();
    } catch {}
    return;
  }
  try {
    await env.DB.prepare(
      "UPDATE bookings SET google_event_id = ?, calendar_error = '', updated_at = datetime('now') WHERE id = ?"
    ).bind(result.eventId || "", booking.id).run();
  } catch {}
}

// تغيير حالة الحجز من اللوحة: تأكيد بيعدّل عنوان الحدث، وإلغاء بيمسحه من التقويم.
export async function syncBookingStatusToCalendar(env, booking) {
  const settings = await calendarSettings(env);
  if (!settings.enabled || !settings.url || !env?.DB) return;
  if (!booking.google_event_id) return;
  const action = booking.status === "cancelled" ? "cancel" : "update";
  const result = await callCalendar(env, { action, eventId: booking.google_event_id, booking: bookingPayload(booking) });
  if (result.ok && action === "cancel") {
    /* الحدث اتشال خلاص: بنفضّي معرّفه والخطأ، عشان صف الإلغاء ما يفضلش
       في طابور إعادة المحاولة كل خمس دقايق. */
    try {
      await env.DB.prepare(
        "UPDATE bookings SET google_event_id = '', calendar_error = '', updated_at = datetime('now') WHERE id = ?"
      ).bind(booking.id).run();
    } catch {}
    return;
  }
  if (!result.ok) {
    try {
      await env.DB.prepare(
        "UPDATE bookings SET calendar_error = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(result.error.slice(0, 200), booking.id).run();
    } catch {}
  }
}
