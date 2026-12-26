// نسخة احتياطية من بيانات الموقع اللي بقت في قاعدة البيانات.
// بتتاخد كل أسبوع لوحدها، وينفع تاخد واحدة في أي وقت من اللوحة وتنزّلها.
import { json } from "./http.js";

const TABLES = [
  "bookings",
  "booking_place_hours",
  "booking_settings",
  "sections",
  "nav_items",
  "submissions",
  "site_sessions",
  "admin_places",
  "admin_sessions",
  "calendar_blocks",
  "calendar_sync"
];

// أسرار مش بتتكتب في النسخة الاحتياطية أبدًا.
const SECRET_SETTING_KEYS = ["calendar_secret"];
const REDACTED = "[محذوف]";

function redactRows(table, rows) {
  if (table !== "booking_settings") return rows;
  return rows.map(row => {
    const key = String(row && row.key || "");
    if (!SECRET_SETTING_KEYS.includes(key)) return row;
    return { ...row, value: REDACTED };
  });
}

const KEEP = 8;

let ready = false;

async function ensureSchema(env) {
  if (ready) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS backups (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      kind TEXT NOT NULL DEFAULT 'auto',
      bytes INTEGER NOT NULL DEFAULT 0,
      counts TEXT NOT NULL DEFAULT '{}',
      payload TEXT NOT NULL
    )
  `).run();
  ready = true;
}

export async function createBackup(env, kind = "auto") {
  await ensureSchema(env);
  const tables = {};
  const counts = {};
  for (const table of TABLES) {
    try {
      const { results } = await env.DB.prepare("SELECT * FROM " + table).all();
      const rows = redactRows(table, results || []);
      tables[table] = rows;
      counts[table] = rows.length;
    } catch {
      tables[table] = [];
      counts[table] = 0;
    }
  }
  const payload = JSON.stringify({
    version: 1,
    created_at: new Date().toISOString(),
    redacted: SECRET_SETTING_KEYS.slice(),
    tables
  });
  const id = "bkp-" + crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  await env.DB.prepare(
    "INSERT INTO backups (id, kind, bytes, counts, payload) VALUES (?, ?, ?, ?, ?)"
  ).bind(id, kind, payload.length, JSON.stringify(counts), payload).run();
  await env.DB.prepare(
    "DELETE FROM backups WHERE id NOT IN (SELECT id FROM backups ORDER BY created_at DESC LIMIT " + KEEP + ")"
  ).run();
  return { id, bytes: payload.length, counts };
}

export async function handleBackupApi(request, env, { validSession, sameOrigin }) {
  const session = await validSession(request, env);
  if (!session) return json({ error: "يلزم تسجيل الدخول." }, 401);
  if (!env.DB) return json({ error: "قاعدة البيانات غير متاحة." }, 503);
  await ensureSchema(env);

  const url = new URL(request.url);

  if (url.pathname === "/api/admin/backups") {
    if (request.method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT id, created_at, kind, bytes, counts FROM backups ORDER BY created_at DESC LIMIT 20"
      ).all();
      return json({ backups: (results || []).map(row => ({ ...row, counts: safeParse(row.counts) })) });
    }
    if (request.method === "POST") {
      if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
      const made = await createBackup(env, "manual");
      return json({ ok: true, ...made });
    }
    return json({ error: "الطريقة غير مدعومة." }, 405);
  }

  const match = url.pathname.match(/^\/api\/admin\/backups\/(bkp-[a-f0-9]{24})$/);
  if (!match) return json({ error: "النسخة غير موجودة." }, 404);
  if (request.method !== "GET") return json({ error: "الطريقة غير مدعومة." }, 405);
  const row = await env.DB.prepare("SELECT id, created_at, payload FROM backups WHERE id = ?").bind(match[1]).first();
  if (!row) return json({ error: "النسخة غير موجودة." }, 404);
  const stamp = String(row.created_at || "").replace(/[: ]/g, "-");
  return new Response(row.payload, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="amaken-backup-' + stamp + '.json"',
      "cache-control": "no-store"
    }
  });
}

function safeParse(text) {
  try { return JSON.parse(text); } catch { return {}; }
}
