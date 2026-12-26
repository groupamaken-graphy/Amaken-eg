// الفواصل الجاية من التقويم (حجوزات الواتساب وغيرها) بتتخزن هنا، والموقع بيخصمها
// من المواعيد المتاحة زي حجوزات الموقع بالظبط. المزامنة هي اللي بتكتبها.
import { PHOTOGRAPHER_KEYS, PLACES } from "./booking-map.js";
import { json } from "./http.js";

let ready = false;

export async function ensureBlocksSchema(env) {
  if (ready) return;
  try {
    await env.DB.prepare("SELECT 1 FROM calendar_sync LIMIT 1").first();
    ready = true;
    return;
  } catch {}
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS calendar_blocks (
      id TEXT PRIMARY KEY,
      photographer_key TEXT NOT NULL DEFAULT '',
      place_id TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      start_min INTEGER NOT NULL,
      end_min INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT 'calendar',
      event_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_calendar_blocks_date ON calendar_blocks (date)").run();
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS calendar_sync (
      id TEXT PRIMARY KEY,
      at TEXT NOT NULL DEFAULT (datetime('now')),
      blocks INTEGER NOT NULL DEFAULT 0,
      from_date TEXT NOT NULL DEFAULT '',
      to_date TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT ''
    )
  `).run();
  ready = true;
}

export async function loadBlocks(env, date) {
  await ensureBlocksSchema(env);
  const { results } = await env.DB.prepare(
    "SELECT photographer_key, place_id, date, start_min, end_min, source, event_id, summary FROM calendar_blocks WHERE date = ?"
  ).bind(date).all();
  return results || [];
}

export async function syncState(env) {
  await ensureBlocksSchema(env);
  const row = await env.DB.prepare("SELECT at, blocks, from_date, to_date, note FROM calendar_sync ORDER BY at DESC LIMIT 1").first();
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM calendar_blocks").first();
  return {
    at: row ? row.at : "",
    blocks: count ? Number(count.n) || 0 : 0,
    from: row ? row.from_date : "",
    to: row ? row.to_date : "",
    note: row ? row.note : ""
  };
}

/* رقم الحدث في جوجل بييجي مرتين: مرة كامل بـ@google.com ومرة من غير اللاحقة.
   اللي بيبعته المُزامِن هو الأساس من غير اللاحقة، واللي في جدول الحجوزات فيه اللاحقة،
   فالمقارنة الحرفية بتفشل والصورة تبان زي بعض. بنقارن بالأساس في الحالتين. */
const blockEventKey = value => String(value || "").trim().replace(/@google\.com$/i, "");
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
const minutes = value => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 24 * 60 ? n : null;
};

export async function handleBlocksApi(request, env, { validSession, sameOrigin }) {
  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureBlocksSchema(env);

  const url = new URL(request.url);

  if (url.pathname === "/api/admin/calendar-blocks/state") {
    if (request.method === "GET") return json({ state: await syncState(env) });
    if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const at = typeof body.at === "string" && body.at.trim() ? body.at.trim().slice(0, 40) : new Date().toISOString();
    const id = "csy-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    await env.DB.prepare(
      "INSERT INTO calendar_sync (id, at, blocks, from_date, to_date, note) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, at, Number(body.blocks) || 0, String(body.from || "").slice(0, 10), String(body.to || "").slice(0, 10), String(body.note || "").slice(0, 200)).run();
    return json({ ok: true, state: await syncState(env) });
  }

  if (url.pathname === "/api/admin/calendar-blocks/replace") {
    if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
    const from = String(body.from || "");
    const to = String(body.to || "");
    if (!validDate(from) || !validDate(to) || to < from) return json({ error: "المدى غير صحيح." }, 400);
    const list = Array.isArray(body.blocks) ? body.blocks : [];
    if (list.length > 2000) return json({ error: "عدد الفواصل كبير." }, 400);
    const rows = [];
    for (const item of list) {
      const date = String(item.date || "");
      const start = minutes(item.start);
      const end = minutes(item.end);
      if (!validDate(date) || date < from || date > to || start === null || end === null || end <= start) continue;
      rows.push({
        date,
        start,
        end,
        photographer: String(item.photographer || "").slice(0, 60),
        place: String(item.place || "").slice(0, 60),
        source: String(item.source || "calendar").slice(0, 30),
        event_id: String(item.eventId || "").slice(0, 120),
        summary: String(item.summary || "").slice(0, 160)
      });
    }
    /* الحجز اللي الموقع نفسه عمله مش بلوك تقويم.
       الموقع بيقفل الميعاد من جدول الحجوزات وبالمصور صاحبه؛ لو الحدث ده دخل هنا
       بقى بلوك عام من غير مكان ومن غير مصور، وبيقفل الميعاد على كل المصورين.
       فبنسقط أي حدث شايل تاج الحجز أو رقم حدثه مسجّل في جدول الحجوزات. */
    const eventIds = [...new Set(rows.map(row => row.event_id).filter(Boolean))];
    const ownEvents = new Set();
    if (eventIds.length) {
      /* كل الأرقام بتتفحص، مش أول ٢٠٠ بس: لو الفحص اتقطع عند رقم، الحدث اللي بعده
         بيتحسب مش حجز ويتكتب بلوك عام — وده بالظبط العيب اللي بنصلحه.
         وبنقسّم لمجموعات ٩٠ لأن الاستعلام الواحد في D1 بياخد عدد باراميترات محدود.
         ولو الفحص نفسه وقع، بنرفض الطلب كله من غير ما نكتب أو نمسح حاجة:
         فشل مقفول، لأن بلوك غلط بيقفل الميعاد على كل المصورين في صمت. */
      try {
        for (let i = 0; i < eventIds.length; i += 90) {
          const chunk = eventIds.slice(i, i + 90);
          const marks = chunk.map(() => "?").join(",");
          const { results } = await env.DB.prepare(
            "SELECT google_event_id FROM bookings WHERE google_event_id IN (" + marks + ")"
          ).bind(...chunk).all();
          for (const row of results || []) if (row.google_event_id) ownEvents.add(blockEventKey(row.google_event_id));
        }
      } catch (error) {
        return json({
          ok: false,
          error: "تعذّر التحقق من الحجوزات، فما اتكتبش ولا اتمسح أي فاصل.",
          checked: 0,
          failed: "bookings_lookup"
        }, 503);
      }
    }
    // المعيار الوحيد: رقم الحدث. هو اللي الحجز بيسجّله وهو اللي المُزامِن بيبعته،
    // ومش بيتغيّر لو العنوان أو الوصف اتعدّلوا.
    const kept = [];
    let skippedBookings = 0;
    for (const row of rows) {
      if (row.event_id && ownEvents.has(blockEventKey(row.event_id))) {
        skippedBookings++;
        continue;
      }
      kept.push(row);
    }

    /* الإغلاق اليدوي من اللوحة مش بلوك تقويم: المزامنة بتمسح النطاق وبتكتبه من جوجل،
       فلو مسحناه بقى الإغلاق بيختفي في أول مزامنة. بنسيب اليدوي في مكانه. */
    await env.DB.prepare("DELETE FROM calendar_blocks WHERE date >= ? AND date <= ? AND source <> 'manual'").bind(from, to).run();
    for (const row of kept) {
      const id = "blk-" + crypto.randomUUID().replace(/-/g, "").slice(0, 22);
      await env.DB.prepare(
        "INSERT INTO calendar_blocks (id, photographer_key, place_id, date, start_min, end_min, source, event_id, summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(id, row.photographer, row.place, row.date, row.start, row.end, row.source, row.event_id, row.summary).run();
    }
    return json({ ok: true, from, to, written: kept.length, skipped: list.length - rows.length, skippedBookings, checked: eventIds.length, state: await syncState(env) });
  }

  /* إغلاق يوم أو فترة من اللوحة: المكان مقفول أو المصور مسافر، بدل إلغاء المواعيد واحدة واحدة. */
  if (url.pathname === "/api/admin/calendar-blocks/manual") {
    if (request.method === "POST") {
      if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
      let body = {};
      try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
      const date = String(body.date || "");
      const start = minutes(body.start);
      const end = minutes(body.end);
      const place = String(body.placeId || "").slice(0, 60);
      const photographer = String(body.photographerKey || "").slice(0, 60);
      if (!validDate(date)) return json({ error: "اختار اليوم." }, 400);
      if (start === null || end === null || end <= start) return json({ error: "الوقت غير صحيح: النهاية لازم تكون بعد البداية." }, 400);
      if (!place && !photographer) return json({ error: "اختار المكان أو المصور." }, 400);
      const note = String(body.note || "").slice(0, 120);
      const id = "blk-manual-" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
      await env.DB.prepare(
        "INSERT INTO calendar_blocks (id, photographer_key, place_id, date, start_min, end_min, source, event_id, summary) VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?)"
      ).bind(id, photographer, place, date, start, end, id, note || "مقفول من اللوحة").run();
      const booked = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM bookings WHERE date = ? AND (status = 'confirmed' OR (status = 'pending' AND expires_at > datetime('now')))"
      ).bind(date).first().catch(() => ({ n: 0 }));
      return json({ ok: true, block: { id, date, start, end, place, photographer, note }, bookings: Number(booked?.n || 0) });
    }
    if (request.method === "DELETE") {
      if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
      const id = String(url.searchParams.get("id") || "");
      if (!id) return json({ error: "الإغلاق غير معروف." }, 400);
      const result = await env.DB.prepare("DELETE FROM calendar_blocks WHERE id = ? AND source = 'manual'").bind(id).run();
      return json({ ok: true, deleted: result.meta ? result.meta.changes || 0 : 0 });
    }
    if (request.method === "GET") {
      const from = String(url.searchParams.get("from") || "");
      const { results } = await env.DB.prepare(
        "SELECT id, photographer_key, place_id, date, start_min, end_min, summary FROM calendar_blocks WHERE source = 'manual' AND date >= ? ORDER BY date, start_min LIMIT 60"
      ).bind(validDate(from) ? from : "2000-01-01").all();
      /* اللوحة محتاجة الاختيارات: الأماكن بأرقامها والمصورين بمفاتيحهم. */
      return json({
        blocks: results || [],
        places: PLACES.map(place => ({ id: place.id, name: place.name })),
        photographers: Object.entries(PHOTOGRAPHER_KEYS).map(([name, key]) => ({ name, key }))
      });
    }
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }

  if (url.pathname === "/api/admin/calendar-blocks") {
    if (request.method === "GET") {
      const date = String(url.searchParams.get("date") || "");
      const state = await syncState(env);
      if (!validDate(date)) return json({ state });
      const { results } = await env.DB.prepare(
        "SELECT photographer_key, place_id, date, start_min, end_min, source, event_id, summary FROM calendar_blocks WHERE date = ? ORDER BY start_min"
      ).bind(date).all();
      return json({ state, date, blocks: results || [] });
    }
    if (request.method === "DELETE") {
      if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
      const from = String(url.searchParams.get("from") || "");
      const to = String(url.searchParams.get("to") || "");
      if (!validDate(from) || !validDate(to) || to < from) return json({ error: "المدى غير صحيح." }, 400);
      const result = await env.DB.prepare("DELETE FROM calendar_blocks WHERE date >= ? AND date <= ?").bind(from, to).run();
      return json({ ok: true, from, to, deleted: result.meta ? result.meta.changes || 0 : 0, state: await syncState(env) });
    }
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }

  return json({ error: "غير موجود." }, 404);
}
