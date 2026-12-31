// خطة النشر: جدول حقيقي بالتواريخ والساعات، بيتحسب من بيانات الموقع نفسها.
//
// القواعد اللي الجدول بيمشي عليها (اتفقت مع صاحب الموقع، ٣١ ديسمبر ٢٠٢٦):
// - الجلسات: ٣ في الأسبوع على الموقع، و٣ في الأسبوع على الميديا (الصفحة والجروب وإنستجرام).
// - الأماكن: مكان واحد بالكتير في اليوم على الموقع، وتاني يوم بياخد دوره على الميديا.
// - الموجود الأول، وأي إضافة جديدة بتدخل آخر الطابور.
// - اللي معانا صوره فعلًا بس هو اللي بيتجدول؛ اللي مستني صور بيتكتب في قايمة لوحده.
//
// مفيش جدول مكتوب بالإيد: الأرقام بتتقرأ من الإعدادات، والتواريخ بتتحسب منها كل مرة،
// والجلسات والأماكن بتيجي من نفس بيانات الموقع (SEO.plan) واللي بيتضاف من اللوحة.
// علامة «اتنشر» بتتسجل في plan_marks من اللوحة: البند بيفضل في الجدول ومكتوب جنبه «تم النشر»
// (بتاريخ نشره)، ومواعيده بتتحرر للباقي فبيتقدم الدور.

import { json } from "./http.js";
import { SEO } from "./seo-data.js";
import { loadPublishedSessions } from "./site-sessions.js";
import { loadPanelPlaces } from "./site-places.js";

/* استبعاد من الجدول (قاعدة في الكود، مش حذف يدوي): مسعد طلب إن ديزرت روز
   يستبعد من جدول الأماكن، وكل جلسات كريم أحمد من جدول الجلسات. */
const EXCLUDED_PLACE_IDS = new Set(["desert-rose-place"]);
const EXCLUDED_PHOTOGRAPHERS = ["karem ahmed"];
const isExcludedPhotographer = value => EXCLUDED_PHOTOGRAPHERS.includes(String(value || "").trim().toLowerCase());

const DAY_MS = 86400000;
const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const iso = date => date.toISOString().slice(0, 10);
const parseDay = text => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
};
const todayIso = () => iso(new Date());
const addDaysIso = (day, count) => iso(new Date(parseDay(day).getTime() + count * DAY_MS));
const daysBetween = (from, to) => Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / DAY_MS);
/* لو مفيش بداية محددة، الخطة بتبدأ من الأحد (النهاردة لو النهاردة حد). */
const nextSunday = from => {
  const d = parseDay(from);
  const ahead = (7 - d.getUTCDay()) % 7;
  return iso(new Date(d.getTime() + ahead * DAY_MS));
};

/* ── الإعدادات: أرقام بتتعدل من اللوحة، مش مكتوبة في الكود ── */
const DEFAULT_SETTINGS = {
  sessionSitePerWeek: 3,
  sessionMediaPerWeek: 3,
  placeSitePerDay: 1,
  placeMediaPerDay: 1,
  planStart: "",
  mediaTime: "21:00",
  /* أول جلسة في جدول الميديا: مسعد طلب إن أول بوست بعد الإعلان يبقى جلسة فيلا ريحانة. */
  pinSession: "rehana",
  mediaPage: true,
  mediaGroup: true,
  mediaInstagram: true
};

let schemaReady = false;
export async function ensurePlanSchema(env) {
  if (schemaReady || !env?.DB) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS plan_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')"
  ).run();
  /* علامة النشر: سطر لكل بند اتعلّم إنه نزل على الموقع أو على الميديا. */
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS plan_marks (
      key TEXT PRIMARY KEY,
      site INTEGER NOT NULL DEFAULT 0,
      media INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `).run();
  schemaReady = true;
}

export async function planSettings(env) {
  const out = { ...DEFAULT_SETTINGS };
  if (!env?.DB) return out;
  await ensurePlanSchema(env);
  const { results } = await env.DB.prepare("SELECT key, value FROM plan_settings").all().catch(() => ({ results: [] }));
  for (const row of results || []) {
    const key = String(row.key || "");
    const value = String(row.value ?? "");
    const number = Number(value);
    if (key === "sessionSitePerWeek" && Number.isFinite(number) && number > 0) out.sessionSitePerWeek = Math.min(7, Math.round(number));
    else if (key === "sessionMediaPerWeek" && Number.isFinite(number) && number > 0) out.sessionMediaPerWeek = Math.min(7, Math.round(number));
    else if (key === "placeSitePerDay" && Number.isFinite(number) && number > 0) out.placeSitePerDay = Math.min(5, Math.round(number));
    else if (key === "placeMediaPerDay" && Number.isFinite(number) && number > 0) out.placeMediaPerDay = Math.min(5, Math.round(number));
    else if (key === "planStart" && (/^\d{4}-\d{2}-\d{2}$/.test(value) || value === "")) out.planStart = value;
    else if (key === "mediaTime" && /^\d{2}:\d{2}$/.test(value)) out.mediaTime = value;
    else if (key === "pinSession" && /^[A-Za-z0-9_-]{0,64}$/.test(value)) out.pinSession = value;
    else if (key === "mediaPage") out.mediaPage = value !== "0";
    else if (key === "mediaGroup") out.mediaGroup = value !== "0";
    else if (key === "mediaInstagram") out.mediaInstagram = value !== "0";
  }
  return out;
}

export async function savePlanSettings(env, body) {
  const current = await planSettings(env);
  const next = { ...current };
  const setNumber = (key, max) => {
    const number = Number(body?.[key]);
    if (Number.isFinite(number) && number > 0) next[key] = Math.min(max, Math.round(number));
  };
  setNumber("sessionSitePerWeek", 7);
  setNumber("sessionMediaPerWeek", 7);
  setNumber("placeSitePerDay", 5);
  setNumber("placeMediaPerDay", 5);
  if (typeof body?.planStart === "string" && (/^\d{4}-\d{2}-\d{2}$/.test(body.planStart) || body.planStart === "")) next.planStart = body.planStart;
  if (typeof body?.mediaTime === "string" && /^\d{2}:\d{2}$/.test(body.mediaTime)) next.mediaTime = body.mediaTime;
  if (typeof body?.pinSession === "string" && /^[A-Za-z0-9_-]{0,64}$/.test(body.pinSession)) next.pinSession = body.pinSession;
  for (const key of ["mediaPage", "mediaGroup", "mediaInstagram"]) {
    if (body?.[key] !== undefined) next[key] = Boolean(body[key]);
  }
  await ensurePlanSchema(env);
  for (const [key, value] of Object.entries(next)) {
    await env.DB.prepare(
      "INSERT INTO plan_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(key, String(value)).run();
  }
  return next;
}

/* ── علامات النشر ── */
export async function planMarks(env) {
  if (!env?.DB) return {};
  await ensurePlanSchema(env);
  const { results } = await env.DB.prepare("SELECT key, site, media, updated_at FROM plan_marks").all().catch(() => ({ results: [] }));
  const out = {};
  for (const row of results || []) {
    out[String(row.key)] = {
      site: Number(row.site) === 1,
      media: Number(row.media) === 1,
      /* تاريخ التعليم: أقرب حاجة عندنا لتاريخ النشر الفعلي. */
      at: String(row.updated_at || "").slice(0, 10) || todayIso()
    };
  }
  return out;
}

export async function savePlanMark(env, body) {
  const key = String(body?.key || "").slice(0, 80);
  if (!/^(place|session):[A-Za-z0-9_-]{1,64}$/.test(key)) return null;
  await ensurePlanSchema(env);
  const current = (await planMarks(env))[key] || { site: false, media: false };
  const site = body?.site === undefined ? current.site : Boolean(body.site);
  const media = body?.media === undefined ? current.media : Boolean(body.media);
  await env.DB.prepare(
    "INSERT INTO plan_marks (key, site, media, updated_at) VALUES (?, ?, ?, datetime('now')) " +
    "ON CONFLICT(key) DO UPDATE SET site = excluded.site, media = excluded.media, updated_at = excluded.updated_at"
  ).bind(key, site ? 1 : 0, media ? 1 : 0).run();
  return { key, site, media };
}

/* ── مواعيد: أيام الأسبوع بتتوزّع على الأرقام، والأماكن يوم ورا يوم ── */
function weeklySlots(start, perWeek, weeks = 80) {
  const per = Math.max(1, Math.min(7, Number(perWeek) || 1));
  const gap = Math.max(1, Math.floor(7 / per));
  const first = parseDay(start);
  const out = [];
  for (let week = 0; week < weeks; week += 1) {
    for (let i = 0; i < per; i += 1) out.push({ date: iso(new Date(first.getTime() + (week * 7 + i * gap) * DAY_MS)), used: false });
  }
  return out;
}

function dailySlots(start, perDay, days = 420) {
  const per = Math.max(1, Math.min(5, Number(perDay) || 1));
  const first = parseDay(start);
  const out = [];
  for (let day = 0; day < days; day += 1) {
    for (let i = 0; i < per; i += 1) out.push({ date: iso(new Date(first.getTime() + day * DAY_MS)), used: false });
  }
  return out;
}

/* أول موعد فاضي من تاريخ معيّن. */
function take(slots, from) {
  for (const slot of slots) {
    if (!slot.used && slot.date >= from) {
      slot.used = true;
      return slot.date;
    }
  }
  return "";
}

const mediaChannelList = settings => [
  settings.mediaPage !== false ? { key: "page", label: "صفحة فيسبوك" } : null,
  settings.mediaGroup !== false ? { key: "group", label: "جروب فيسبوك" } : null,
  settings.mediaInstagram !== false ? { key: "instagram", label: "إنستجرام" } : null
].filter(Boolean);

/* ── اللي عندنا فعلًا: الجلسات والأماكن اللي على الموقع بصورها ── */
async function siteSessions(env) {
  const generated = (SEO && SEO.plan && Array.isArray(SEO.plan.sessions)) ? SEO.plan.sessions : [];
  const list = generated.map(session => ({ ...session, live: true }));
  try {
    for (const session of await loadPublishedSessions(env)) {
      if (list.some(entry => entry.id === session.id)) continue;
      const folder = session.imageFolder || session.id;
      const file = (session.photoFiles || [])[0] || "";
      list.push({
        id: session.id,
        name: session.name || "",
        place: session.name || "",
        photographer: session.photographer || "",
        thumb: file ? "/images/sessions/" + folder + "/" + file : "",
        live: true,
        fromPanel: true
      });
    }
  } catch {}
  return list;
}

async function sitePlaces(env) {
  const generated = (SEO && SEO.plan && Array.isArray(SEO.plan.places)) ? SEO.plan.places : [];
  const list = generated.map(place => ({ ...place, live: true }));
  try {
    for (const place of await loadPanelPlaces(env)) {
      if (place.published === false || list.some(entry => entry.id === place.id)) continue;
      list.push({ id: place.id, name: place.name || "", area: place.area || "", thumb: "", live: true, fromPanel: true });
    }
  } catch {}
  return list;
}

async function pendingSubmissions(env) {
  if (!env?.DB) return [];
  const { results } = await env.DB.prepare(
    "SELECT id, kind, place_name, person_name, status, created_at FROM submissions " +
    "WHERE status IN ('pending','approved') ORDER BY created_at ASC, rowid ASC LIMIT 200"
  ).all().catch(() => ({ results: [] }));
  return (results || []).map(row => ({
    id: String(row.id || ""),
    kind: String(row.kind || ""),
    place: String(row.place_name || ""),
    person: String(row.person_name || ""),
    status: String(row.status || ""),
    submitted: String(row.created_at || "")
  }));
}

/* ── الجدول نفسه ── */
export async function buildSchedule(env) {
  const settings = await planSettings(env);
  const marks = await planMarks(env);
  const today = todayIso();
  /* بداية الخطة بتتثبت أول مرة، عشان الجدول ما يتزحلقش كل أسبوع من نفسه.
     بعد كده بتتغير بس من اللوحة. */
  if (!settings.planStart) {
    settings.planStart = nextSunday(today);
    try {
      await env?.DB?.prepare("INSERT INTO plan_settings (key, value) VALUES ('planStart', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .bind(settings.planStart).run();
    } catch {}
  }
  const start = settings.planStart;
  const base = start > today ? start : today;
  const channels = mediaChannelList(settings);
  const channelLabels = channels.map(channel => channel.label);

  const sessions = (await siteSessions(env)).filter(entry => !isExcludedPhotographer(entry.photographer));
  const places = (await sitePlaces(env)).filter(entry => !EXCLUDED_PLACE_IDS.has(String(entry.id)));

  /* الجلسة المثبّتة بتبقى أول الجدول: مسعد طلب إن أول بوست بعد الإعلان يبقى جلسة فيلا ريحانة. */
  const pinned = String(settings.pinSession || "").trim();
  if (pinned) {
    const index = sessions.findIndex(entry => entry.id === pinned);
    if (index > 0) sessions.unshift(sessions.splice(index, 1)[0]);
  }

  const sessionSiteSlots = weeklySlots(base, settings.sessionSitePerWeek);
  const sessionMediaSlots = weeklySlots(base, settings.sessionMediaPerWeek);
  const placeSiteSlots = dailySlots(base, settings.placeSitePerDay);
  /* الأماكن على الميديا بتبدأ بعد أول جلسة بيوم، عشان أول بوست بعد الإعلان يبقى الجلسة. */
  const placeMediaBase = addDaysIso(base, 1);
  const placeMediaSlots = dailySlots(placeMediaBase, settings.placeMediaPerDay);

  const rows = [];
  for (const session of sessions) {
    const key = "session:" + session.id;
    const mark = marks[key] || {};
    const row = {
      key,
      kind: "session",
      id: session.id,
      name: session.name || "",
      place: session.place || "",
      photographer: session.photographer || "",
      thumb: session.thumb || "",
      live: session.live !== false,
      siteState: session.live ? "live" : (mark.site ? "done" : "scheduled"),
      siteDate: "",
      mediaDate: "",
      siteAt: mark.at || "",
      mediaAt: mark.at || "",
      mediaState: mark.media ? "done" : "scheduled"
    };
    if (!session.live && !mark.site) row.siteDate = take(sessionSiteSlots, base);
    if (!mark.media) row.mediaDate = take(sessionMediaSlots, row.siteDate && row.siteDate > base ? row.siteDate : base);
    rows.push(row);
  }
  for (const place of places) {
    const key = "place:" + place.id;
    const mark = marks[key] || {};
    const row = {
      key,
      kind: "place",
      id: place.id,
      name: place.name || "",
      place: place.area || "",
      photographer: "",
      thumb: place.thumb || "",
      live: place.live !== false,
      siteState: place.live ? "live" : (mark.site ? "done" : "scheduled"),
      siteDate: "",
      mediaDate: "",
      siteAt: mark.at || "",
      mediaAt: mark.at || "",
      mediaState: mark.media ? "done" : "scheduled"
    };
    if (!place.live && !mark.site) row.siteDate = take(placeSiteSlots, base);
    if (!mark.media) {
      const from = row.siteDate ? addDaysIso(row.siteDate, 1) : placeMediaBase;
      row.mediaDate = take(placeMediaSlots, from > placeMediaBase ? from : placeMediaBase);
    }
    rows.push(row);
  }

  const postsOf = kind => {
    const out = [];
    for (const row of rows) {
      if (row.kind !== kind) continue;
      if (row.siteState === "scheduled" && row.siteDate) {
        out.push({
          key: row.key + ":site",
          item: row.key,
          kind: row.kind,
          name: row.name,
          place: row.place,
          photographer: row.photographer,
          thumb: row.thumb,
          channel: "site",
          date: row.siteDate,
          time: "",
          channels: [],
          siteLive: false
        });
      }
      if (row.mediaDate) {
        out.push({
          key: row.key + ":media",
          item: row.key,
          kind: row.kind,
          name: row.name,
          place: row.place,
          photographer: row.photographer,
          thumb: row.thumb,
          channel: "media",
          date: row.mediaDate,
          time: settings.mediaTime,
          channels: channelLabels,
          siteLive: row.siteState === "live"
        });
      }
      /* البند اللي اتعلّم «اتنشر» بيفضل في الجدول ومكتوب جنبه «تم النشر» بتاريع تعليمه،
         بدل ما يختفي من غير أثر. */
      if (row.siteState === "done") {
        out.push({
          key: row.key + ":site",
          item: row.key,
          kind: row.kind,
          name: row.name,
          place: row.place,
          photographer: row.photographer,
          thumb: row.thumb,
          channel: "site",
          date: row.siteAt,
          time: "",
          channels: [],
          siteLive: false,
          published: true
        });
      }
      if (row.mediaState === "done") {
        out.push({
          key: row.key + ":media",
          item: row.key,
          kind: row.kind,
          name: row.name,
          place: row.place,
          photographer: row.photographer,
          thumb: row.thumb,
          channel: "media",
          date: row.mediaAt,
          time: "",
          channels: [],
          siteLive: row.siteState === "live",
          published: true
        });
      }
    }
    return out.sort((a, b) => (a.date === b.date ? (a.channel === "site" ? -1 : 1) - (b.channel === "site" ? -1 : 1) : a.date < b.date ? -1 : 1));
  };

  const doneOf = kind => rows
    .filter(row => row.kind === kind && (row.mediaState === "done" || (row.siteState === "done" && !row.mediaDate)))
    .map(row => ({ key: row.key, name: row.name, place: row.place, thumb: row.thumb, kind: row.kind }));

  const placesPosts = postsOf("place");
  const sessionsPosts = postsOf("session");
  /* الأرقام بتاعة نافذة الخطة بتتحسب من اللي لسه هيتر جدولته، مش من اللي اتنشر خلاص. */
  const allPosts = [...placesPosts, ...sessionsPosts].filter(post => !post.published).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const lastDate = allPosts.length ? allPosts[allPosts.length - 1].date : start;
  const weeks = Math.max(1, Math.ceil((daysBetween(start, lastDate) + 1) / 7));

  const nextFree = slots => {
    const slot = slots.find(entry => !entry.used);
    return slot ? slot.date : "";
  };
  const waitingRaw = (SEO && SEO.plan && SEO.plan.waiting) || { sessions: [], places: [] };
  const waiting = {
    sessions: (Array.isArray(waitingRaw.sessions) ? waitingRaw.sessions : []).filter(entry => !isExcludedPhotographer(entry.photographer)),
    places: (Array.isArray(waitingRaw.places) ? waitingRaw.places : []).filter(entry => !EXCLUDED_PLACE_IDS.has(String(entry.id)))
  };
  const submissions = await pendingSubmissions(env);

  return {
    updated: today,
    start,
    time: { media: settings.mediaTime },
    rules: {
      sessionSitePerWeek: settings.sessionSitePerWeek,
      sessionMediaPerWeek: settings.sessionMediaPerWeek,
      placeSitePerDay: settings.placeSitePerDay,
      placeMediaPerDay: settings.placeMediaPerDay,
      channels: channelLabels
    },
    settings,
    plans: {
      places: { posts: placesPosts, done: doneOf("place") },
      sessions: { posts: sessionsPosts, done: doneOf("session") }
    },
    /* أول موعد فاضي لكل قناة، محسوب من نفس الجدول: اللي بيسأل «لو بعت دلوقتي» بيشوف رقم حقيقي. */
    next: {
      sessionSite: nextFree(sessionSiteSlots),
      sessionMedia: nextFree(sessionMediaSlots),
      placeSite: nextFree(placeSiteSlots),
      placeMedia: nextFree(placeMediaSlots)
    },
    waiting: {
      sessions: waiting.sessions,
      places: waiting.places,
      requests: submissions
    },
    counts: {
      posts: allPosts.length,
      places: placesPosts.length,
      sessions: sessionsPosts.length,
      weeks,
      first: allPosts.length ? allPosts[0].date : "",
      last: lastDate
    },
    rhythm: planRhythm(settings, base)
  };
}

/* إيقاع النشر بصيغة مختصرة: أيام كل قناة، عشان صفحة «شارك بجلساتك» تعرضه. */
export function planRhythm(settings, base) {
  const start = base || settings.planStart || nextSunday(todayIso());
  const dayNames = perWeek => {
    const per = Math.max(1, Math.min(7, Number(perWeek) || 1));
    const gap = Math.max(1, Math.floor(7 / per));
    const first = parseDay(start);
    const out = [];
    for (let i = 0; i < per; i += 1) {
      const name = AR_DAYS[new Date(first.getTime() + i * gap * DAY_MS).getUTCDay()];
      if (!out.includes(name)) out.push(name);
    }
    return out;
  };
  return {
    site: { perWeek: settings.sessionSitePerWeek, days: dayNames(settings.sessionSitePerWeek), startIso: start },
    media: {
      perWeek: settings.sessionMediaPerWeek,
      days: dayNames(settings.sessionMediaPerWeek),
      channels: mediaChannelList(settings).map(channel => channel.label),
      startIso: start,
      time: settings.mediaTime
    }
  };
}

/* الصفحة العامة: نفس الجدول، من غير علامات اللوحة. */
export async function publicPlan(env) {
  return buildSchedule(env);
}

export async function handlePublishPlanApi(request, env, { validSession, sameOrigin }) {
  const url = new URL(request.url);
  const path = url.pathname;

  /* القراءة العامة للصفحة: من غير تسجيل دخول. */
  if (path === "/api/plan") {
    if (request.method !== "GET") return json({ error: "الطريقة غير مدعومة." }, 405);
    return json(await buildSchedule(env));
  }

  if (!env?.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);

  if (path === "/api/admin/plan" && request.method === "GET") {
    return json(await buildSchedule(env));
  }

  if (path === "/api/admin/plan-settings") {
    if (request.method === "GET") {
      const settings = await planSettings(env);
      return json({ settings, rhythm: planRhythm(settings) });
    }
    if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const settings = await savePlanSettings(env, body);
    return json({ ok: true, settings, schedule: await buildSchedule(env) });
  }

  if (path === "/api/admin/plan-marks") {
    if (request.method !== "PUT") return json({ error: "الطريقة غير مدعومة." }, 405);
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const mark = await savePlanMark(env, body);
    if (!mark) return json({ error: "بند غير معروف." }, 400);
    return json({ ok: true, mark, schedule: await buildSchedule(env) });
  }

  return json({ error: "المسار غير معروف." }, 404);
}
