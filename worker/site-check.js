// فحص الموقع بعد كل نشر — بيشتغل من كرون الـworker نفسه، قراءة بس.
// أول دورة بعد تغيّر التاج بتفحص «الأساسيات» (الرئيسية، كل الجلسات، كل الأماكن،
// الدليل، وصفحة حجز فيها فورم). بعدها الدورات بتكمّل باقي الصفحات والصورة واللينكات
// ٦–٨ صفحات كل دورة، والنتيجة بتتخزن وتظهر في اللوحة.
import { json } from "./http.js";

const ESSENTIAL = ["/", "/sessions/", "/places/", "/guides/wedding-places-cairo/"];
const FIXED = ["/", "/sessions/", "/places/", "/areas/", "/about/", "/faq/", "/booking/", "/publish-plan/", "/guides/wedding-places-cairo/"];
const PAGES_PER_RUN = 7;
const HEADS_PER_RUN = 40;

let ready = false;
export async function ensureCheckSchema(env) {
  if (ready) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS site_check_runs (
    id TEXT PRIMARY KEY,
    tag TEXT NOT NULL DEFAULT '',
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT,
    status TEXT NOT NULL DEFAULT 'running',
    essential_ok INTEGER,
    essential_json TEXT NOT NULL DEFAULT '[]',
    routes_json TEXT NOT NULL DEFAULT '[]',
    pages_done INTEGER NOT NULL DEFAULT 0,
    pages_total INTEGER NOT NULL DEFAULT 0,
    images_checked INTEGER NOT NULL DEFAULT 0,
    links_checked INTEGER NOT NULL DEFAULT 0,
    failures_json TEXT NOT NULL DEFAULT '[]'
  )`).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_site_check_started ON site_check_runs (started_at)").run().catch(() => {});
  /* تشغيل واحد قبل إصلاح المسار جاب ٤٠٤ على كل صفحة (الفحص نفسه كان بيقرا غلط)،
     فاتشال من التاريخ عشان مايفضلش «فشل» مش حقيقي في اللوحة. */
  await env.DB.prepare("DELETE FROM site_check_runs WHERE started_at < '2026-12-29 20:00:00'").run().catch(() => {});
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS site_check_pages (run_id TEXT NOT NULL, route TEXT NOT NULL, status TEXT NOT NULL DEFAULT '', PRIMARY KEY (run_id, route))").run();
  ready = true;
}

const clean = value => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();

async function currentTag(env, origin) {
  try {
    const response = await env.ASSETS.fetch(new Request(origin + "/index.html"));
    if (!response.ok) return "";
    const html = await response.text();
    const m = html.match(/site\d+-20261226/);
    return m ? m[0] : "";
  } catch {
    return "";
  }
}

/* الفحص بينده معالج الموقع نفسه في نفس العملية (probe)، فالصفحة اللي بتتفحص
   هي نفسها اللي الزائر بيشوفها بالظبط: نفس الـSSR ونفس الأصول. */
let probeFetch = null;
async function pageStatus(origin, route) {
  try {
    const response = probeFetch
      ? await probeFetch(route, "GET")
      : await fetch(origin + route, { headers: { "user-agent": "amaken-site-check" }, redirect: "follow" });
    const body = response.ok ? await response.text() : "";
    return { status: response.status, body };
  } catch {
    return { status: 0, body: "" };
  }
}

async function headStatus(origin, path) {
  try {
    const response = probeFetch
      ? await probeFetch(path, "HEAD")
      : await fetch(origin + path, { method: "HEAD", headers: { "user-agent": "amaken-site-check" } });
    return response.status;
  } catch {
    return 0;
  }
}

async function buildRoutes(origin) {
  const routes = new Set(FIXED);
  try {
    const response = await pageStatus(origin, "/api/places");
    if (response.ok) {
      const data = await response.json();
      for (const place of data.places || []) routes.add("/places/" + encodeURIComponent(place.id) + "/");
    }
  } catch {}
  for (const [page, prefix] of [["/sessions/", "/sessions/"], ["/photographers/", "/photographers/"]]) {
    try {
      const response = await pageStatus(origin, page);
      if (!response.ok) continue;
      const html = await response.text();
      for (const match of html.matchAll(/href="(\/(?:sessions|photographers)\/[^"?#]+\/)"/g)) {
        if (match[1].startsWith(prefix) && match[1] !== page) routes.add(match[1]);
      }
    } catch {}
  }
  return [...routes];
}

export async function runSiteCheckSlice(env, origin, probe) {
  if (!env?.DB || !origin) return;
  probeFetch = typeof probe === "function" ? probe : null;
  await ensureCheckSchema(env);
  const tag = await currentTag(env, origin);
  const latest = await env.DB.prepare("SELECT * FROM site_check_runs ORDER BY started_at DESC LIMIT 1").first();
  let run = latest;
  /* نشر جديد أو أول تشغيل: دورة جديدة من الأول. */
  if (!run || (tag && run.tag !== tag) || (run.status === "running" && run.started_at < new Date(Date.now() - 6 * 3600 * 1000).toISOString())) {
    const routes = await buildRoutes(origin);
    const id = "sc-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
    await env.DB.prepare(
      "INSERT INTO site_check_runs (id, tag, status, routes_json, pages_total) VALUES (?, ?, 'running', ?, ?)"
    ).bind(id, tag, JSON.stringify(routes), routes.length).run();
    run = { id, tag, status: "running", essential_ok: null, essential_json: "[]", routes_json: JSON.stringify(routes), pages_done: 0, pages_total: routes.length, images_checked: 0, links_checked: 0, failures_json: "[]" };
  }
  if (run.status !== "running") return;

  const failures = JSON.parse(run.failures_json || "[]");
  const routes = JSON.parse(run.routes_json || "[]");
  let serverErrors = 0;

  /* ١) الأساسيات أولًا: لو واحدة فيهم وقعت، النتيجة «فشل» من أول ٥ دقايق. */
  if (run.essential_ok === null) {
    const essential = [];
    for (const route of ESSENTIAL) {
      const page = await pageStatus(origin, route);
      if (page.status !== 200) {
        serverErrors += page.status >= 500 ? 1 : 0;
        essential.push({ page: route, ok: false, reason: "الصفحة رجّعت كود " + page.status + " بدل 200" });
        failures.push({ page: route, reason: "أساسي: الصفحة رجّعت كود " + page.status + " بدل 200" });
        continue;
      }
      if (tag && !page.body.includes(tag)) {
        const found = (page.body.match(/site\d+-20261226/) || [""])[0];
        essential.push({ page: route, ok: false, reason: "التاج مش مطابق" });
        failures.push({ page: route, reason: "أساسي: التاج مش مطابق (المفروض " + tag + " والموجود " + (found || "مفيش") + ")" });
        continue;
      }
      essential.push({ page: route, ok: true, reason: "" });
    }
    /* صفحة حجز فيها فورم: أول صفحة جلسة فيها حجز. */
    const bookingRoute = routes.find(route => route.startsWith("/sessions/") && /flamingo|mosheer|porto/.test(route)) || routes.find(route => route.startsWith("/sessions/")) || "";
    if (bookingRoute) {
      const page = await pageStatus(origin, bookingRoute);
      const hasForm = page.status === 200 && /id="bookingForm"|s2-cta-bar|data-book-session=/.test(page.body);
      essential.push({ page: bookingRoute, ok: hasForm, reason: hasForm ? "" : "صفحة الحجز مفيهاش فورم" });
      if (!hasForm) failures.push({ page: bookingRoute, reason: "أساسي: صفحة الحجز مفيهاش فورم حجز" });
    }
    const essentialOk = essential.every(item => item.ok);
    await env.DB.prepare("UPDATE site_check_runs SET essential_ok = ?, essential_json = ?, failures_json = ? WHERE id = ?")
      .bind(essentialOk ? 1 : 0, JSON.stringify(essential), JSON.stringify(failures), run.id).run();
    run.essential_ok = essentialOk ? 1 : 0;
    run.essential_json = JSON.stringify(essential);
    if (!essentialOk) {
      await env.DB.prepare("UPDATE site_check_runs SET status = 'failed', finished_at = datetime('now') WHERE id = ?").bind(run.id).run();
      return;
    }
  }

  /* ٢) باقي الصفحات: ٧ في الدورة، مع فحص عيّنة من صورها ولينكاتها. */
  const done = new Set();
  const rows = await env.DB.prepare("SELECT route FROM site_check_pages WHERE run_id = ?").bind(run.id).all().catch(() => ({ results: [] }));
  for (const row of rows.results || []) done.add(String(row.route));
  const remaining = routes.filter(route => !done.has(route)).slice(0, PAGES_PER_RUN);
  let heads = 0;
  for (const route of remaining) {
    const page = await pageStatus(origin, route);
    if (page.status >= 500) serverErrors += 1;
    if (page.status !== 200) {
      failures.push({ page: route, reason: "الصفحة رجّعت كود " + page.status + " بدل 200" });
    } else if (tag && !page.body.includes(tag)) {
      failures.push({ page: route, reason: "التاج مش مطابق" });
    } else {
      const images = [...page.body.matchAll(/<img[^>]+src="(\/[^"]+)"/g)].map(m => m[1]).slice(0, 12);
      const links = [...page.body.matchAll(/<a[^>]+href="(\/[^"#]+)"/g)].map(m => m[1]).slice(0, 8);
      for (const src of images) {
        if (heads >= HEADS_PER_RUN) break;
        heads += 1;
        const status = await headStatus(origin, src);
        if (status >= 500) serverErrors += 1;
        if (status !== 200) failures.push({ page: route, reason: "صورة مكسورة (" + status + "): " + src });
      }
      for (const href of links) {
        if (heads >= HEADS_PER_RUN) break;
        heads += 1;
        const status = await headStatus(origin, href);
        if (status >= 500) serverErrors += 1;
        if (status >= 400 || status === 0) failures.push({ page: route, reason: "لينك داخلي مكسور (" + status + "): " + href });
      }
    }
    await env.DB.prepare("INSERT OR IGNORE INTO site_check_pages (run_id, route, status) VALUES (?, ?, ?)")
      .bind(run.id, route, String(page.status)).run().catch(() => {});
  }

  const pagesDone = done.size + remaining.length;
  const finished = pagesDone >= routes.length;
  /* الموقع بيرجع ٥xx كتير؟ نوقف الدورة بدل ما نكرر الضرب. */
  const status = serverErrors >= 3 ? "stopped" : (finished ? (failures.length ? "failed" : "passed") : "running");
  await env.DB.prepare(
    "UPDATE site_check_runs SET pages_done = ?, images_checked = images_checked + ?, links_checked = links_checked + ?, failures_json = ?, status = ?, finished_at = CASE WHEN ? = 'running' THEN NULL ELSE datetime('now') END WHERE id = ?"
  ).bind(pagesDone, heads, 0, JSON.stringify(failures.slice(0, 80)), status, status, run.id).run();
}

export async function siteCheckReport(env) {
  if (!env?.DB) return { latest: null, history: [] };
  await ensureCheckSchema(env);
  const { results } = await env.DB.prepare(
    "SELECT id, tag, started_at, finished_at, status, essential_ok, essential_json, pages_done, pages_total, failures_json FROM site_check_runs ORDER BY started_at DESC LIMIT 10"
  ).all();
  const shape = row => ({
    id: String(row.id),
    tag: String(row.tag || ""),
    at: String(row.started_at || ""),
    finishedAt: row.finished_at ? String(row.finished_at) : null,
    status: String(row.status || ""),
    essentialOk: row.essential_ok === null || row.essential_ok === undefined ? null : Number(row.essential_ok) === 1,
    essential: JSON.parse(row.essential_json || "[]"),
    pagesDone: Number(row.pages_done) || 0,
    pagesTotal: Number(row.pages_total) || 0,
    failures: JSON.parse(row.failures_json || "[]")
  });
  const list = (results || []).map(shape);
  return { latest: list[0] || null, history: list };
}

export async function handleSiteCheckApi(request, env, url) {
  if (request.method !== "GET") return json({ error: "الطريقة غير مدعومة." }, 405);
  return json(await siteCheckReport(env));
}
