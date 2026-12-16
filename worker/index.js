const COOKIE = "__Host-amaken_admin";
const SESSION_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
}
function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlToBytes(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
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
async function validSession(request, env) {
  if (!env.SESSION_SECRET) return false;
  const token = cookieValue(request);
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  let payload;
  try { payload = new TextDecoder().decode(base64UrlToBytes(parts[0])); } catch { return false; }
  let session;
  try { session = JSON.parse(payload); } catch { return false; }
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(session?.iat) || typeof session?.nonce !== "string" || session.nonce.length < 20) return false;
  if (now - session.iat > SESSION_SECONDS || session.iat > now + 60) return false;
  const expected = await hmac(env.SESSION_SECRET, payload);
  let supplied;
  try { supplied = base64UrlToBytes(parts[1]); } catch { return false; }
  return safeEqual(expected, supplied);
}
function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return origin && origin === new URL(request.url).origin;
}
async function hashIp(value) {
  return bytesToBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value || "unknown"))));
}
async function login(request, env) {
  if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.DB) return json({ error: "إعدادات الدخول لم تكتمل بعد." }, 503);
  const ipHash = await hashIp(request.headers.get("CF-Connecting-IP"));
  const row = await env.DB.prepare("SELECT COUNT(*) AS attempts FROM admin_login_attempts WHERE ip_hash = ? AND attempted_at > datetime('now', '-15 minutes') AND succeeded = 0").bind(ipHash).first();
  if ((row?.attempts || 0) >= 5) return json({ error: "محاولات كثيرة. حاول بعد 15 دقيقة." }, 429);
  let body;
  try { body = await request.json(); } catch { return json({ error: "بيانات الطلب غير صحيحة." }, 400); }
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 12 || password.length > 256) return json({ error: "كلمة المرور يجب أن تكون بين 12 و256 حرفًا." }, 400);
  const submitted = await crypto.subtle.digest("SHA-256", encoder.encode(password));
  const configured = await crypto.subtle.digest("SHA-256", encoder.encode(env.ADMIN_PASSWORD));
  const accepted = safeEqual(new Uint8Array(submitted), new Uint8Array(configured)) && password.length > 0;
  await env.DB.prepare("INSERT INTO admin_login_attempts (ip_hash, attempted_at, succeeded) VALUES (?, datetime('now'), ?)").bind(ipHash, accepted ? 1 : 0).run();
  if (!accepted) return json({ error: "كلمة المرور غير صحيحة." }, 401);
  await env.DB.prepare("DELETE FROM admin_login_attempts WHERE attempted_at < datetime('now', '-1 day')").run();
  const session = JSON.stringify({ iat: Math.floor(Date.now() / 1000), nonce: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24))) });
  const payload = bytesToBase64Url(encoder.encode(session));
  const signature = bytesToBase64Url(await hmac(env.SESSION_SECRET, session));
  return json({ ok: true }, 200, { "set-cookie": cookieHeader(payload + "." + signature, SESSION_SECONDS) });
}
async function handleApi(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/admin/login" && request.method === "POST") return login(request, env);
  if (url.pathname === "/api/admin/logout" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "طلب غير مسموح." }, 403);
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0) });
  }
  if (url.pathname === "/api/admin/me" && request.method === "GET") {
    return await validSession(request, env) ? json({ authenticated: true }) : json({ authenticated: false }, 401);
  }
  return json({ error: "غير موجود." }, 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/admin/")) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  }
};
