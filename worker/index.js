const COOKIE = "__Host-amaken_admin";
const SESSION_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "pragma": "no-cache",
      ...headers
    }
  });
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlToBytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function cookieValue(request) {
  const cookies = request.headers.get("Cookie") || "";
  const item = cookies.split(";").map(v => v.trim()).find(v => v.startsWith(COOKIE + "="));
  return item ? item.slice(COOKIE.length + 1) : "";
}

function readSessionToken(request) {
  const parts = cookieValue(request).split(".");
  if (parts.length !== 2) return null;
  try {
    const payload = new TextDecoder().decode(base64UrlToBytes(parts[0]));
    const session = JSON.parse(payload);
    if (
      !Number.isSafeInteger(session?.iat) ||
      typeof session?.sid !== "string" ||
      !/^[A-Za-z0-9_-]{40,}$/.test(session.sid)
    ) return null;
    return { payload, signature: parts[1], session };
  } catch {
    return null;
  }
}

async function validSession(request, env) {
  if (!env.SESSION_SECRET || !env.DB) return null;
  const token = readSessionToken(request);
  if (!token) return null;

  const now = Math.floor(Date.now() / 1000);
  if (now - token.session.iat > SESSION_SECONDS || token.session.iat > now + 60) return null;

  let supplied;
  try { supplied = base64UrlToBytes(token.signature); } catch { return null; }
  const expected = await hmac(env.SESSION_SECRET, token.payload);
  if (!safeEqual(expected, supplied)) return null;

  const row = await env.DB.prepare(
    "SELECT session_id FROM admin_sessions WHERE session_id = ? AND expires_at > datetime('now') LIMIT 1"
  ).bind(token.session.sid).first();

  return row ? token.session : null;
}

function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

async function hashIp(value, secret) {
  return bytesToBase64Url(await hmac(secret, value || "unknown"));
}

async function login(request, env) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (
    typeof env.ADMIN_PASSWORD !== "string" ||
    env.ADMIN_PASSWORD.length < 16 ||
    typeof env.SESSION_SECRET !== "string" ||
    env.SESSION_SECRET.length < 32 ||
    !env.DB
  ) {
    return json({ error: "إعدادات الدخول غير مكتملة أو لا تحقق الحد الأدنى للأمان." }, 503);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length < 16 || password.length > 256) {
    return json({ error: "كلمة المرور يجب أن تكون بين 16 و256 حرفًا." }, 400);
  }

  const submitted = await crypto.subtle.digest("SHA-256", encoder.encode(password));
  const configured = await crypto.subtle.digest("SHA-256", encoder.encode(env.ADMIN_PASSWORD));
  const accepted = safeEqual(new Uint8Array(submitted), new Uint8Array(configured));
  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"), env.SESSION_SECRET);

  // One conditional INSERT performs the limit check and write atomically in SQLite.
  const attempt = await env.DB.prepare(`
    INSERT INTO admin_login_attempts (ip_hash, attempted_at, succeeded)
    SELECT ?, datetime('now'), ?
    WHERE (
      SELECT COUNT(*) FROM admin_login_attempts
      WHERE ip_hash = ?
        AND attempted_at > datetime('now', '-15 minutes')
        AND succeeded = 0
    ) < 5
  `).bind(ipHash, accepted ? 1 : 0, ipHash).run();

  if ((attempt.meta?.changes || 0) !== 1) {
    return json({ error: "محاولات كثيرة. حاول بعد 15 دقيقة." }, 429);
  }
  if (!accepted) return json({ error: "كلمة المرور غير صحيحة." }, 401);

  const sid = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const session = JSON.stringify({ iat: Math.floor(Date.now() / 1000), sid });
  const payload = bytesToBase64Url(encoder.encode(session));
  const signature = bytesToBase64Url(await hmac(env.SESSION_SECRET, session));

  await env.DB.prepare(
    "INSERT INTO admin_sessions (session_id, expires_at) VALUES (?, datetime('now', '+8 hours'))"
  ).bind(sid).run();

  // Opportunistic bounded retention cleanup; no scheduled paid service is required.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM admin_login_attempts WHERE attempted_at < datetime('now', '-1 day')"),
    env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at <= datetime('now')")
  ]);

  return json({ ok: true }, 200, {
    "set-cookie": cookieHeader(payload + "." + signature, SESSION_SECONDS)
  });
}

async function handleApi(request, env) {
  const url = new URL(request.url);

  if (url.pathname === "/api/admin/login" && request.method === "POST") {
    return login(request, env);
  }

  if (url.pathname === "/api/admin/logout" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    const session = await validSession(request, env);
    if (session) {
      await env.DB.prepare("DELETE FROM admin_sessions WHERE session_id = ?").bind(session.sid).run();
    }
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0) });
  }

  if (url.pathname === "/api/admin/me" && request.method === "GET") {
    const session = await validSession(request, env);
    return session ? json({ authenticated: true }) : json({ authenticated: false }, 401);
  }

  return json({ error: "غير موجود." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/")) {
      try {
        return await handleApi(request, env);
      } catch {
        return json({ error: "حدث خطأ داخلي. حاول لاحقًا." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  }
};
