// تقييم الكروت: نجمة من ١ لـ٥ وقلب للمفضلة، بيتحفظ في قاعدة الموقع نفسها (D1).
// مفيش حسابات على الموقع، فالصوت مربوط بجهاز: المتصفح بيولّد معرّف عشوائي بيقعد في
// localStorage، والسيرفر بيحفظ صف واحد لكل (كارت + جهاز) وبيحدّثه لو صاحبه غيّر رأيه -
// يعني نفس الموبايل يقدر يعدّل تقييمه ومش يقدر يزوّد صوت تاني.
import { json } from "./http.js";

const KEY_RE = /^[sp]:[A-Za-z0-9._-]{1,60}$/;
const DEVICE_RE = /^[A-Za-z0-9_-]{8,64}$/;
const DAY_LIMIT = 200; // أقصى عدد تصويتات من نفس الجهاز في اليوم
const MAX_KEYS = 400;

let schemaReady = false;

export async function ensureRatingsSchema(env) {
  if (schemaReady || !env?.DB) return;
  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS card_votes (
        card_key TEXT NOT NULL,
        device TEXT NOT NULL,
        stars INTEGER,
        heart INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (card_key, device)
      )
    `),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS card_votes_card ON card_votes (card_key)"),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS rating_writes (
        device TEXT NOT NULL,
        day TEXT NOT NULL,
        n INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (device, day)
      )
    `)
  ]);
  schemaReady = true;
}

const TOTALS = `SELECT card_key,
  SUM(COALESCE(stars, 0)) AS sum_stars,
  SUM(CASE WHEN stars IS NULL THEN 0 ELSE 1 END) AS n_stars,
  SUM(heart) AS hearts
  FROM card_votes`;

function pack(row) {
  return {
    s: Number(row?.sum_stars || 0),
    n: Number(row?.n_stars || 0),
    h: Number(row?.hearts || 0)
  };
}

async function readTotals(env, keys) {
  if (Array.isArray(keys) && keys.length) {
    const marks = keys.map(() => "?").join(",");
    const rows = await env.DB.prepare(`${TOTALS} WHERE card_key IN (${marks}) GROUP BY card_key`)
      .bind(...keys)
      .all();
    const items = {};
    (rows.results || []).forEach(row => { items[row.card_key] = pack(row); });
    return items;
  }
  const rows = await env.DB.prepare(`${TOTALS} GROUP BY card_key`).all();
  const items = {};
  (rows.results || []).forEach(row => { items[row.card_key] = pack(row); });
  return items;
}

async function readMine(env, device, keys) {
  if (!device) return {};
  const mine = {};
  if (Array.isArray(keys) && keys.length) {
    const marks = keys.map(() => "?").join(",");
    const rows = await env.DB.prepare(
      `SELECT card_key, stars, heart FROM card_votes WHERE device = ? AND card_key IN (${marks})`
    ).bind(device, ...keys).all();
    (rows.results || []).forEach(row => { mine[row.card_key] = { stars: row.stars ?? null, heart: Number(row.heart || 0) }; });
    return mine;
  }
  const rows = await env.DB.prepare(
    "SELECT card_key, stars, heart FROM card_votes WHERE device = ? LIMIT 2000"
  ).bind(device).all();
  (rows.results || []).forEach(row => { mine[row.card_key] = { stars: row.stars ?? null, heart: Number(row.heart || 0) }; });
  return mine;
}

function sameHost(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function handleRatingsApi(request, env) {
  if (!env?.DB) return json({ ok: false, error: "التقييم غير متاح الآن." }, 503);
  const url = new URL(request.url);
  const deviceHeader = String(request.headers.get("x-amk-device") || "");
  const device = DEVICE_RE.test(deviceHeader) ? deviceHeader : "";

  try {
    await ensureRatingsSchema(env);
  } catch {
    return json({ ok: false, error: "التقييم غير متاح الآن." }, 503);
  }

  if (request.method === "GET") {
    const raw = String(url.searchParams.get("keys") || "");
    const keys = raw.split(",").map(k => k.trim()).filter(k => KEY_RE.test(k)).slice(0, MAX_KEYS);
    const items = await readTotals(env, keys);
    const mine = await readMine(env, device, keys);
    return json({ ok: true, items, mine });
  }

  if (request.method !== "POST") return json({ ok: false, error: "الطريقة غير مدعومة." }, 405);
  if (!sameHost(request)) return json({ ok: false, error: "طلب غير مسموح." }, 403);
  if (!device) return json({ ok: false, error: "الجهاز غير معروف." }, 400);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "بيانات الطلب غير صحيحة." }, 400);
  }
  const key = String(body?.key || "");
  if (!KEY_RE.test(key)) return json({ ok: false, error: "كارت غير معروف." }, 400);

  const hasStars = body?.stars !== undefined && body?.stars !== null;
  const hasHeart = body?.heart !== undefined && body?.heart !== null;
  if (!hasStars && !hasHeart) return json({ ok: false, error: "مفيش تقييم في الطلب." }, 400);

  let stars = null;
  if (hasStars) {
    stars = Number(body.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return json({ ok: false, error: "النجوم من ١ لـ٥." }, 400);
    }
  }
  const heart = hasHeart ? (body.heart ? 1 : 0) : 0;

  // حد يومي لكل جهاز: INSERT مشروط، ولو النتيجة صفر يبقى عدّى الحد.
  const gate = await env.DB.prepare(`
    INSERT INTO rating_writes (device, day, n) VALUES (?, date('now'), 1)
    ON CONFLICT(device, day) DO UPDATE SET n = n + 1 WHERE n < ${DAY_LIMIT}
  `).bind(device).run();
  if ((gate.meta?.changes || 0) !== 1) {
    return json({ ok: false, error: "محاولات كثيرة النهاردة. جرّب بكرة." }, 429);
  }

  await env.DB.prepare(`
    INSERT INTO card_votes (card_key, device, stars, heart, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(card_key, device) DO UPDATE SET
      stars = CASE WHEN ? THEN excluded.stars ELSE card_votes.stars END,
      heart = CASE WHEN ? THEN excluded.heart ELSE card_votes.heart END,
      updated_at = datetime('now')
  `).bind(key, device, stars, heart, hasStars ? 1 : 0, hasHeart ? 1 : 0).run();

  const totals = await readTotals(env, [key]);
  const mine = await readMine(env, device, [key]);

  // تنظيف بسيط للعداد اليومي مش شرط ينجح.
  try {
    await env.DB.prepare("DELETE FROM rating_writes WHERE day < date('now', '-2 days')").run();
  } catch {}

  return json({ ok: true, key, item: totals[key] || { s: 0, n: 0, h: 0 }, mine: mine[key] || { stars: null, heart: 0 } });
}
