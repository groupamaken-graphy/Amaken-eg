// صور الزوار: الزائر يرفع صورة واحدة من موبايله، والصورة تستنى موافقة في اللوحة
// قبل ما تظهر في صفحة اللقطات. التخزين في D1 (اللي عندنا بالفعل) — مفيش خدمة بفلوس.
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const clean = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const IMAGE = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/;
const MAX_BYTES = 700 * 1024;

let schemaReady = false;
export async function ensureGuestShotsTable(env) {
  if (schemaReady || !env?.DB) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS guest_shots (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      place TEXT NOT NULL,
      phone TEXT NOT NULL,
      mime TEXT NOT NULL DEFAULT 'image/webp',
      bytes INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      decided_at TEXT,
      note TEXT
    )
  `).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS guest_shots_status ON guest_shots (status, created_at)").run();
  schemaReady = true;
}

const newId = () => "gs_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();

function phoneOk(value) {
  const digits = String(value || "").replace(/[^0-9]/g, "");
  return /^20?1[0-9]{9}$/.test(digits) || /^01[0-9]{9}$/.test(digits);
}
const phoneKey = value => {
  const digits = String(value || "").replace(/[^0-9]/g, "");
  return digits.replace(/^20/, "0");
};

/** الصور المنشورة بس — للصفحة العامة. */
export async function publishedGuestShots(env) {
  if (!env?.DB) return [];
  await ensureGuestShotsTable(env);
  const { results } = await env.DB.prepare(
    "SELECT id, name, place, created_at FROM guest_shots WHERE status = 'published' ORDER BY created_at DESC LIMIT 60"
  ).all();
  return results || [];
}

export async function handleGuestShotsApi(request, env, deps) {
  const { sameOrigin, validSession } = deps || {};
  const url = new URL(request.url);
  const path = url.pathname;
  await ensureGuestShotsTable(env);

  /* صورة منشورة: بتتقدم كـbytes من D1، والكاش يوم. */
  const img = /^\/api\/guest-shots\/(gs_[a-z0-9]+)\.(webp|jpg|png)$/.exec(path);
  if (img && request.method === "GET") {
    const row = await env.DB.prepare("SELECT mime, data, status FROM guest_shots WHERE id = ?").bind(img[1]).first();
    if (!row || row.status !== "published") return new Response("Not found", { status: 404 });
    const bytes = Uint8Array.from(atob(row.data), c => c.charCodeAt(0));
    return new Response(bytes, {
      headers: { "content-type": row.mime, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" }
    });
  }

  /* القايمة العامة: المنشور بس، من غير موبايل ولا صورة. */
  if (path === "/api/guest-shots" && request.method === "GET") {
    return reply({ shots: await publishedGuestShots(env) });
  }

  /* الرفع: عام، من نفس الأصل، وصورة واحدة كل مرة. */
  if (path === "/api/guest-shots" && request.method === "POST") {
    if (sameOrigin && !sameOrigin(request)) return reply({ error: "طلب غير مسموح." }, 403);
    let body;
    try { body = await request.json(); } catch { return reply({ error: "الطلب مش مقروء." }, 400); }
    const name = clean(body?.name, 60);
    const place = clean(body?.place, 80);
    const phone = clean(body?.phone, 20);
    if (name.length < 2) return reply({ error: "اكتب اسمك." }, 400);
    if (place.length < 2) return reply({ error: "اكتب المكان أو الجلسة اللي اتصورت فيها." }, 400);
    if (!phoneOk(phone)) return reply({ error: "رقم الموبايل مش صح." }, 400);
    const match = IMAGE.exec(String(body?.image || ""));
    if (!match) return reply({ error: "الصورة مش مقروءة. جرّب صورة تانية." }, 400);
    const bytes = Math.floor(match[2].length * 0.75);
    if (bytes > MAX_BYTES) return reply({ error: "الصورة كبيرة. جرّب صورة أصغر." }, 413);
    const key = phoneKey(phone);
    const waiting = await env.DB.prepare("SELECT id FROM guest_shots WHERE phone = ? AND status = 'pending'").bind(key).first();
    if (waiting) return reply({ error: "عندنا صورة ليك مستنية المراجعة. هنبص عليها ونرد.", pending: true }, 409);
    const id = newId();
    const mime = "image/" + match[1];
    await env.DB.prepare(
      "INSERT INTO guest_shots (id, name, place, phone, mime, bytes, data, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
    ).bind(id, name, place, key, mime, bytes, match[2], now()).run();
    return reply({ ok: true, id });
  }

  /* ── اللوحة ── */
  if (!validSession) return reply({ error: "لازم تسجيل دخول." }, 401);
  if (path === "/api/admin/guest-shots" && request.method === "GET") {
    const status = url.searchParams.get("status") || "pending";
    const { results } = await env.DB.prepare(
      "SELECT id, name, place, phone, mime, bytes, status, created_at, decided_at, data FROM guest_shots WHERE status = ? ORDER BY created_at DESC LIMIT 60"
    ).bind(status).all();
    const shots = (results || []).map(r => ({ ...r, image: "data:" + r.mime + ";base64," + r.data, data: undefined }));
    return reply({ shots });
  }
  const decide = /^\/api\/admin\/guest-shots\/(gs_[a-z0-9]+)$/.exec(path);
  if (decide && request.method === "POST") {
    if (sameOrigin && !sameOrigin(request)) return reply({ error: "طلب غير مسموح." }, 403);
    let body = {};
    try { body = await request.json(); } catch {}
    const action = body?.action;
    if (action !== "publish" && action !== "reject") return reply({ error: "قرار غير معروف." }, 400);
    const row = await env.DB.prepare("SELECT id, phone FROM guest_shots WHERE id = ?").bind(decide[1]).first();
    if (!row) return reply({ error: "الصورة مش موجودة." }, 404);
    if (action === "publish") {
      /* صورة واحدة منشورة لكل زائر: القديمة بتتقفل أول. */
      await env.DB.prepare("UPDATE guest_shots SET status = 'archived', decided_at = ? WHERE phone = ? AND status = 'published'").bind(now(), row.phone).run();
    }
    await env.DB.prepare("UPDATE guest_shots SET status = ?, decided_at = ?, note = ? WHERE id = ?")
      .bind(action === "publish" ? "published" : "rejected", now(), clean(body?.note, 200), decide[1]).run();
    return reply({ ok: true });
  }
  return reply({ error: "مش موجود." }, 404);
}
