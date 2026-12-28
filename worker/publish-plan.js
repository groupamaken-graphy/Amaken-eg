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
  if (!env?.DB) return { week: [], next: [] };
  const rows = (await allItems(env)).filter(item => item.visible && item.title);
  const strip = item => ({ id: item.id, title: item.title, note: item.note });
  return {
    week: rows.filter(item => item.thisWeek).map(strip),
    next: rows.filter(item => !item.thisWeek).map(strip)
  };
}

async function reorder(env, ids) {
  const statements = ids.map((id, index) =>
    env.DB.prepare("UPDATE publish_queue SET position = ?, updated_at = datetime('now') WHERE id = ?").bind(index, id)
  );
  if (statements.length) await env.DB.batch(statements);
}

export async function handlePublishPlanApi(request, env, { validSession, sameOrigin }) {
  if (!env?.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  const url = new URL(request.url);
  const path = url.pathname;

  /* القراءة العامة للصفحة: من غير تسجيل دخول. */
  if (path === "/api/publish-queue") {
    if (request.method !== "GET") return json({ error: "الطريقة غير مدعومة." }, 405);
    return json(await publicPlan(env));
  }

  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);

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
