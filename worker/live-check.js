// فحص الموقع بعد كل نشر: بيتشغل لوحده أول ما رقم الإصدار يتغير، وبيتعرض في اللوحة.
// الفحص على الأساسيات بس: الصفحات بتفتح، رقم الإصدار ظاهر، زرار الحجز في صفحاته، واللينك الغلط 404.
import { json } from "./http.js";

const ROUTES = [
  "/",
  "/places/",
  "/sessions/",
  "/sessions/rehana/",
  "/sessions/flamingo/",
  "/sessions/mosheer/",
  "/photographers/ibrahim-matar/",
  "/about/",
  "/faq/",
  "/areas/"
];

// صفحات المفروض فيها زرار حجز، وصفحات المفروض مفيهاش.
const BOOKING_ON = ["/sessions/rehana/", "/sessions/flamingo/", "/sessions/porto/"];
const BOOKING_OFF = ["/sessions/villa/", "/sessions/qasr/", "/sessions/plaza/"];

let ready = false;

async function ensureSchema(env) {
  if (ready) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS live_checks (
      id TEXT PRIMARY KEY,
      ran_at TEXT NOT NULL DEFAULT (datetime('now')),
      tag TEXT NOT NULL DEFAULT '',
      ok INTEGER NOT NULL DEFAULT 1,
      problems TEXT NOT NULL DEFAULT '[]',
      pages INTEGER NOT NULL DEFAULT 0
    )
  `).run();
  ready = true;
}

async function fetchText(origin, path) {
  const response = await fetch(origin + path + (path.includes("?") ? "&" : "?") + "livecheck=" + Date.now(), {
    headers: { "cache-control": "no-cache" }
  });
  const text = response.status === 200 ? await response.text() : "";
  return { status: response.status, text };
}

export async function recordCheck(env, { tag, pages, problems }) {
  await ensureSchema(env);
  const clean = {
    tag: String(tag || "").slice(0, 40),
    pages: Number.isFinite(Number(pages)) ? Math.max(0, Math.min(200, Number(pages))) : 0,
    problems: Array.isArray(problems) ? problems.slice(0, 20).map(p => String(p).slice(0, 200)) : []
  };
  const id = "lch-" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  await env.DB.prepare(
    "INSERT INTO live_checks (id, tag, ok, problems, pages) VALUES (?, ?, ?, ?, ?)"
  ).bind(id, clean.tag, clean.problems.length ? 0 : 1, JSON.stringify(clean.problems), clean.pages).run();
  await env.DB.prepare(
    "DELETE FROM live_checks WHERE id NOT IN (SELECT id FROM live_checks ORDER BY ran_at DESC LIMIT 30)"
  ).run();
  return { id, tag: clean.tag, ok: clean.problems.length === 0, problems: clean.problems, pages: clean.pages };
}

export async function latestCheck(env) {
  await ensureSchema(env);
  const row = await env.DB.prepare(
    "SELECT id, ran_at, tag, ok, problems, pages FROM live_checks ORDER BY ran_at DESC LIMIT 1"
  ).first();
  if (!row) return null;
  let problems = [];
  try { problems = JSON.parse(row.problems || "[]"); } catch {}
  return { ...row, problems };
}

export async function handleLiveCheckApi(request, env, { validSession, sameOrigin }) {
  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  const url = new URL(request.url);
  if (request.method === "GET") {
    const last = await latestCheck(env);
    return json({ check: last });
  }
  if (request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const result = await recordCheck(env, body || {});
    return json({ ok: true, check: result });
  }
  return json({ error: "الطريقة غير مدعومة." }, 405);
}
