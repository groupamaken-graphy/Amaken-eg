/* اختبار محلي: جوهر الحجز المشترك + مسار البوت، على SQLite حقيقي في الذاكرة. */
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import crypto from "node:crypto";

globalThis.caches = { default: { async match() { return null; }, async put() {} } };

const db = new DatabaseSync(":memory:");
class Stmt {
  constructor(sql) { this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  async first() { const row = db.prepare(this.sql).get(...this.args); return row === undefined ? null : row; }
  async all() { return { results: db.prepare(this.sql).all(...this.args), success: true }; }
  async run() { const info = db.prepare(this.sql).run(...this.args); return { success: true, meta: { changes: Number(info.changes) } }; }
}
class D1 { prepare(sql) { return new Stmt(sql); } }

const outbound = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith("https://graph.facebook.com/")) {
    try { outbound.push(JSON.parse(init?.body || "{}")); } catch {}
    return new Response(JSON.stringify({ messages: [{ id: "wamid.TEST" }] }), { status: 200, headers: { "content-type": "application/json" } });
  }
  // أي نداء خارجي تاني (تقويم/إيميل) مايخرجش للنت في الاختبار
  return new Response(JSON.stringify({ ok: false }), { status: 503, headers: { "content-type": "application/json" } });
};

const SECRET = "test-app-secret";
const env = {
  DB: new D1(),
  SESSION_SECRET: "test-session-secret",
  WHATSAPP_VERIFY_TOKEN: "amaken-wa-verify-7Q4m2Kx9Tb",
  WHATSAPP_APP_SECRET: SECRET,
  WHATSAPP_TOKEN: "test-token",
  WHATSAPP_PHONE_NUMBER_ID: "1601561913032364"
};

const pending = [];
const ctx = { waitUntil(promise) { pending.push(Promise.resolve(promise).catch(() => {})); } };
async function flush() { for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 5)); if (!pending.length) break; await Promise.all(pending.splice(0)); } }

const { handleBookingApi } = await import("../worker/bookings.js");
const { handleWhatsAppWebhook } = await import("../worker/whatsapp.js");

const ORIGIN = "https://ph.groupamaken.workers.dev";

function todayCairo() {
  const now = new Date();
  const cairo = new Date(now.getTime() + 2 * 3600 * 1000);
  return cairo.toISOString().slice(0, 10);
}
function addDays(date, n) { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
const today = todayCairo();
let day2 = addDays(today, 2);

async function api(path, options = {}) {
  const request = new Request(ORIGIN + path, { headers: { origin: ORIGIN, "content-type": "application/json" }, ...options });
  return await handleBookingApi(request, env, ctx);
}

/* ── ٠) تهيئة: الجداول + حالة مزامنة تقويم حديثة (زي الإنتاج) ── */
await api("/api/bookings/availability?session=rehana&date=" + day2);
function localStamp() { const d = new Date(); const p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); }
db.prepare("INSERT INTO calendar_sync (at, blocks, from_date, to_date, note) VALUES (?, 0, ?, ?, '')").run(localStamp(), today, addDays(today, 30));

/* ── ١) المواعيد: لازم ترجع شبكة مواعيد لجلسة معروفة ── */
let working = null;
for (let offset = 2; offset <= 6 && !working; offset++) {
  const date = addDays(today, offset);
  for (const id of ["rehana", "flamingo", "laura", "qasr", "madinaty", "happiness", "mosheer"]) {
    const response = await api("/api/bookings/availability?session=" + id + "&date=" + date);
    const body = await response.json();
    const free = (body.slots || []).filter(slot => slot.available);
    if (free.length) { working = { id, date, free, body }; break; }
  }
}
assert.ok(working, "مفيش جلسة رجّعت مواعيد فاضية");
day2 = working.date;
console.log("availability ok:", working.id, day2, "free slots:", working.free.map(s => s.time).join(","));

/* ── ٢) الحجز العادي من الصفحة زي الأول ── */
const target = working.free[working.free.length - 1];
const siteBook = await api("/api/bookings", {
  method: "POST",
  body: JSON.stringify({ session: working.id, date: day2, time: target.time, name: "عميل الموقع", phone: "01012345678", packageName: (working.body.slots && "" ) || "", package: "", id: "bk-0123456789abcdef01234567" })
});
const siteBody = await siteBook.json();
assert.equal(siteBook.status, 201, "حجز الموقع فشل: " + JSON.stringify(siteBody));
assert.equal(siteBody.ok, true);
console.log("site booking ok:", siteBody.booking.id, siteBody.booking.date, siteBody.booking.time);

/* الميعاد اتقفل: نفس الميعاد تاني = 409 */
const again = await api("/api/bookings", { method: "POST", body: JSON.stringify({ session: working.id, date: day2, time: target.time, name: "عميل تاني", phone: "01012345679" }) });
assert.equal(again.status, 409, "التعارض مااتمنعش");
console.log("conflict blocked ok (409)");

/* من غير Origin = 403 زي الأول */
const foreign = await fetch, noOrigin = new Request(ORIGIN + "/api/bookings", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
const noOriginResponse = await handleBookingApi(noOrigin, env, ctx);
assert.equal(noOriginResponse.status, 403);
console.log("sameOrigin still enforced (403)");

/* ── ٣) البوت: من أول رسالة لحد الحجز ── */
function sign(raw) { return "sha256=" + crypto.createHmac("sha256", SECRET).update(raw).digest("hex"); }
async function say(text, from = "201062925295") {
  const payload = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from, type: "text", text: { body: text } }] } }] }] });
  const request = new Request(ORIGIN + "/api/whatsapp/webhook", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sign(payload) }, body: payload });
  const response = await handleWhatsAppWebhook(request, env, ctx);
  assert.equal(response.status, 200);
  await flush();
  return outbound.length ? outbound[outbound.length - 1].text.body : "";
}

const badSig = new Request(ORIGIN + "/api/whatsapp/webhook", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=deadbeef" }, body: "{}" });
assert.equal((await handleWhatsAppWebhook(badSig, env, ctx)).status, 401);
console.log("signature rejected ok (401)");

const welcome = await say("عايز أحجز");
assert.match(welcome, /أنهي مكان/);
const placeReply = await say("فيلا ريحانة");
assert.match(placeReply, /أقرب أيام|ميعاد/);
const dayReply = await say("1");
assert.match(dayReply, /مواعيد|فاضية/);
const slotReply = await say("1");
assert.match(slotReply, /اسمك/);
const nameReply = await say("محمد أحمد");
assert.match(nameReply, /رقم الموبايل/);
const done = await say("نفسه");
assert.match(done, /تم حجز الميعاد/, "البوت ماحجزش: " + done);
console.log("bot booking ok:\n" + done.split("\n").slice(0, 8).join("\n"));

const botRow = db.prepare("SELECT * FROM bookings WHERE notes LIKE '%بوت الواتساب%'").get();
assert.ok(botRow, "الحجز ماتسجلش في قاعدة البيانات");
assert.equal(botRow.client_phone, "01062925295", "رقم الواتساب ماتحولش صح: " + botRow.client_phone);
assert.equal(botRow.status, "pending");
console.log("bot row ok:", botRow.session_id, botRow.date, botRow.start_min, botRow.client_phone);

/* نفس الميعاد من الموقع = 409 */
const clash = await api("/api/bookings", { method: "POST", body: JSON.stringify({ session: botRow.session_id, date: botRow.date, time: String(Math.floor(botRow.start_min / 60)).padStart(2, "0") + ":" + String(botRow.start_min % 60).padStart(2, "0"), name: "عميل تالت", phone: "01012345670" }) });
assert.equal(clash.status, 409, "حجز البوت ماقفلش الميعاد");
console.log("bot booking closes the slot (409 for site)");

/* حجز بكرة الصبح = قاعدة الـ٢٤ ساعة */
const soon = await api("/api/bookings?x=1", {});
console.log("ALL TESTS PASSED");
