// تذكيرات المناسبات: الزائر بيسجل إيميله وتاريخ مناسبته، وإحنا نبعتله تذكير قبلها بأسبوعين.
// التخزين هنا، والإرسال بيتم من بريد الموقع نفسه (groupamaken@gmail.com) عن طريق مهمة يومية،
// مش من السيرفر — عشان مفيش خدمة بفلوس ولا دومين.
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const EMAIL = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const SESSION_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (value, max) => String(value ?? "").trim().slice(0, max);

let schemaReady = false;
export async function ensureRemindersTable(env) {
  if (schemaReady || !env?.DB) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS occasion_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      occasion_date TEXT NOT NULL,
      session_id TEXT NOT NULL,
      place_id TEXT NOT NULL DEFAULT '',
      lang TEXT NOT NULL DEFAULT 'ar',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'pending',
      sent_at TEXT,
      message_id TEXT,
      error TEXT
    )
  `).run();
  await env.DB.prepare(
    "CREATE UNIQUE INDEX IF NOT EXISTS occasion_reminders_uniq ON occasion_reminders (email, session_id, occasion_date)"
  ).run();
  schemaReady = true;
}

const today = () => new Date().toISOString().slice(0, 10);

/** التسجيل من الموقع — عام، من نفس الأصل، ومن غير أي بيانات زيادة. */
export async function handleReminderSignup(request, env, deps) {
  const { sameOrigin } = deps || {};
  if (!env?.DB) return reply({ error: "الخدمة مش متاحة دلوقتي." }, 503);
  if (request.method !== "POST") return reply({ error: "الطريقة غير مدعومة." }, 405);
  if (sameOrigin && !sameOrigin(request)) return reply({ error: "طلب غير مسموح." }, 403);
  let body;
  try { body = await request.json(); } catch { return reply({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const email = clean(body?.email, 120).toLowerCase();
  const occasionDate = clean(body?.date, 10);
  const sessionId = clean(body?.session, 64);
  if (!EMAIL.test(email)) return reply({ error: "اكتب إيميل صحيح." }, 400);
  if (!DATE.test(occasionDate)) return reply({ error: "اختار تاريخ المناسبة." }, 400);
  if (occasionDate < today()) return reply({ error: "التاريخ لازم يكون في المستقبل." }, 400);
  if (!SESSION_ID.test(sessionId)) return reply({ error: "الجلسة غير معروفة." }, 400);
  const lang = body?.lang === "en" ? "en" : "ar";
  await ensureRemindersTable(env);
  const placeId = clean(body?.place, 64);
  try {
    await env.DB.prepare(
      "INSERT INTO occasion_reminders (email, occasion_date, session_id, place_id, lang) VALUES (?, ?, ?, ?, ?)"
    ).bind(email, occasionDate, sessionId, placeId, lang).run();
  } catch {
    return reply({ ok: true, already: true });
  }
  return reply({ ok: true });
}

/** قائمة التسجيلات للوحة الإدارة + تعديل حالة الإرسال من المهمة اليومية. */
export async function handleRemindersApi(request, env, deps) {
  const { validSession, sameOrigin } = deps || {};
  if (!env?.DB) return reply({ error: "قاعدة البيانات غير متاحة." }, 503);
  const url = new URL(request.url);
  const session = await validSession(request, env);
  if (!session) return reply({ error: "يلزم تسجيل الدخول." }, 401);
  if (request.method !== "GET" && sameOrigin && !sameOrigin(request)) return reply({ error: "طلب غير مسموح." }, 403);
  await ensureRemindersTable(env);

  if (url.pathname === "/api/admin/reminders" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, email, occasion_date, session_id, place_id, lang, created_at, status, sent_at, message_id, error " +
      "FROM occasion_reminders ORDER BY occasion_date ASC, id DESC LIMIT 500"
    ).all();
    return reply({ reminders: results || [] });
  }

  const match = /^\/api\/admin\/reminders\/(\d{1,12})$/.exec(url.pathname);
  if (!match) return reply({ error: "التسجيل غير موجود." }, 404);
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM occasion_reminders WHERE id = ?").bind(Number(match[1])).run();
    return reply({ ok: true });
  }
  if (request.method !== "PUT") return reply({ error: "الطريقة غير مدعومة." }, 405);
  let body;
  try { body = await request.json(); } catch { return reply({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const status = clean(body?.status, 20);
  if (!["pending", "sent", "failed", "canceled"].includes(status)) return reply({ error: "حالة غير معروفة." }, 400);
  const messageId = clean(body?.messageId, 120);
  const error = clean(body?.error, 200);
  await env.DB.prepare(
    "UPDATE occasion_reminders SET status = ?, message_id = ?, error = ?, sent_at = CASE WHEN ? = 'sent' THEN datetime('now') ELSE sent_at END WHERE id = ?"
  ).bind(status, messageId, error, status, Number(match[1])).run();
  return reply({ ok: true });
}
