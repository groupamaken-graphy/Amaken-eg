// طلبات المساهمة: صاحب مكان أو مصور بيدخل من صفحة المكان أو الجلسة ويبعت معلومة،
// تصحيح، عرض جديد، أو صور جديدة. كل حاجة بتوصل للوحة وبتتراجع قبل ما تتنشر.
// اسم اللي بعت ووسيلة تواصله للوحة بس، ومش بيظهروا للزوار في أي صفحة.

import { json } from "./http.js";

const KINDS = new Set(["info", "fix", "offer", "photos", "owner"]);
const STATUSES = new Set(["pending", "approved", "rejected"]);
const MAX_PER_HOUR = 8;

let ready = false;

export async function ensureContributionsTable(env) {
  if (ready) return;
  let exists = true;
  try {
    await env.DB.prepare("SELECT 1 FROM contributions LIMIT 1").first();
  } catch {
    exists = false;
  }
  if (!exists) await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS contributions (
      id TEXT PRIMARY KEY,
      page_path TEXT NOT NULL DEFAULT '',
      page_title TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'info',
      body TEXT NOT NULL DEFAULT '',
      price TEXT NOT NULL DEFAULT '',
      drive_link TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL DEFAULT '',
      contact TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      ip_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  // جدول قديم اتعمل قبل ما نضيف عمود اسم المكان
  await env.DB.prepare("ALTER TABLE contributions ADD COLUMN place TEXT NOT NULL DEFAULT ''").run().catch(() => {});
  // صفة اللي بيبعت: مسؤول المكان / مصور / تجربة سابقة
  await env.DB.prepare("ALTER TABLE contributions ADD COLUMN role TEXT NOT NULL DEFAULT ''").run().catch(() => {});
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_contributions_status_time ON contributions (status, created_at DESC)").run().catch(() => {});
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_contributions_ip_time ON contributions (ip_hash, created_at)").run().catch(() => {});
  ready = true;
}

const clean = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

const rowToContribution = row => {
  return {
  id: String(row.id || ""),
  place: String(row.place || ""),
  role: String(row.role || ""),
  pagePath: String(row.page_path || ""),
  pageTitle: String(row.page_title || ""),
  kind: String(row.kind || ""),
  body: String(row.body || ""),
  price: String(row.price || ""),
  driveLink: String(row.drive_link || ""),
  name: String(row.name || ""),
  contact: String(row.contact || ""),
  status: String(row.status || ""),
  createdAt: String(row.created_at || "")
  };
};

const COLUMNS = "id, place, role, page_path, page_title, kind, body, price, drive_link, name, contact, status, created_at";

async function hashIp(ip) {
  if (!ip) return "";
  const data = new TextEncoder().encode(String(ip));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

async function createContribution(request, env, { sameOrigin }) {
  if (!env?.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  await ensureContributionsTable(env);

  let body = {};
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }

  const kind = KINDS.has(String(body?.kind || "")) ? String(body.kind) : "info";
  const pagePath = clean(body?.pagePath, 120);
  const pageTitle = clean(body?.pageTitle, 120);
  const text = clean(body?.body, 800);
  const price = (kind === "offer" || kind === "owner") ? clean(body?.price, 40) : "";
  const driveLink = clean(body?.driveLink, 300);
  const roleValue = String(body?.role || "");
  const ROLES = new Set(["place-owner", "photographer", "past-experience"]);
  const name = clean(body?.name, 60);
  const contact = clean(body?.contact, 60);
  const place = clean(body?.place, 120);

  /* الاسم ورقم التليفون بقوا إلزاميين بقراره: أي حد بيقترح تعديل لازم يقول اسمه ورقم مصري صحيح. */
  const phoneDigits = String(contact || "").replace(/[\s\-()]/g, "");
  const phoneOk = /^01\d{9}$/.test(phoneDigits) || /^\+20\d{10}$/.test(phoneDigits) || /^0020\d{10}$/.test(phoneDigits);
  if (!ROLES.has(roleValue)) return json({ error: "اختار صفتك: مسؤول المكان، مصور، أو تجربة سابقة." }, 400);
  if (name.length < 2) return json({ error: "اكتب اسمك (حرفين على الأقل)." }, 400);
  if (!phoneOk) return json({ error: "اكتب رقم تليفون مصري صحيح زي 01012345678." }, 400);
  if (text.length < 10) return json({ error: "اكتب المعلومة أو التصحيح (١٠ حروف على الأقل)." }, 400);
  if (kind === "offer" && !price) return json({ error: "اكتب سعر العرض." }, 400);
  if (kind === "owner" && !price && !driveLink) return json({ error: "اكتب سعر العرض أو لينك الصور — واحد منهم على الأقل." }, 400);
  if ((kind === "photos" || (kind === "owner" && driveLink)) && !/^https:\/\/(drive|docs)\.google\.com\//i.test(driveLink)) {
    return json({ error: "لينك الصور لازم يكون لينك جوجل درايف يبدأ بـ https://." }, 400);
  }

  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "";
  const ipHash = await hashIp(ip);
  if (ipHash) {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM contributions WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')"
    ).bind(ipHash).first().catch(() => null);
    if (recent && Number(recent.n) >= MAX_PER_HOUR) {
      return json({ error: "وصلنا منك طلبات كتير في وقت قصير. جرّب بعد شوية." }, 429);
    }
  }

  const id = "cn-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  await env.DB.prepare(
    "INSERT INTO contributions (id, place, role, page_path, page_title, kind, body, price, drive_link, name, contact, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(id, place, roleValue, pagePath, pageTitle, kind, text, price, driveLink, name, contact, ipHash).run();
  return json({ ok: true, id }, 201);
}

export async function handleContributionsApi(request, env, { validSession, sameOrigin }) {
  const url = new URL(request.url);
  if (!env?.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);

  if (url.pathname === "/api/contributions") {
    if (request.method === "POST") return createContribution(request, env, { sameOrigin });
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }

  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  await ensureContributionsTable(env);

  if (url.pathname === "/api/admin/contributions" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT " + COLUMNS + " FROM contributions ORDER BY created_at DESC, rowid DESC LIMIT 200"
    ).all();
    const rows = (results || []).map(rowToContribution);
    const counts = { pending: 0, approved: 0, rejected: 0 };
    for (const row of rows) if (counts[row.status] !== undefined) counts[row.status] += 1;
    return json({ contributions: rows, counts });
  }

  const match = url.pathname.match(/^\/api\/admin\/contributions\/(cn-[A-Za-z0-9]{1,32})$/);
  if (!match) return json({ error: "الطلب غير موجود." }, 404);
  if (request.method !== "PUT" && request.method !== "DELETE") return json({ error: "الطريقة غير مدعومة." }, 405);
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

  /* مسح نهائي للمرفوض بس — الانتظار والموافقة عليهم محميين. */
  if (request.method === "DELETE") {
    const current = await env.DB.prepare("SELECT status FROM contributions WHERE id = ? LIMIT 1").bind(match[1]).first();
    if (!current) return json({ error: "الطلب غير موجود." }, 404);
    if (current.status !== "rejected") return json({ error: "ينفع تمسح الطلبات المرفوضة بس." }, 409);
    const removed = await env.DB.prepare("DELETE FROM contributions WHERE id = ? AND status = 'rejected'").bind(match[1]).run();
    if ((removed.meta?.changes || 0) !== 1) return json({ error: "الطلب غير موجود." }, 404);
    return json({ ok: true, deleted: match[1] });
  }

  let body = {};
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const status = String(body?.status || "");
  if (!STATUSES.has(status)) return json({ error: "حالة غير صحيحة." }, 400);

  const result = await env.DB.prepare(
    "UPDATE contributions SET status = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(status, match[1]).run();
  if ((result.meta?.changes || 0) !== 1) return json({ error: "الطلب غير موجود." }, 404);
  const row = await env.DB.prepare("SELECT " + COLUMNS + " FROM contributions WHERE id = ? LIMIT 1").bind(match[1]).first();
  return json({ ok: true, contribution: row ? rowToContribution(row) : null });
}
