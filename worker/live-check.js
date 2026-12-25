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

export async function runLiveCheck(env, origin) {
  await ensureSchema(env);
  const problems = [];
  let tag = "";
  let pages = 0;

  for (const route of ROUTES) {
    try {
      const { status, text } = await fetchText(origin, route);
      pages++;
      if (status !== 200) {
        problems.push(route + " رجّع " + status + " مش 200.");
        continue;
      }
      const found = (text.match(/site\d+-\d+/) || [""])[0];
      if (found) tag = found;
      if (!/<h1|<section|<main/.test(text)) problems.push(route + " صفحة فاضية.");
    } catch (error) {
      problems.push(route + " مش بيفتح: " + (error && error.message ? error.message : "خطأ"));
    }
  }

  for (const route of BOOKING_ON) {
    try {
      const { text } = await fetchText(origin, route);
      if (!/data-book-session/.test(text)) problems.push(route + " المفروض فيه زرار حجز ومفيش.");
    } catch {}
  }
  for (const route of BOOKING_OFF) {
    try {
      const { text } = await fetchText(origin, route);
      if (/data-book-session/.test(text)) problems.push(route + " فيه زرار حجز ومش المفروض.");
    } catch {}
  }

  try {
    const bogus = await fetch(origin + "/livecheck-not-a-page-" + Date.now(), { headers: { "cache-control": "no-cache" } });
    if (bogus.status !== 404) problems.push("اللينك الغلط رجّع " + bogus.status + " بدل 404.");
  } catch {}

  const id = "lch-" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  await env.DB.prepare(
    "INSERT INTO live_checks (id, tag, ok, problems, pages) VALUES (?, ?, ?, ?, ?)"
  ).bind(id, tag, problems.length ? 0 : 1, JSON.stringify(problems), pages).run();
  await env.DB.prepare(
    "DELETE FROM live_checks WHERE id NOT IN (SELECT id FROM live_checks ORDER BY ran_at DESC LIMIT 30)"
  ).run();
  return { id, tag, ok: problems.length === 0, problems, pages };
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

/* بيتشغل مع أول زيارة بعد كل نشر: رقم الإصدار اللي في الصفحة الرئيسية بيتغيّر مع كل نشرة. */
export async function checkAfterDeploy(env, origin, ctx) {
  try {
    const home = await fetchText(origin, "/");
    const tag = (home.text.match(/site\d+-\d+/) || [""])[0];
    if (!tag) return;
    const last = await latestCheck(env);
    if (last && last.tag === tag) return;
    const job = runLiveCheck(env, origin);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(job.catch(() => {}));
  } catch {}
}

export async function handleLiveCheckApi(request, env, { validSession, sameOrigin }, origin) {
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
    const result = await runLiveCheck(env, origin || url.origin);
    return json({ ok: true, check: result });
  }
  return json({ error: "الطريقة غير مدعومة." }, 405);
}
