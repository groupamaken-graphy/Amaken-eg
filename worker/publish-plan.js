// خطة النشر: قايمة واحدة بترتيبها، وكل بند فيه علامة «بينزل الأسبوع ده».
// الصفحة العامة /publish-plan/ بتقراها من غير تسجيل دخول، واللوحة بتعدّلها.
// مفيش تواريخ بتتخزن ولا بتظهر: الترتيب هو اللي بيقول اللي جاي.

import { json } from "./http.js";

let ready = false;

export async function ensurePlanSchema(env) {
  if (ready) return;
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
  /* مجموعات النشر: الموقع والميديا، وأي مجموعة تانية تتضاف من اللوحة من غير كود. */
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS publish_groups (
      key TEXT PRIMARY KEY,
      label TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run().catch(() => {});
  for (const [key, label, position] of [["site", "منشورات الموقع", 0], ["media", "منشورات الميديا", 1]]) {
    await env.DB.prepare("INSERT OR IGNORE INTO publish_groups (key, label, position) VALUES (?, ?, ?)").bind(key, label, position).run().catch(() => {});
  }
  await env.DB.prepare("ALTER TABLE publish_queue ADD COLUMN group_key TEXT NOT NULL DEFAULT 'site'").run().catch(() => {});
  await env.DB.prepare("ALTER TABLE publish_queue ADD COLUMN published INTEGER NOT NULL DEFAULT 0").run().catch(() => {});
  await env.DB.prepare("ALTER TABLE publish_queue ADD COLUMN due_date TEXT NOT NULL DEFAULT ''").run().catch(() => {});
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
  published: Number(row.published) === 1,
  groupKey: String(row.group_key || "site"),
  due: String(row.due_date || ""),
  position: Number(row.position) || 0
});

export async function allGroups(env) {
  await ensurePlanSchema(env);
  const { results } = await env.DB.prepare("SELECT key, label, position FROM publish_groups ORDER BY position, created_at").all();
  return (results || []).map(row => ({ key: String(row.key), label: String(row.label || row.key), position: Number(row.position) || 0 }));
}

async function allItems(env) {
  await ensurePlanSchema(env);
  const { results } = await env.DB.prepare(
    "SELECT id, title, note, this_week, visible, published, group_key, position, due_date FROM publish_queue ORDER BY position, created_at"
  ).all();
  return (results || []).map(rowToItem);
}

/* إيقاع النشر: الأيام اللي بتنزل فيها كل قناة، عشان أي حد يبعت طلب يعرف دوره. */
export function planRhythm(settings) {
  const base = siteBase(settings);
  const mediaStart = parseDay(settings.mediaStart) || base;
  const siteDays = [];
  for (let i = 0; i < Math.min(7, Math.max(1, settings.sitePerWeek)); i += 1) {
    const day = AR_DAYS[slotDay(base, settings.sitePerWeek, i).getUTCDay()];
    if (!siteDays.includes(day)) siteDays.push(day);
  }
  return {
    site: { perWeek: settings.sitePerWeek, days: siteDays, startLabel: dayLabel(base), startIso: isoDay(base) },
    media: {
      perWeek: settings.mediaPerWeek,
      day: AR_DAYS[mediaStart.getUTCDay()],
      startLabel: dayLabel(mediaStart),
      startIso: isoDay(mediaStart),
      channels: mediaChannelList(settings).map(c => c.label)
    }
  };
}

/* اللي بيظهر للناس: المخفي مش بيطلع، والبند الفاضي مش بيطلع. */
export async function publicPlan(env) {
  if (!env?.DB) return { week: [], next: [], queue: [], settings: DEFAULT_SETTINGS };
  const rows = (await allItems(env)).filter(item => item.visible && item.title);
  const settings = await planSettings(env);
  const groups = await allGroups(env);
  const groupLabel = key => (groups.find(group => group.key === key) || {}).label || (key === "media" ? "منشورات الميديا" : "منشورات الموقع");
  const base = siteBase(settings);
  const mediaStart = parseDay(settings.mediaStart) || base;
  /* الموعد تقديري لكل بند، محسوب من الإعدادات (كام في الأسبوع وبداية كل قناة).
     الترتيب هو الوعد، والتاريخ تقدير بس. */
  const decorate = (item, indexInGroup) => {
    const isMedia = item.groupKey === "media";
    const perWeek = Math.max(1, isMedia ? settings.mediaPerWeek : settings.sitePerWeek);
    const start = isMedia ? mediaStart : base;
    const estimateDay = slotDay(start, perWeek, indexInGroup);
    return {
      id: item.id,
      title: item.title,
      note: item.note,
      group: item.groupKey,
      groupLabel: groupLabel(item.groupKey),
      thisWeek: item.thisWeek,
      estimate: item.thisWeek ? "الأسبوع ده" : "حوالي " + dayLabel(estimateDay),
      estimateIso: isoDay(estimateDay),
      channels: isMedia ? mediaChannelList(settings).map(c => c.label) : []
    };
  };
  const todayIso = isoDay(new Date());
  const live = rows.filter(item => !item.published && !(item.due && item.due < todayIso));
  const done = rows.filter(item => item.published || (item.due && item.due < todayIso));
  const countIn = key => live.filter(item => item.groupKey === key).length;
  const seen = { site: 0, media: 0 };
  const decorated = live.map(item => {
    const key = item.groupKey === "media" ? "media" : "site";
    const index = seen[key]++;
    return { ...decorate(item, index), groupCount: countIn(key) };
  });
  const queue = await submissionQueue(env, settings);
  const rhythm = planRhythm(settings);
  return {
    week: decorated.filter(item => item.thisWeek),
    next: decorated.filter(item => !item.thisWeek),
    done: done.map(item => ({ id: item.id, title: item.title, note: item.note, group: item.groupKey, groupLabel: groupLabel(item.groupKey), channels: item.groupKey === "media" ? mediaChannelList(settings).map(c => c.label) : [] })),
    queue,
    rhythm,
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
const DEFAULT_SETTINGS = { sitePerWeek: 3, mediaPerWeek: 1, mediaStart: "2027-01-09", siteStart: "", mediaPage: true, mediaGroup: true, mediaInstagram: true };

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
    else if (row.key === "siteStart" && (/^\d{4}-\d{2}-\d{2}$/.test(String(row.value)) || row.value === "")) out.siteStart = String(row.value);
    else if (row.key === "mediaPage") out.mediaPage = String(row.value) !== "0";
    else if (row.key === "mediaGroup") out.mediaGroup = String(row.value) !== "0";
    else if (row.key === "mediaInstagram") out.mediaInstagram = String(row.value) !== "0";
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
  if (typeof body?.siteStart === "string" && (/^\d{4}-\d{2}-\d{2}$/.test(body.siteStart) || body.siteStart === "")) next.siteStart = body.siteStart;
  for (const key of ["mediaPage", "mediaGroup", "mediaInstagram"]) {
    if (body?.[key] !== undefined) next[key] = Boolean(body[key]);
  }
  for (const [key, value] of Object.entries(next)) {
    await env.DB.prepare(
      "INSERT INTO plan_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, String(value)).run();
  }
  return next;
}

/* تواريخ التقدير: الأرقام بتتعدل من اللوحة، والتواريخ بتتحسب منها.
   التاريخ تقديري وبيمشي لو دخل حد قبل الدور — مفيش وعد بتاريخ ثابت. */
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const arDigits = value => String(value).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
const isoDay = date => date.toISOString().slice(0, 10);
const parseDay = text => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
};
const addWeeks = (date, weeks) => new Date(date.getTime() + weeks * 7 * 86400000);
const dayLabel = date => AR_DAYS[date.getUTCDay()] + " " + arDigits(date.getUTCDate()) + " " + AR_MONTHS[date.getUTCMonth()] + " " + arDigits(date.getUTCFullYear());
/* لو مفيش بداية محددة للموقع، بنحسب من الأحد اللي جاي. */
const siteBase = settings => {
  const fixed = parseDay(settings.siteStart);
  if (fixed) return fixed;
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const ahead = (7 - today.getUTCDay()) % 7;
  return new Date(today.getTime() + (ahead || 7) * 86400000);
};

/* موعد البند جوه الأسبوع: أول بند في أول يوم من بداية القناة، واللي بعده
   بيتوزّع على أيام الأسبوع (٣ في الأسبوع = الأحد والثلاثاء والخميس). */
const slotDay = (start, perWeek, index) => {
  const per = Math.max(1, Math.min(7, Number(perWeek) || 1));
  const week = Math.floor(index / per);
  const within = index % per;
  const gap = Math.max(1, Math.floor(7 / per));
  return new Date(addWeeks(start, week).getTime() + within * gap * 86400000);
};

/* أسماء قنوات الميديا اللي بتتنشر عليها المنشورات. */
const mediaChannelList = settings => [
  settings.mediaPage !== false ? { key: "page", label: "صفحة فيسبوك", short: "الصفحة" } : null,
  settings.mediaGroup !== false ? { key: "group", label: "جروب فيسبوك", short: "الجروب" } : null,
  settings.mediaInstagram !== false ? { key: "instagram", label: "إنستجرام", short: "إنستجرام" } : null
].filter(Boolean);
const joinAr = list => list.length > 1 ? list.slice(0, -1).join(" و") + " و" + list[list.length - 1] : (list[0] || "");

/* القايمة الحقيقية: كل طلب مشاركة اتسجل في اللوحة، بالترتيب اللي وصل بيه.
   اللي اترفض مش بيدخل. الترتيب بالأسبقية في الإرسال، واللي بيشارك بيشوف دوره. */
export async function submissionQueue(env, settings) {
  const { results } = await env.DB.prepare(
    "SELECT id, kind, place_name, person_name, status, created_at FROM submissions " +
    "WHERE status IN ('pending','approved') ORDER BY created_at ASC, rowid ASC LIMIT 200"
  ).all().catch(() => ({ results: [] }));
  const rows = results || [];
  const base = siteBase(settings);
  const mediaStart = parseDay(settings.mediaStart) || base;
  return rows.map((row, index) => {
    const position = index + 1;
    const ahead = position - 1;
    const siteDay = slotDay(base, settings.sitePerWeek, ahead);
    const mediaDay = slotDay(mediaStart, settings.mediaPerWeek, ahead);
    const mediaChannels = mediaChannelList(settings);
    const siteWeeks = Math.floor(ahead / Math.max(1, settings.sitePerWeek));
    const mediaWeeks = Math.floor(ahead / Math.max(1, settings.mediaPerWeek));
    return {
      id: String(row.id || ""),
      place: String(row.place_name || ""),
      person: String(row.person_name || ""),
      kind: String(row.kind || ""),
      status: String(row.status || ""),
      submitted: String(row.created_at || ""),
      position,
      siteAfter: ahead,
      siteWeeks,
      siteDate: isoDay(siteDay),
      siteLabel: dayLabel(siteDay),
      mediaWeeks,
      mediaDate: isoDay(mediaDay),
      mediaLabel: dayLabel(mediaDay),
      channels: { page: settings.mediaPage !== false, group: settings.mediaGroup !== false, instagram: settings.mediaInstagram !== false },
      mediaChannelsLabel: joinAr(mediaChannels.map(c => c.short)),
      channelList: mediaChannels.map(c => ({ key: c.key, label: c.label, short: c.short, date: isoDay(mediaDay), day: dayLabel(mediaDay) }))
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
    if (request.method === "GET") {
      const current = await planSettings(env);
      return json({ settings: current, rhythm: planRhythm(current), queue: await submissionQueue(env, current) });
    }
    if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const settings = await savePlanSettings(env, body);
    return json({ ok: true, settings, rhythm: planRhythm(settings), queue: await submissionQueue(env, settings) });
  }

  if (path === "/api/admin/publish-queue") {
    if (request.method === "GET") {
      /* اللوحة كمان بتشوف اليوم التقديري لكل بند، عشان تنفيذ الخطة يبقى واضح. */
      const settings = await planSettings(env);
      const items = await allItems(env);
      const base = siteBase(settings);
      const mediaStart = parseDay(settings.mediaStart) || base;
      const seen = { site: 0, media: 0 };
      const decorated = items.map(item => {
        const key = item.groupKey === "media" ? "media" : "site";
        const index = seen[key]++;
        const start = key === "media" ? mediaStart : base;
        const perWeek = Math.max(1, key === "media" ? settings.mediaPerWeek : settings.sitePerWeek);
        return {
          ...item,
          day: dayLabel(slotDay(start, perWeek, index)),
          channels: key === "media" ? mediaChannelList(settings).map(c => c.label) : []
        };
      });
      return json({ items: decorated, groups: await allGroups(env) });
    }
    if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const title = clean(body?.title, 60);
    if (title.length < 2) return json({ error: "اسم البند مطلوب (حرفين على الأقل)." }, 400);
    const note = clean(body?.note, 40);
    const thisWeek = body?.thisWeek ? 1 : 0;
    const groups = await allGroups(env);
    const groupKey = groups.some(g => g.key === String(body?.groupKey || "")) ? String(body.groupKey) : groups[0]?.key || "site";
    const max = await env.DB.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM publish_queue WHERE group_key = ?").bind(groupKey).first();
    const position = (Number(max?.m) || 0) + 1;
    const id = newId();
    const due = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.due || "")) ? String(body.due) : "";
    await env.DB.prepare(
      "INSERT INTO publish_queue (id, title, note, this_week, visible, position, group_key, due_date) VALUES (?, ?, ?, ?, 1, ?, ?, ?)"
    ).bind(id, title, note, thisWeek, position, groupKey, due).run();
    return json({ ok: true, items: await allItems(env), groups: await allGroups(env) }, 201);
  }

  if (path === "/api/admin/publish-queue/order" && request.method === "PUT") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const ids = Array.isArray(body?.ids) ? body.ids.filter(id => typeof id === "string") : [];
    const groupKey = typeof body?.groupKey === "string" && body.groupKey ? body.groupKey : "";
    const all = await allItems(env);
    const current = all.filter(item => !groupKey || item.groupKey === groupKey).map(item => item.id);
    const complete = ids.length === current.length &&
      new Set(ids).size === current.length &&
      ids.every(id => current.includes(id));
    if (!complete) return json({ error: "ترتيب الخطة غير مكتمل. أعد تحميل الصفحة وحاول تاني." }, 400);
    await reorder(env, ids);
    return json({ ok: true, items: await allItems(env) });
  }

  if (path === "/api/admin/publish-groups") {
    if (request.method === "GET") return json({ groups: await allGroups(env), items: await allItems(env) });
    if (request.method !== "POST") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const label = clean(body?.label, 40);
    if (label.length < 2) return json({ error: "اسم المجموعة مطلوب (حرفين على الأقل)." }, 400);
    const groups = await allGroups(env);
    const key = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await env.DB.prepare("INSERT INTO publish_groups (key, label, position) VALUES (?, ?, ?)").bind(key, label, groups.length).run();
    return json({ ok: true, groups: await allGroups(env), items: await allItems(env) }, 201);
  }

  const groupMatch = path.match(/^\/api\/admin\/publish-groups\/([A-Za-z0-9_-]{1,32})$/);
  if (groupMatch) {
    if (request.method !== "DELETE") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    const key = groupMatch[1];
    const used = (await allItems(env)).filter(item => item.groupKey === key).length;
    if (used) return json({ error: "المجموعة فيها " + used + " بند. انقلهم أو امسحهم الأول." }, 409);
    const groups = await allGroups(env);
    if (groups.length <= 1) return json({ error: "مايصحش تمسح آخر مجموعة." }, 409);
    await env.DB.prepare("DELETE FROM publish_groups WHERE key = ?").bind(key).run();
    return json({ ok: true, groups: await allGroups(env), items: await allItems(env) });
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
      const published = body?.published === undefined ? (row.published ? 1 : 0) : (body.published ? 1 : 0);
      let groupKey = row.groupKey;
      if (typeof body?.groupKey === "string" && body.groupKey) {
        const groups = await allGroups(env);
        if (groups.some(g => g.key === body.groupKey)) groupKey = body.groupKey;
      }
      const due = body?.due === undefined ? (row.due || "") : (/^\d{4}-\d{2}-\d{2}$/.test(String(body.due || "")) ? String(body.due) : "");
      await env.DB.prepare(
        "UPDATE publish_queue SET title = ?, note = ?, this_week = ?, visible = ?, published = ?, group_key = ?, due_date = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(title, note, thisWeek, visible, published, groupKey, due, id).run();
      return json({ ok: true, items: await allItems(env), groups: await allGroups(env) });
    }

    return json({ error: "الطريقة غير مدعومة." }, 405);
  }

  return json({ error: "المسار غير معروف." }, 404);
}
