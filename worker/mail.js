// بريد الطلبات: كل طلب جديد على الموقع بيتبعت إيميل لصاحب الموقع فيه كل التفاصيل.
//
// الخدمة: Resend (خطة مجانية — 3000 رسالة شهريًا و100 في اليوم، من غير أي دفع).
// المفتاح وعنوان الاستلام بيتحفظوا في جدول booking_settings من لوحة التحكم،
// مش في الكود، لأن المستودع عام.
//
// قاعدة مهمة: فشل الإيميل مابيضيّعش الطلب. الطلب بيتحفظ في قاعدة البيانات الأول،
// والكرون بيحاول يبعته تاني، ولو لسه فاشل بيظهر في التنبيهات.

const ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 10000;
export const DEFAULT_FROM = "Amaken <onboarding@resend.dev>";
const SETTING_KEYS = ["mail_enabled", "mail_key", "mail_to", "mail_from", "mail_last_at", "mail_last_ok", "mail_last_error"];

export async function mailSettings(env) {
  const out = { enabled: false, key: "", to: "", from: DEFAULT_FROM, lastAt: "", lastOk: null, lastError: "" };
  if (!env?.DB) return out;
  try {
    const { results } = await env.DB.prepare(
      "SELECT key, value FROM booking_settings WHERE key IN ('mail_enabled','mail_key','mail_to','mail_from','mail_last_at','mail_last_ok','mail_last_error')"
    ).all();
    for (const row of results || []) {
      const value = String(row.value || "");
      if (row.key === "mail_enabled") out.enabled = value === "1";
      else if (row.key === "mail_key") out.key = value;
      else if (row.key === "mail_to") out.to = value;
      else if (row.key === "mail_from") out.from = value || DEFAULT_FROM;
      else if (row.key === "mail_last_at") out.lastAt = value;
      else if (row.key === "mail_last_ok") out.lastOk = value === "1";
      else if (row.key === "mail_last_error") out.lastError = value;
    }
  } catch {}
  return out;
}

async function putSetting(env, key, value) {
  if (!env?.DB || !SETTING_KEYS.includes(key)) return;
  await env.DB.prepare(
    "INSERT INTO booking_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) " +
    "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
  ).bind(key, String(value ?? "")).run();
}

// المفتاح مابيتغيرش لو الحقل اتساب فاضي، عشان حفظ عنوان جديد ميمسحش المفتاح المحفوظ.
export async function saveMailSettings(env, values) {
  if (values && typeof values.enabled === "boolean") await putSetting(env, "mail_enabled", values.enabled ? "1" : "0");
  if (values && typeof values.key === "string" && values.key.trim()) await putSetting(env, "mail_key", values.key.trim());
  if (values && typeof values.to === "string" && values.to.trim()) await putSetting(env, "mail_to", values.to.trim());
  if (values && typeof values.from === "string" && values.from.trim()) await putSetting(env, "mail_from", values.from.trim());
}

async function recordLastSend(env, ok, error) {
  await putSetting(env, "mail_last_at", new Date().toISOString()).catch(() => {});
  await putSetting(env, "mail_last_ok", ok ? "1" : "0").catch(() => {});
  await putSetting(env, "mail_last_error", ok ? "" : String(error || "").slice(0, 200)).catch(() => {});
}

export async function sendMail(env, message) {
  const settings = await mailSettings(env);
  if (!settings.enabled) return { ok: false, error: "إرسال البريد مش مفعّل في لوحة التحكم." };
  if (!settings.key) return { ok: false, error: "مفتاح خدمة البريد مش متظبط." };
  if (!settings.to) return { ok: false, error: "إيميل الاستلام مش متظبط." };
  if (!message || !message.subject) return { ok: false, error: "الرسالة فاضية." };

  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { authorization: "Bearer " + settings.key, "content-type": "application/json" },
      body: JSON.stringify({
        from: settings.from || DEFAULT_FROM,
        to: [settings.to],
        subject: message.subject,
        html: message.html,
        text: message.text
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (error) {
    const reason = "خدمة البريد ما ردّتش: " + (error?.message || "خطأ شبكة");
    await recordLastSend(env, false, reason);
    return { ok: false, error: reason };
  }

  const data = await response.json().catch(() => null);
  const ok = Boolean(response.ok && data && data.id);
  const error = ok ? "" : String((data && (data.message || data.error)) || ("رد غير متوقع (" + response.status + ")"));
  await recordLastSend(env, ok, error);
  return ok ? { ok: true, id: String(data.id) } : { ok: false, error };
}

/* ─────────── بناء رسالة الطلب ─────────── */

const KIND_LABELS = {
  booking: "حجز ميعاد (ميعاد محفوظ على الموقع)",
  session: "اتفاق على سعر جلسة",
  place: "اتفاق على سعر مكان",
  share: "طلب إضافة جلسة (مصور)",
  "place-add": "طلب إضافة مكان (صاحب مكان)",
  test: "رسالة تجربة"
};

export function requestSubject(request) {
  const where = request.session_label || request.place_label || "أماكن";
  const who = request.name || "زائر";
  return "طلب جديد: " + where + " — " + who;
}

export function requestRows(request) {
  const rows = [];
  const push = (label, value) => {
    const text = String(value ?? "").trim();
    if (text) rows.push([label, text]);
  };
  push("نوع الطلب", KIND_LABELS[request.kind] || request.kind);
  push("المكان", request.place_label);
  push("الجلسة", request.session_label);
  push("المصور / الفريق", request.photographer);
  push("الاسم", request.name);
  push("الموبايل", request.phone);
  push("التاريخ المطلوب", request.day);
  push("الوقت المطلوب", request.time_label);
  push("الباقة", request.package);
  push("عدد الأفراد الإضافيين", request.extra);
  push("ملاحظات الزائر", request.notes);
  push("رقم الحجز", request.booking_id);
  push("رقم الطلب", request.id);
  push("وقت الطلب", request.created_at);
  return rows;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

export function requestEmail(request) {
  const rows = requestRows(request);
  const subject = requestSubject(request);
  const text = rows.map(([label, value]) => label + ": " + value).join("\n") + "\n\nالطلب متسجل على الموقع كمان.";
  const cells = rows.map(([label, value]) =>
    '<tr><td style="padding:10px 14px;background:#f7f2e8;border:1px solid #e4dccb;font:600 14px Arial,sans-serif;color:#6b6250;white-space:nowrap;vertical-align:top">' + escapeHtml(label) + '</td>' +
    '<td style="padding:10px 14px;border:1px solid #e4dccb;font:400 15px Arial,sans-serif;color:#292820">' + escapeHtml(value).replace(/\n/g, "<br>") + '</td></tr>'
  ).join("");
  const phone = String(request.phone || "").replace(/[^0-9]/g, "");
  const waLine = /^01[0-9]{9}$/.test(phone)
    ? '<p style="margin:18px 0 0"><a href="https://wa.me/20' + phone.slice(1) + '" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#292820;color:#fffdf8;font:700 15px Arial,sans-serif;text-decoration:none">كلّم الزائر على واتساب</a></p>'
    : "";
  const html = '<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;padding:24px;background:#fbf8f2">' +
    '<div style="max-width:640px;margin:0 auto;background:#fffdf8;border:1px solid #e4dccb;border-radius:16px;padding:22px">' +
    '<p style="margin:0 0 4px;font:600 13px Arial,sans-serif;color:#9a8f78;letter-spacing:.04em">AMAKEN · أماكن</p>' +
    '<h1 style="margin:0 0 16px;font:700 20px Arial,sans-serif;color:#292820">' + escapeHtml(subject) + '</h1>' +
    '<table style="width:100%;border-collapse:collapse">' + cells + '</table>' +
    waLine +
    '<p style="margin:18px 0 0;font:400 13px Arial,sans-serif;color:#6b6250">الطلب ده متسجل على الموقع كمان، ورقمه ' + escapeHtml(request.id || "") + '.</p>' +
    '</div></body></html>';
  return { subject, html, text };
}

export async function sendRequestEmail(env, request) {
  const message = requestEmail(request);
  return sendMail(env, message);
}
