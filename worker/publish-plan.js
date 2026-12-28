// خطة النشر: قايمة واحدة بترتيبها، وكل بند فيه علامة «بينزل الأسبوع ده».
// الصفحة العامة /publish-plan/ بتقراها من غير تسجيل دخول، واللوحة بتعدّلها.
// مفيش تواريخ بتتخزن ولا بتظهر: الترتيب هو اللي بيقول اللي جاي.

import { json } from "./http.js";

let ready = false;

export async function ensurePlanSchema(env) {
  if (ready) return;
  try {
    await env.DB.prepare("SELECT 1 FROM publish_queue LIMIT 1").first();
    ready = true;
    return;
  } catch {}
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS publish_queue (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      this_week INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1,
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_publish_queue_pos ON publish_queue (position)").run().catch(() => {});
  ready = true;
}

const clean = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const newId = () => "pq-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20);

const rowToItem = row => ({
  id: String(row.id || ""),
  title: String(row.title || ""),
  note: String(row.note || ""),
  thisWeek: Number(row.this_week) === 1,
  visible: Number(row.visible) === 1,
  position: Number(row.position) || 0
});

async function allItems(env) {
  await ensurePlanSchema(env);
  const { results } = await env.DB.prepare(
    "SELECT id, title, note, this_week, visible, position FROM publish_queue ORDER BY position, created_at"
  ).all();
  return (results || []).map(rowToItem);
}

/* اللي بيظهر للناس: المخفي مش بيطلع، والبند الفاضي مش بيطلع. */
export async function publicPlan(env) {
  if (!env?.DB) return { week: [], next: [], queue: [], settings: DEFAULT_SETTINGS };
  const rows = (await allItems(env)).filter(item => item.visible && item.title);
  const strip = item => ({ id: item.id, title: item.title, note: item.note });
  const settings = await planSettings(env);
  const queue = await submissionQueue(env, settings);
  return {
    week: rows.filter(item => item.thisWeek).map(strip),
    next: rows.filter(item => !item.thisWeek).map(strip),
    queue,
    settings
  };
}

async function reorder(env, ids) {
  const statements = ids.map((id, index) =>
    env.DB.prepare("UPDATE publish_queue SET position = ?, updated_at = datetime('now') WHERE id = ?").bind(index, id)
  );
  if (statements.length) await env.DB.batch(statements);
}

/* إعدادات الخط: كام جلسة بتنزل على الموقع في الأسبوع، وكام واحدة على الميديا،
   وامتى بدأ النشر على الميديا. أرقام بتتعدل من اللوحة، مش مكتوبة في الكود. */
const DEFAULT_SETTINGS = { sitePerWeek: 3, mediaPerWeek: 1, mediaStart: "2027-01-09" };

export async function planSettings(env) {
  await ensurePlanSchema(env);
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS plan_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')"
  ).run().catch(() => {});
  const { results } = await env.DB.prepare("SELECT key, value FROM plan_settings").all();
  const out = { ...DEFAULT_SETTINGS };
  for (const row of results || []) {
    const n = Number(row.value);
    if (row.key === "sitePerWeek" && Number.isFinite(n) && n > 0) out.sitePerWeek = Math.min(20, Math.round(n));
    else if (row.key === "mediaPerWeek" && Number.isFinite(n) && n > 0) out.mediaPerWeek = Math.min(20, Math.round(n));
    else if (row.key === "mediaStart" && /^\d{4}-\d{2}-\d{2}$/.test(String(row.value))) out.mediaStart = String(row.value);
  }
  return out;
}

export async function savePlanSettings(env, body) {
  const current = await planSettings(env);
  const next = { ...current };
  const site = Number(body?.sitePerWeek);
  const media = Number(body?.mediaPerWeek);
  if (Number.isFinite(site) && site > 0) next.sitePerWeek = Math.min(20, Math.round(site));
  if (Number.isFinite(media) && media > 0) next.mediaPerWeek = Math.min(20, Math.round(media));
  if (typeof body?.mediaStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.mediaStart)) next.mediaStart = body.mediaStart;
  for (const [key, value] of Object.entries(next)) {
    await env.DB.prepare(
      "INSERT INTO plan_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, String(value)).run();
  }
  return next;
}

/* القايمة الحقيقية: كل طلب مشاركة اتسجل في اللوحة، بالترتيب اللي وصل بيه.
   اللي اترفض مش بيدخل. الترتيب بالأسبقية في الإرسال، واللي بيشارك بيشوف دوره. */
export async function submissionQueue(env, settings) {
  const { results } = await env.DB.prepare(
    "SELECT id, kind, place_name, person_name, status, created_at FROM submissions " +
    "WHERE status IN ('pending','approved') ORDER BY created_at ASC, rowid ASC LIMIT 200"
  ).all().catch(() => ({ results: [] }));
  const rows = results || [];
  return rows.map((row, index) => {
    const position = index + 1;
    return {
      id: String(row.id || ""),
      place: String(row.place_name || ""),
      person: String(row.person_name || ""),
      kind: String(row.kind || ""),
      status: String(row.status || ""),
      submitted: String(row.created_at || ""),
      position,
      siteAfter: position - 1,
      mediaWeeks: Math.ceil(position / settings.mediaPerWeek)
    };
  });
}

export async function handlePublishPlanApi(request, env, { validSession, sameOrigin }) {
  if (!env?.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  const url = new URL(request.url);
  const path = url.pathname;

  /* القراءة العامة للصفحة: من غير تسجيل دخول. */
  if (path === "/api/plan") {
    if (request.method !== "GET") return json({ error: "الطريقة غير مدعومة." }, 405);
    return json(await publicPlan(env));
  }

  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);

  if (path === "/api/admin/plan-settings") {
    if (request.method === "GET") return json({ settings: await planSettings(env), queue: await submissionQueue(env, await planSettings(env)) });
    if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const settings = await savePlanSettings(env, body);
    return json({ ok: true, settings, queue: await submissionQueue(env, settings) });
  }

  if (path === "/api/admin/publish-queue") {
    if (request.method === "GET") return json({ items: await allItems(env) });
    if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const title = clean(body?.title, 60);
    if (title.length < 2) return json({ error: "اسم البند مطلوب (حرفين على الأقل)." }, 400);
    const note = clean(body?.note, 40);
    const thisWeek = body?.thisWeek ? 1 : 0;
    const max = await env.DB.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM publish_queue").first();
    const position = (Number(max?.m) || 0) + 1;
    const id = newId();
    await env.DB.prepare(
      "INSERT INTO publish_queue (id, title, note, this_week, visible, position) VALUES (?, ?, ?, ?, 1, ?)"
    ).bind(id, title, note, thisWeek, position).run();
    return json({ ok: true, items: await allItems(env) }, 201);
  }

  if (path === "/api/admin/publish-queue/order" && request.method === "PUT") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const ids = Array.isArray(body?.ids) ? body.ids.filter(id => typeof id === "string") : [];
    const current = (await allItems(env)).map(item => item.id);
    const complete = ids.length === current.length &&
      new Set(ids).size === current.length &&
      ids.every(id => current.includes(id));
    if (!complete) return json({ error: "ترتيب الخطة غير مكتمل. أعد تحميل الصفحة وحاول تاني." }, 400);
    await reorder(env, ids);
    return json({ ok: true, items: await allItems(env) });
  }

  const match = path.match(/^\/api\/admin\/publish-queue\/([A-Za-z0-9_-]{1,48})$/);
  if (match) {
    const id = match[1];
    const row = (await allItems(env)).find(item => item.id === id);
    if (!row) return json({ error: "البند غير موجود." }, 404);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);

    if (request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM publish_queue WHERE id = ?").bind(id).run();
      return json({ ok: true, deleted: id, items: await allItems(env) });
    }

    if (request.method === "PUT") {
      let body = {};
      try { body = await request.json(); } catch {}
      const title = body?.title === undefined ? row.title : clean(body.title, 60);
      if (title.length < 2) return json({ error: "اسم البند مطلوب (حرفين على الأقل)." }, 400);
      const note = body?.note === undefined ? row.note : clean(body.note, 40);
      const thisWeek = body?.thisWeek === undefined ? (row.thisWeek ? 1 : 0) : (body.thisWeek ? 1 : 0);
      const visible = body?.visible === undefined ? (row.visible ? 1 : 0) : (body.visible ? 1 : 0);
      await env.DB.prepare(
        "UPDATE publish_queue SET title = ?, note = ?, this_week = ?, visible = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(title, note, thisWeek, visible, id).run();
      return json({ ok: true, items: await allItems(env) });
    }

    return json({ error: "الطريقة غير مدعومة." }, 405);
  }

  return json({ error: "المسار غير معروف." }, 404);
}
