/* ─────────── بوت واتساب (Cloud API) ───────────
   مسار جديد إضافي جوه نفس الـWorker:
   - GET  /api/whatsapp/webhook : تحقق ميتا (hub.challenge) بالـverify token.
   - POST /api/whatsapp/webhook : رسايل العملاء، بتوقيع X-Hub-Signature-256.

   البوت ما بيعرفش قواعد حجز من دماغه: بيقرا المواعيد من botDay/botSessionInfo
   (نفس دوال الموقع) وبيحجز بـbookSession (نفس جوهر الحجز). يعني ٢٤ ساعة، منع
   التعارض، قفل الميعاد، والتقويم كلهم زي الصفحة بالحرف.
*/
import { json } from "./http.js";
import { FACTS_SESSIONS } from "./facts-data.js";
import { botSessionInfo, botDay, bookSession, bookingTodayCairo } from "./bookings.js";

const GRAPH = "https://graph.facebook.com/v27.0";
const LOOKAHEAD_DAYS = 7;
const FREE_DAYS_SHOWN = 3;
const MAX_SLOTS_SHOWN = 6;

const HANDOFF_WORDS = ["تحويل", "فودافون", "كاش", "شكوى", "اشتكى", "تأجيل", "تاجيل", "الغاء", "إلغاء", "استرجاع"];
const RESET_WORDS = ["ابدأ", "ابدا", "من الأول", "من الاول", "ريستارت", "start", "menu", "القائمة"];

/* ─────────── أدوات ─────────── */

function norm(value) {
  return String(value || "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function digits(value) {
  return String(value || "").replace(/[^0-9]/g, "");
}

/* wa_id بييجي بصيغة دولية (2010...) والموقع بيطلب 01... */
function waIdToLocal(waId) {
  const raw = digits(waId);
  if (raw.startsWith("20") && raw.length === 12) return "0" + raw.slice(2);
  if (raw.startsWith("0")) return raw;
  return raw;
}

function money(value) {
  const n = Number(String(value || "").replace(/[^0-9]/g, ""));
  if (!n) return "";
  return n.toLocaleString("en-US") + " جنيه";
}

function dayLabel(date) {
  const names = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
  const months = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const d = new Date(date + "T12:00:00Z");
  if (Number.isNaN(d.getTime())) return date;
  return names[d.getUTCDay()] + " " + d.getUTCDate() + " " + months[d.getUTCMonth()];
}

function addDays(date, n) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* ─────────── حالة المحادثة ─────────── */

async function ensureTable(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS wa_conversations (" +
    "wa_id TEXT PRIMARY KEY, step TEXT NOT NULL DEFAULT 'start', place_id TEXT NOT NULL DEFAULT '', " +
    "session_id TEXT NOT NULL DEFAULT '', package_name TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', " +
    "time TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', options TEXT NOT NULL DEFAULT '', " +
    "updated_at TEXT NOT NULL DEFAULT (datetime('now')))"
  ).run();
}

async function readState(env, waId) {
  await ensureTable(env);
  const row = await env.DB.prepare("SELECT * FROM wa_conversations WHERE wa_id = ?").bind(waId).first();
  if (row) return row;
  await env.DB.prepare("INSERT OR IGNORE INTO wa_conversations (wa_id) VALUES (?)").bind(waId).run();
  return await env.DB.prepare("SELECT * FROM wa_conversations WHERE wa_id = ?").bind(waId).first();
}

async function saveState(env, waId, patch) {
  const row = await readState(env, waId);
  const next = { ...row, ...patch };
  await env.DB.prepare(
    "UPDATE wa_conversations SET step = ?, place_id = ?, session_id = ?, package_name = ?, date = ?, time = ?, name = ?, options = ?, updated_at = datetime('now') WHERE wa_id = ?"
  ).bind(
    String(next.step || "start"), String(next.place_id || ""), String(next.session_id || ""),
    String(next.package_name || ""), String(next.date || ""), String(next.time || ""),
    String(next.name || ""), String(next.options || ""), waId
  ).run();
  return next;
}

/* ─────────── إرسال ─────────── */

async function sendText(env, to, body) {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return { ok: false, error: "not_configured" };
  const response = await fetch(GRAPH + "/" + env.WHATSAPP_PHONE_NUMBER_ID + "/messages", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + env.WHATSAPP_TOKEN },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: String(body).slice(0, 4000) }
    })
  }).catch(error => ({ ok: false, error: String(error) }));
  if (response && response.ok) return { ok: true };
  let detail = "";
  try { detail = JSON.stringify(await response.json()).slice(0, 300); } catch {}
  return { ok: false, error: detail || "send_failed" };
}

/* ─────────── الكتالوج ─────────── */

function bookableSessions() {
  return FACTS_SESSIONS.filter(item => item && item.bookable);
}

function placeGroups() {
  const map = new Map();
  for (const session of bookableSessions()) {
    const key = session.placeId || session.place || session.id;
    if (!map.has(key)) map.set(key, { key, place: session.place || session.name, sessions: [] });
    map.get(key).sessions.push(session);
  }
  return [...map.values()];
}

function sessionPrice(session) {
  const first = (session.packages || [])[0];
  return first ? money(first.price) : "";
}

function placeMenu(groups) {
  const lines = ["عايز تحجز في أنهي مكان؟ ابعت الرقم 👇", ""];
  groups.forEach((group, index) => {
    const prices = [...new Set(group.sessions.map(sessionPrice).filter(Boolean))];
    lines.push((index + 1) + ") " + group.place + (prices.length === 1 ? " — " + prices[0] : ""));
  });
  lines.push("", "لو مش عارف تختار، ابعت اسم المكان وأنا أدور عليه.");
  return lines.join("\n");
}

function sessionMenu(place, sessions) {
  const lines = [place + " فيه أكتر من جلسة:", ""];
  sessions.forEach((session, index) => {
    const price = sessionPrice(session);
    lines.push((index + 1) + ") " + session.name + (price ? " — " + price : ""));
  });
  lines.push("", "ابعت رقم الجلسة.");
  return lines.join("\n");
}

function pickByIndex(list, text) {
  const value = digits(text);
  if (!value) return null;
  const index = Number(value);
  if (!Number.isInteger(index) || index < 1 || index > list.length) return null;
  return list[index - 1];
}

function matchByName(list, text, getNames) {
  const wanted = norm(text);
  if (!wanted || wanted.length < 3) return null;
  let best = null;
  for (const item of list) {
    for (const name of getNames(item)) {
      const candidate = norm(name);
      if (!candidate) continue;
      if (wanted === candidate || wanted.includes(candidate) || candidate.includes(wanted)) {
        if (!best || candidate.length > best.score) best = { item, score: candidate.length };
      }
    }
  }
  return best ? best.item : null;
}

/* ─────────── خطوات المحادثة ─────────── */

async function startMenu(env, waId) {
  const groups = placeGroups();
  await saveState(env, waId, { step: "place", place_id: "", session_id: "", package_name: "", date: "", time: "", options: JSON.stringify(groups.map(group => group.key)) });
  return placeMenu(groups);
}

async function freeDays(env, ctx, sessionId) {
  const info = await botSessionInfo(env, sessionId);
  if (!info) return { error: "no_hours" };
  const today = bookingTodayCairo();
  const days = [];
  for (let offset = 0; offset < LOOKAHEAD_DAYS && days.length < FREE_DAYS_SHOWN; offset++) {
    const date = addDays(today, offset);
    const day = await botDay(env, ctx, info, date);
    if (!day || day.error) continue;
    const slots = (day.slots || []).filter(slot => slot.available);
    if (!slots.length) continue;
    const preferred = slots.find(slot => slot.time === day.preferred) || slots[0];
    days.push({ date, time: preferred.time });
  }
  return { info, days };
}

async function showDays(env, waId, sessionId) {
  const { days, error } = await freeDays(env, null, sessionId);
  if (error) return "الجلسة دي مش متاحة للحجز دلوقتي.";
  if (!days.length) {
    await saveState(env, waId, { step: "place" });
    return "مفيش مواعيد فاضية في الأيام الجاية للجلسة دي. تحب تشوف مكان تاني؟ ابعت «القائمة».";
  }
  const lines = ["أقرب أيام فيها مواعيد:", ""];
  days.forEach((day, index) => lines.push((index + 1) + ") " + dayLabel(day.date) + " — أقرب ميعاد " + day.time));
  lines.push("", "ابعت رقم اليوم.");
  await saveState(env, waId, { step: "day", options: JSON.stringify(days.map(day => day.date)) });
  return lines.join("\n");
}

async function showSlots(env, waId, sessionId, date) {
  const info = await botSessionInfo(env, sessionId);
  if (!info) return "الجلسة دي مش متاحة للحجز دلوقتي.";
  const day = await botDay(env, null, info, date);
  if (day.error) return day.error;
  if (day.closed) return day.message || "المكان مقفول في اليوم ده.";
  if (day.stale) return day.message || "المواعيد مش ظاهرة عندنا دلوقتي.";
  if (day.dayBlocked) return day.message || "اليوم ده مش متاح.";
  const slots = (day.slots || []).filter(slot => slot.available).slice(0, MAX_SLOTS_SHOWN);
  if (!slots.length) return "مفيش مواعيد فاضية في اليوم ده. ابعت «رجوع» تختار يوم تاني.";
  const lines = ["مواعيد " + dayLabel(date) + ":", ""];
  slots.forEach((slot, index) => lines.push((index + 1) + ") " + slot.time + " – " + slot.endTime));
  lines.push("", "ابعت رقم الميعاد.");
  await saveState(env, waId, { step: "slot", date, options: JSON.stringify(slots.map(slot => slot.time)) });
  return lines.join("\n");
}

async function confirmAndBook(env, ctx, waId, state, text) {
  const phone = waIdToLocal(text || waId);
  const local = /^01[0-9]{9}$/.test(phone) ? phone : waIdToLocal(waId);
  if (!/^01[0-9]{9}$/.test(local)) {
    return "الرقم لازم يكون موبايل مصري ١١ رقم يبدأ بـ 01. ابعته تاني.";
  }
  const session = bookableSessions().find(item => item.id === state.session_id);
  const packageName = state.package_name || (session && session.packages?.[0]?.name) || "";
  const result = await bookSession(env, ctx, {
    sessionId: state.session_id,
    date: state.date,
    time: state.time,
    name: state.name,
    phone: local,
    packageLabel: packageName,
    packageName,
    place: session ? session.place : "",
    sessionLabel: session ? session.name : "",
    notes: "حجز من بوت الواتساب",
    ipHash: "wa:" + waId
  });

  if (!result || result.status !== 201 || !result.body?.ok) {
    const code = result?.body?.code || "";
    await saveState(env, waId, { step: "day" });
    if (code === "slot_taken") return "الميعاد ده اتحجز قبل ما نأكده. ابعت «رجوع» تختار ميعاد تاني.";
    if (code === "photographer_elsewhere") return "المصور محجوز في مكان تاني اليوم ده. ابعت «رجوع» تختار يوم تاني.";
    if (code === "too_soon") return "الحجز لازم يكون قبل الميعاد بـ٢٤ ساعة على الأقل. ابعت «رجوع» تختار ميعاد تاني.";
    return (result?.body?.error || "مقدرتش أحجز دلوقتي.") + " جرّب تختار ميعاد تاني بـ«رجوع».";
  }

  const booking = result.body.booking;
  await saveState(env, waId, { step: "done" });
  const lines = [
    "تم حجز الميعاد ✅",
    "",
    "المكان: " + (booking.place || ""),
    "الجلسة: " + (session ? session.name : ""),
    "التاريخ: " + dayLabel(booking.date),
    "الميعاد: " + booking.time + " – " + booking.endTime,
    booking.photographer ? "المصور: " + booking.photographer : "",
    sessionPrice(session) ? "السعر: " + sessionPrice(session) : "",
    "رقم الحجز: " + booking.id,
    "",
    "الميعاد محجوز لك ٢٤ ساعة لحد ما العربون يتأكد مع المصور.",
    "لو حابب تأجل أو تلغي، ابعت «تأجيل» وهحوّلك لصاحب المشروع."
  ].filter(Boolean);
  return lines.join("\n");
}

async function handleText(env, ctx, waId, text) {
  const body = String(text || "").trim();
  if (!body) return null;

  if (HANDOFF_WORDS.some(word => norm(body).includes(norm(word)))) {
    await saveState(env, waId, { step: "handoff" });
    return "تمام، هحوّلك لصاحب المشروع. اكتب تفاصيلك هنا وهو هيرد عليك في أقرب وقت.";
  }
  if (RESET_WORDS.some(word => norm(body).includes(norm(word))) || norm(body) === "رجوع") {
    return await startMenu(env, waId);
  }

  const state = await readState(env, waId);
  const step = state.step || "start";

  if (step === "start" || step === "done" || step === "handoff") {
    return await startMenu(env, waId);
  }

  if (step === "place") {
    const groups = placeGroups();
    const chosen = pickByIndex(groups, body) || matchByName(groups, body, group => [group.place, ...group.sessions.map(session => session.name)]);
    if (!chosen) return placeMenu(groups) + "\n\nمعلش، مافهمتش المكان. ابعت رقمه من القايمة.";
    if (chosen.sessions.length === 1) {
      const session = chosen.sessions[0];
      await saveState(env, waId, { step: "day", place_id: chosen.key, session_id: session.id, package_name: (session.packages?.[0]?.name) || "" });
      return "تمام، " + chosen.place + ".\n\n" + await showDays(env, waId, session.id);
    }
    await saveState(env, waId, { step: "session", place_id: chosen.key, options: JSON.stringify(chosen.sessions.map(session => session.id)) });
    return sessionMenu(chosen.place, chosen.sessions);
  }

  if (step === "session") {
    const sessions = bookableSessions().filter(item => (item.placeId || item.place || item.id) === state.place_id);
    const chosen = pickByIndex(sessions, body) || matchByName(sessions, body, session => [session.name]);
    const group = placeGroups().find(item => item.key === state.place_id);
    if (!chosen) return sessionMenu(group ? group.place : "", sessions);
    await saveState(env, waId, { step: "day", session_id: chosen.id, package_name: (chosen.packages?.[0]?.name) || "" });
    return "تمام، " + chosen.name + ".\n\n" + await showDays(env, waId, chosen.id);
  }

  if (step === "day") {
    let dates = [];
    try { dates = JSON.parse(state.options || "[]"); } catch {}
    const picked = pickByIndex(dates, body);
    if (!picked) return "ابعت رقم اليوم من القايمة، أو «رجوع» تبدأ من الأول.";
    return await showSlots(env, waId, state.session_id, picked);
  }

  if (step === "slot") {
    let times = [];
    try { times = JSON.parse(state.options || "[]"); } catch {}
    const picked = pickByIndex(times, body);
    if (!picked) return "ابعت رقم الميعاد من القايمة.";
    await saveState(env, waId, { step: "name", time: picked });
    return "تمام، " + dayLabel(state.date) + " الساعة " + picked + ".\n\nاكتب اسمك بالكامل.";
  }

  if (step === "name") {
    if (norm(body).length < 3) return "اكتب اسمك بالكامل عشان يتحفظ في الحجز.";
    const next = await saveState(env, waId, { step: "phone", name: body });
    return "آخر خطوة: رقم الموبايل.\nابعت «نفسه» لو تحب نستخدم رقم الواتساب ده، أو اكتب رقم تاني.";
  }

  if (step === "phone") {
    const answer = norm(body) === "نفسه" ? waId : body;
    const reply = await confirmAndBook(env, ctx, waId, state, answer);
    return reply;
  }

  return await startMenu(env, waId);
}

/* ─────────── الويب هوك ─────────── */

async function verifySignature(rawBody, header, secret) {
  if (!secret) return false;
  const value = String(header || "");
  if (!value.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, rawBody));
  const expected = Array.from(signature, byte => byte.toString(16).padStart(2, "0")).join("");
  const given = value.slice(7).toLowerCase();
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

export async function handleWhatsAppWebhook(request, env, ctx) {
  const url = new URL(request.url);

  if (request.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge") || "";
    if (mode === "subscribe" && env.WHATSAPP_VERIFY_TOKEN && token === env.WHATSAPP_VERIFY_TOKEN) {
      return new Response(challenge, { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    return new Response("forbidden", { status: 403 });
  }

  if (request.method !== "POST") return new Response("method not allowed", { status: 405 });

  const raw = new Uint8Array(await request.arrayBuffer());
  const signatureOk = await verifySignature(raw, request.headers.get("x-hub-signature-256"), env.WHATSAPP_APP_SECRET);
  if (!signatureOk) return new Response("invalid signature", { status: 401 });

  let payload = null;
  try { payload = JSON.parse(new TextDecoder().decode(raw)); } catch { return new Response("bad payload", { status: 400 }); }

  const messages = [];
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      for (const message of value.messages || []) {
        if (message.type !== "text") {
          messages.push({ from: message.from, text: "", unsupported: true });
          continue;
        }
        messages.push({ from: message.from, text: message.text?.body || "" });
      }
    }
  }

  if (messages.length && env.DB) {
    const work = (async () => {
      for (const message of messages) {
        if (!message.from) continue;
        const reply = message.unsupported
          ? "معلش، بقرا الرسايل المكتوبة بس. اكتب طلبك وأنا أساعدك."
          : await handleText(env, ctx, message.from, message.text).catch(() => "حصلت مشكلة مؤقتة. جرّب تاني بعد شوية.");
        if (reply) await sendText(env, message.from, reply).catch(() => {});
      }
    })();
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work); else await work;
  }

  return new Response("ok", { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } });
}


/* ─────────── فحص تشغيلي ───────────
   بيرد بس لو الطلب جاي بالـverify token، وبيرجّع حالة الرقم والحساب من Graph API
   من غير ما يظهر أي سر. ?subscribe=1 بيشترك التطبيق في ويبهوكس الـWABA. */
export async function handleWhatsAppHealth(request, env) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || request.headers.get("x-wa-key") || "";
  if (!env.WHATSAPP_VERIFY_TOKEN || key !== env.WHATSAPP_VERIFY_TOKEN) return json({ error: "forbidden" }, 403);
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_WABA_ID) return json({ error: "not_configured" }, 503);

  const call = async (path, init = {}) => {
    const response = await fetch(GRAPH + path, {
      ...init,
      headers: { authorization: "Bearer " + env.WHATSAPP_TOKEN, "content-type": "application/json" }
    }).catch(error => null);
    if (!response) return { status: 0, body: { error: "network" } };
    let body = null;
    try { body = await response.json(); } catch { body = null; }
    return { status: response.status, body };
  };

  const number = await call("/" + env.WHATSAPP_PHONE_NUMBER_ID + "?fields=display_phone_number,verified_name,platform_type,code_verification_status,quality_rating,account_mode");
  const numbers = await call("/" + env.WHATSAPP_WABA_ID + "/phone_numbers?fields=display_phone_number,verified_name,platform_type,code_verification_status");
  const subscribed = await call("/" + env.WHATSAPP_WABA_ID + "/subscribed_apps");
  let subscribe = null;
  if (url.searchParams.get("subscribe") === "1") subscribe = await call("/" + env.WHATSAPP_WABA_ID + "/subscribed_apps", { method: "POST" });
  return json({ number, numbers, subscribed, subscribe });
}
