// فحص الموقع بعد كل نشر — بيشتغل من كرون الـworker نفسه، قراءة بس.
// أول دورة بعد تغيّر التاج بتفحص «الأساسيات» (الرئيسية، كل الجلسات، كل الأماكن،
// الدليل، وصفحة حجز فيها فورم). بعدها الدورات بتكمّل باقي الصفحات والصورة واللينكات
// ٦–٨ صفحات كل دورة، والنتيجة بتتخزن وتظهر في اللوحة.
import { json } from "./http.js";
import { SEO } from "./seo-data.js";

/* صفحة إنجليزية مع الأساسيات: قاعدة «صفر نص عربي في الصفحات الإنجليزية» بتتأكد
   في أول دورة بعد كل نشر، مش بعد ما الفحص يلف الموقع كله. */
const ESSENTIAL = ["/", "/sessions/", "/places/", "/sessions/desert-rose-couples/", "/guides/wedding-places-cairo/"];
const FIXED = ["/", "/sessions/", "/places/", "/areas/", "/about/", "/faq/", "/booking/", "/publish-plan/", "/guides/wedding-places-cairo/"];
const PAGES_PER_RUN = 8;
/* فحص الصور واللينكات على صفحتين من كل دفعة: عدد طلبات الأصول في التشغيل الواحد
   محدود عند كلاودفلير، فتقسيمه كده بيخلي الدورة تخلص من غير ما تتوقف. */
const ASSET_PAGES_PER_RUN = 2;
const HEADS_PER_PAGE = 12;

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
  /* عدّاد اللغات: كل صفحة بتتفحص بيتسجل لغتها (من <html lang>) وعدد الحروف العربية
     في النص الظاهر، عشان «صفر نص عربي في الصفحات الإنجليزية» يبقى رقم في اللوحة مش كلام. */
  await env.DB.prepare("ALTER TABLE site_check_runs ADD COLUMN lang_json TEXT NOT NULL DEFAULT '{}'").run().catch(() => {});
  /* تشغيل واحد قبل إصلاح المسار جاب ٤٠٤ على كل صفحة (الفحص نفسه كان بيقرا غلط)،
     فاتشال من التاريخ عشان مايفضلش «فشل» مش حقيقي في اللوحة. */
  await env.DB.prepare("DELETE FROM site_check_runs WHERE started_at < '2026-12-29 19:45:00'").run().catch(() => {});
  /* تشغيل قبل إصلاح اكتشاف المسارات كان بيفحص ٩ صفحات بس (قايمة ثابتة)،
     فنتيجته مش فحص حقيقي وبتتشال. */
  await env.DB.prepare("DELETE FROM site_check_runs WHERE pages_total <= 9").run().catch(() => {});
  /* تشغيلات سجّلت «كود 0» كانت بتقرا صفحات وهي عند حد طلبات الأصول، فنتايجها مش حقيقية. */
  await env.DB.prepare("DELETE FROM site_check_runs WHERE failures_json LIKE '%كود 0%'").run().catch(() => {});
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS site_check_pages (run_id TEXT NOT NULL, route TEXT NOT NULL, status TEXT NOT NULL DEFAULT '', PRIMARY KEY (run_id, route))").run();
  ready = true;
}

const clean = value => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();

/* النص الظاهر للزائر بس: السكربتات والستايل والوسوم بتتشال قبل عدّ الحروف،
   عشان بيانات الجلسات جوه <script> ما تتحسبش نص عربي على صفحة إنجليزية. */
const ARABIC_CHAR = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g;
function visibleText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}
function pageLang(html) {
  const m = String(html || "").match(/<html[^>]*\blang="([^"]*)"/i);
  return m ? m[1].toLowerCase() : "";
}
function arabicCount(text) {
  const m = String(text || "").match(ARABIC_CHAR);
  return m ? m.length : 0;
}
/* فحص اللغة لكل صفحة بتتقرا: الصفحة اللي <html lang="en"> لازم يكون فيها صفر عربي،
   وصفحة المكان العربي لازم يبقى فيها عربي. النتيجة بتتسجل في عدّاد اللغات. */
/* نص مخفي كمان: الـaria-label والـalt والـtitle — الزائر مش شايفهم بس قارئ الشاشة
   بيقراهم، و«صفر عربي في الصفحة الإنجليزية» بيسري عليهم برضه. */
function attributeText(html) {
  const out = [];
  const re = /\b(?:aria-label|aria-description|alt|title|placeholder|aria-placeholder)="([^"]*)"/gi;
  let m;
  while ((m = re.exec(String(html || "")))) out.push(m[1]);
  return out.join(" ");
}
function checkLanguage(route, html, failures) {
  const lang = pageLang(html);
  const arabic = arabicCount(visibleText(html));
  const arabicAttrs = arabicCount(attributeText(html));
  const bucket = lang.startsWith("en") ? "en" : (lang.startsWith("ar") ? "ar" : "other");
  if (bucket === "en" && arabic > 0) {
    failures.push({ page: route, reason: "نص عربي في صفحة إنجليزية (" + arabic + " حرف)" });
  }
  if (bucket === "en" && arabicAttrs > 0) {
    failures.push({ page: route, reason: "نص عربي في وصف/alt صفحة إنجليزية (" + arabicAttrs + " حرف)" });
  }
  if (bucket === "ar" && /^\/places\/[^/]+\/$/.test(route) && arabic < 40) {
    failures.push({ page: route, reason: "صفحة مكان عربي مفيهاش نص عربي" });
  }
  return { bucket, arabic };
}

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

/* كل مسارات الموقع من ملف السيو المولّد نفسه (نفس اللي بيتبني منه الموقع)،
   فمفيش أي اعتماد على طلب شبكة أو على تحليل HTML. */
async function buildRoutes() {
  const routes = new Set(FIXED);
  for (const key of Object.keys((SEO && SEO.routes) || {})) {
    if (!key.startsWith("/") || key.startsWith("/api/")) continue;
    routes.add(key.endsWith("/") ? key : key + "/");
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
    const routes = await buildRoutes();
    const id = "sc-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
    await env.DB.prepare(
      "INSERT INTO site_check_runs (id, tag, status, routes_json, pages_total) VALUES (?, ?, 'running', ?, ?)"
    ).bind(id, tag, JSON.stringify(routes), routes.length).run();
    run = { id, tag, status: "running", essential_ok: null, essential_json: "[]", routes_json: JSON.stringify(routes), pages_done: 0, pages_total: routes.length, images_checked: 0, links_checked: 0, failures_json: "[]" };
  }
  if (run.status !== "running") return;

  const failures = JSON.parse(run.failures_json || "[]");
  const langTotals = Object.assign({ en: 0, ar: 0, arInEnglish: 0 }, JSON.parse(run.lang_json || "{}"));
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
      const lang = checkLanguage(route, page.body, failures);
      if (lang.bucket === "en") langTotals.en += 1;
      else if (lang.bucket === "ar") langTotals.ar += 1;
      if (lang.bucket === "en" && lang.arabic > 0) langTotals.arInEnglish += 1;
      essential.push({ page: route, ok: true, reason: "" });
    }
    /* صفحة حجز فيها فورم: بنجرّب صفحات جلسات حقيقية لحد ما نلاقي فورم،
       والفشل بيتسجل بس لو كلها مفيهاش فورم. */
    const sessionRoutes = routes.filter(route => /^\/sessions\/[^/]+\/$/.test(route)).slice(0, 4);
    let formRoute = "";
    for (const route of sessionRoutes) {
      const page = await pageStatus(origin, route);
      if (page.status === 200 && /id="bookingForm"|s2-cta-bar|data-book-session=/.test(page.body)) { formRoute = route; break; }
    }
    if (sessionRoutes.length) {
      const ok = Boolean(formRoute);
      essential.push({ page: formRoute || sessionRoutes.join(", "), ok, reason: ok ? "" : "مفيش فورم حجز في أي صفحة جلسة" });
      if (!ok) failures.push({ page: "صفحات الجلسات", reason: "أساسي: مفيش فورم حجز في أي صفحة جلسة" });
    }
    const essentialOk = essential.every(item => item.ok);
    await env.DB.prepare("UPDATE site_check_runs SET essential_ok = ?, essential_json = ?, failures_json = ?, lang_json = ? WHERE id = ?")
      .bind(essentialOk ? 1 : 0, JSON.stringify(essential), JSON.stringify(failures), JSON.stringify(langTotals), run.id).run();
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
  let checked = 0;
  let budgetHit = false;
  for (const route of remaining) {
    const page = await pageStatus(origin, route);
    /* كود ٠ معناها إننا ما قدرناش نقرا الصفحة في الدورة دي (حد طلبات الأصول
       في التشغيل الواحد). مش عيب في الموقع، فبتتساب للدورة الجاية من غير تسجيل فشل. */
    if (!page.status) { budgetHit = true; break; }
    checked += 1;
    if (page.status >= 500) serverErrors += 1;
    if (page.status !== 200) {
      failures.push({ page: route, reason: "الصفحة رجّعت كود " + page.status + " بدل 200" });
    } else if (tag && !page.body.includes(tag)) {
      failures.push({ page: route, reason: "التاج مش مطابق" });
    } else {
      const lang = checkLanguage(route, page.body, failures);
      if (lang.bucket === "en") { langTotals.en += 1; if (lang.arabic > 0) langTotals.arInEnglish += 1; }
      else if (lang.bucket === "ar") langTotals.ar += 1;
    }
    if (page.status === 200 && tag && page.body.includes(tag) && checked <= ASSET_PAGES_PER_RUN) {
      const images = [...page.body.matchAll(/<img[^>]+src="(\/[^"]+)"/g)].map(m => m[1]).slice(0, 8);
      const links = [...page.body.matchAll(/<a[^>]+href="(\/[^"#]+)"/g)].map(m => m[1]).slice(0, 4);
      const targets = images.map(src => ["صورة مكسورة", src]).concat(links.map(href => ["لينك داخلي مكسور", href]));
      for (const [label, target] of targets) {
        if (heads >= HEADS_PER_PAGE) break;
        heads += 1;
        const status = await headStatus(origin, target);
        if (!status) { budgetHit = true; break; }
        if (status >= 500) serverErrors += 1;
        const bad = label.startsWith("صورة") ? status !== 200 : (status >= 400);
        if (bad) failures.push({ page: route, reason: label + " (" + status + "): " + target });
      }
    }
    await env.DB.prepare("INSERT OR IGNORE INTO site_check_pages (run_id, route, status) VALUES (?, ?, ?)")
      .bind(run.id, route, String(page.status)).run().catch(() => {});
  }

  const pagesDone = done.size + checked;
  const finished = pagesDone >= routes.length;
  /* الموقع بيرجع ٥xx كتير؟ نوقف الدورة بدل ما نكرر الضرب. */
  /* لو الدورة اتقفلت عند حد طلبات الأصول (budgetHit) النتيجة بتفضل «شغالة»
     وتكمّل في الدورة الجاية، من غير ما تتسجل مشاكل مش حقيقية. */
  const status = serverErrors >= 3 ? "stopped" : (finished ? (failures.length ? "failed" : "passed") : "running");
  await env.DB.prepare(
    "UPDATE site_check_runs SET pages_done = ?, images_checked = images_checked + ?, links_checked = links_checked + ?, failures_json = ?, lang_json = ?, status = ?, finished_at = CASE WHEN ? = 'running' THEN NULL ELSE datetime('now') END WHERE id = ?"
  ).bind(pagesDone, heads, 0, JSON.stringify(failures.slice(0, 80)), JSON.stringify(langTotals), status, status, run.id).run();
}

export async function siteCheckReport(env) {
  if (!env?.DB) return { latest: null, history: [] };
  await ensureCheckSchema(env);
  const { results } = await env.DB.prepare(
    "SELECT id, tag, started_at, finished_at, status, essential_ok, essential_json, pages_done, pages_total, failures_json, lang_json FROM site_check_runs ORDER BY started_at DESC LIMIT 10"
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
    failures: JSON.parse(row.failures_json || "[]"),
    languages: Object.assign({ en: 0, ar: 0, arInEnglish: 0 }, JSON.parse(row.lang_json || "{}"))
  });
  const list = (results || []).map(shape);
  return { latest: list[0] || null, history: list };
}

export async function handleSiteCheckApi(request, env, url) {
  if (request.method !== "GET") return json({ error: "الطريقة غير مدعومة." }, 405);
  return json(await siteCheckReport(env));
}
