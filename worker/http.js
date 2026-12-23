// Helpers مشتركة بين الووكر والملفات اللي جنبه (الجلسة، الكوكيز، JSON، الـ IP).

export const COOKIE = "__Host-amaken_admin";
export const SESSION_SECONDS = 8 * 60 * 60;
export const encoder = new TextEncoder();

export function json(data, status = 200, headers = {}) {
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

export function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function base64UrlToBytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

export async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function cookieValue(request) {
  const cookies = request.headers.get("Cookie") || "";
  const item = cookies.split(";").map(v => v.trim()).find(v => v.startsWith(COOKIE + "="));
  return item ? item.slice(COOKIE.length + 1) : "";
}

export function readSessionToken(request) {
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

export async function validSession(request, env) {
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

export function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  return Boolean(origin && origin === new URL(request.url).origin);
}

export async function hashIp(value, secret) {
  return bytesToBase64Url(await hmac(secret, value || "unknown"));
}
