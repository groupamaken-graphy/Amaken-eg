// First-party analytics: counts page views and the clicks that matter (booking,
// WhatsApp, share) in the site's own D1 database. No cookies, no IP addresses,
// no third-party script and no paid service. Bots and link-preview fetchers are
// ignored so the numbers reflect people.
import { SEO } from "./seo-data.js";
import { PLACES, SESSION_BOOKING } from "./booking-map.js";

let schemaReady = false;
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python-requests|axios|scrapy/i;
const EVENT_LABELS = {
  book: "ضغطات «احجز الجلسة»",
  whatsapp: "ضغطات واتساب",
  share: "ضغطات المشاركة",
  call: "ضغطات الاتصال",
  book_open: "فتح فورم الحجز",
  book_slot: "اختيار ميعاد في الفورم",
  book_try: "محاولات تأكيد الحجز"
};

const today = () => new Date().toISOString().slice(0, 10);

export async function ensureStatsSchema(env) {
  if (schemaReady || !env?.DB) return;
  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS page_views (
        day TEXT NOT NULL,
        path TEXT NOT NULL,
        n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, path)
      )
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS site_events (
        day TEXT NOT NULL,
        name TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, name, detail)
      )
    `)
  ]);
  schemaReady = true;
}

function runLater(job, ctx) {
  if (ctx?.waitUntil) ctx.waitUntil(job);
  else job.catch(() => {});
  return job;
}

export function recordView(env, request, path, ctx) {
  if (!env?.DB || !path || path.startsWith("/admin")) return;
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT.test(ua)) return;
  const job = ensureStatsSchema(env)
    .then(() => env.DB.prepare(
      "INSERT INTO page_views (day, path, n) VALUES (?, ?, 1) ON CONFLICT(day, path) DO UPDATE SET n = n + 1"
    ).bind(today(), path).run())
    .catch(() => {});
  runLater(job, ctx);
}

export function recordEvent(env, name, detail, ctx) {
  if (!env?.DB) return;
  const job = ensureStatsSchema(env)
    .then(() => env.DB.prepare(
      "INSERT INTO site_events (day, name, detail, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, name, detail) DO UPDATE SET n = n + 1"
    ).bind(today(), name, detail || "").run())
    .catch(() => {});
  runLater(job, ctx);
}

const labelFor = path => {
  const route = SEO.routes[path];
  if (!route) return path;
  return route.title.replace(/\s*\|\s*Amaken$/, "").replace(/\s*—\s*Amaken$/, "");
};

export async function statsSummary(env, days) {
  await ensureStatsSchema(env);
  const span = Math.min(365, Math.max(1, Number(days) || 30));
  const since = new Date(Date.now() - (span - 1) * 86400000).toISOString().slice(0, 10);

  const [series, pages, events, totalRow, todayRow] = await Promise.all([
    env.DB.prepare("SELECT day, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY day ORDER BY day").bind(since).all(),
    env.DB.prepare("SELECT path, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY path ORDER BY n DESC LIMIT 30").bind(since).all(),
    env.DB.prepare("SELECT name, detail, SUM(n) AS n FROM site_events WHERE day >= ? GROUP BY name, detail ORDER BY n DESC LIMIT 30").bind(since).all(),
    env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM page_views WHERE day >= ?").bind(since).first(),
    env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM page_views WHERE day = ?").bind(today()).first()
  ]);

  /* عدّاد الحجز لكل مكان ولكل مصور: حجوزات حقيقية من جدول bookings،
     وكليكات زرار الحجز من site_events (detail = رقم الجلسة أو المكان). */
  const [byPlaceRows, byShooterRows, bookClicks, sessionRows] = await Promise.all([
    env.DB.prepare("SELECT place, COUNT(*) AS n FROM bookings WHERE date(created_at) >= ? GROUP BY place ORDER BY n DESC LIMIT 40").bind(since).all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT photographer_name AS who, COUNT(*) AS n FROM bookings WHERE date(created_at) >= ? GROUP BY photographer_name ORDER BY n DESC LIMIT 40").bind(since).all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT detail, SUM(n) AS n FROM site_events WHERE day >= ? AND name = 'book' GROUP BY detail").bind(since).all().catch(() => ({ results: [] })),
    env.DB.prepare("SELECT id, place_id, photographer FROM site_sessions").all().catch(() => ({ results: [] }))
  ]);
  /* أسماء المكان والمصور بتيجي من كتالوج الحجز نفسه (نفس اللي الموقع بيستخدمه)،
     والجدول بيكمّله لو فيه صفوف — عشان اللوحة تعرض أسماء مش أرقام جلسات. */
  const placeNames = new Map(PLACES.map(place => [String(place.id), String(place.name || "")]));
  const sessionMap = new Map();
  for (const [id, cfg] of Object.entries(SESSION_BOOKING)) {
    sessionMap.set(id, { place: String(cfg.place || ""), who: String(cfg.photographerName || "") });
  }
  for (const row of (sessionRows.results || [])) {
    const id = String(row.id || "");
    const known = sessionMap.get(id) || {};
    sessionMap.set(id, { place: String(row.place_id || known.place || ""), who: String(row.photographer || known.who || "") });
  }
  const placeLabel = key => placeNames.get(key) || key;
  const byPlace = new Map();
  const byShooter = new Map();
  const bump = (map, key, field, n) => {
    if (!key) return;
    const item = map.get(key) || { place: key, who: key, bookings: 0, clicks: 0 };
    item[field] += n;
    map.set(key, item);
  };
  for (const row of (byPlaceRows.results || [])) bump(byPlace, String(row.place || ""), "bookings", Number(row.n) || 0);
  for (const row of (byShooterRows.results || [])) bump(byShooter, String(row.who || ""), "bookings", Number(row.n) || 0);
  for (const row of (bookClicks.results || [])) {
    const detail = String(row.detail || "");
    const n = Number(row.n) || 0;
    if (!detail) continue;
    const session = sessionMap.get(detail);
    const place = session ? session.place : detail;
    const who = session ? session.who : "";
    bump(byPlace, place, "clicks", n);
    if (who) bump(byShooter, who, "clicks", n);
  }
  const finish = map => [...map.values()]
    .map(item => ({ place: item.place === item.who && !placeNames.has(item.place) ? item.place : placeLabel(item.place), who: item.who, bookings: item.bookings, clicks: item.clicks }))
    .sort((a, b) => (b.bookings - a.bookings) || (b.clicks - a.clicks))
    .slice(0, 20);

  return {
    days: span,
    since,
    bookingCounters: { places: finish(byPlace), photographers: finish(byShooter) },
    total: Number(totalRow?.n) || 0,
    today: Number(todayRow?.n) || 0,
    series: (series.results || []).map(row => ({ day: row.day, n: Number(row.n) || 0 })),
    pages: (pages.results || []).map(row => ({ path: row.path, label: labelFor(row.path), n: Number(row.n) || 0 })),
    events: (events.results || []).map(row => {
      const detail = String(row.detail || "");
      const session = sessionMap.get(detail);
      return {
        name: row.name,
        detail,
        /* تفاصيل الحدث بتتعرض باسم المكان أو المصور، مش برقم الجلسة */
        detailLabel: session ? (placeLabel(session.place) || detail) : (placeNames.get(detail) || detail),
        label: EVENT_LABELS[row.name] || row.name,
        n: Number(row.n) || 0
      };
    })
  };
}
