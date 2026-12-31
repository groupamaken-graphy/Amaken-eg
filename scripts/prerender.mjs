// Captures the rendered <main> of every session and place page so the worker can
// serve that content inside the HTML itself, instead of leaving the page empty
// until app.js runs. The capture uses the site's own code in a headless browser,
// so the markup is exactly what the browser builds — nothing is re-implemented.
//
// Run after changing sessions, places or their markup:  node scripts/prerender.mjs
// Writes public/prerender/<route>.html and worker/prerender-manifest.js.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const OUT_DIR = path.join(ROOT, 'public', 'prerender');
const MANIFEST = path.join(ROOT, 'worker', 'prerender-manifest.js');
const PORT = Number(process.env.PORT || 8901);

const { SEO } = await import(path.join(ROOT, 'worker/seo-data.js'));
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
// صفحات الجلسات والمكان زي الأول، وكمان صفحة كل الأماكن وصفحات المصورين:
// كانت بتوصل فاضية وتترسم بالسكربت، وبقت توصل ومعاها محتواها.
const routes = Object.keys(SEO.routes)
  .filter(p => /^\/sessions\/[^/]+\/$/.test(p)
    || /^\/places\/[^/]+\/$/.test(p)
    || p === "/sessions/"
    || p === "/places/"
    || p === "/photographers/"
    || /^\/photographers\/[^/]+\/$/.test(p)
    /* صفحة البورتفوليو: كانت بتوصل بهيكل الصفحة الرئيسية (سوق الجلسات كله عربي)،
       وبقت بتوصل بالبورتفوليو نفسه. */
    || p === "/photographers/karem-ahmed/showcase/"
    /* صفحات الطلبات: كانت بتوصل بهيكل الرئيسية (h1 الرئيسية + سكشنين منها)، وبقت توصل بمحتواها. */
    || p === "/share/"
    || p === "/add-place/"
    || p === "/suggest/"
    || p === "/publish-plan/")
  .filter(p => !ONLY.length || ONLY.includes(p))
  .sort();

const APPEND = process.env.APPEND === '1';
if (!APPEND) fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// ---- local server: the real worker over the real assets ----
const worker = (await import(path.join(ROOT, 'worker/index.js'))).default;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.ico': 'image/x-icon' };
const stmt = { bind() { return this; }, run: async () => ({ meta: { changes: 1 } }), first: async () => null, all: async () => ({ results: [] }) };
const env = {
  ADMIN_PASSWORD: 'x'.repeat(20), SESSION_SECRET: 'y'.repeat(40),
  DB: { prepare: () => stmt, batch: async () => [] },
  ASSETS: {
    fetch: async input => {
      const u = new URL(typeof input === 'string' ? input : (input.href || input.url), 'http://localhost');
      let p = decodeURIComponent(u.pathname);
      if (p.endsWith('/')) p += 'index.html';
      let f = path.join(ROOT, 'public', p);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, 'public', 'index.html');
      return new Response(fs.readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } });
    }
  }
};
const ctx = { waitUntil() {}, passThroughOnException() {} };
/* /api/places المحلي بيقرا من لقطة محفوظة؛ لو اللقطة قديمة الصفحة بتترسم بأماكن ناقصة
   (ده اللي خلّى /places/ تسلّم ١٣ كارت بدل ١٤). بنحدّث اللقطة من الموقع الحي قبل كل توليد،
   ولو النت قطع بنكمّل باللقطة القديمة زي الأول. */
const PLACES_SNAPSHOT = '/tmp/preview/api-places.json';
const PLACES_SOURCE = process.env.PLACES_API || 'https://ph.groupamaken.workers.dev/api/places';
try {
  const res = await fetch(PLACES_SOURCE, { headers: { 'User-Agent': 'amaken-prerender' } });
  if (res.ok) {
    const body = await res.text();
    const parsed = JSON.parse(body);
    if (Array.isArray(parsed.places) && parsed.places.length) {
      fs.mkdirSync('/tmp/preview', { recursive: true });
      fs.writeFileSync(PLACES_SNAPSHOT, body);
      console.error('places snapshot refreshed: ' + parsed.places.length + ' places');
    }
  }
} catch (e) {
  console.error('places snapshot not refreshed: ' + e.message);
}
const PLACES = fs.readFileSync(PLACES_SNAPSHOT);
/* /api/plan المحلي بيرجع جدول فاضي في بيئة التوليد (قاعدة البيانات وهمية)، فصفحة «خطة النشر»
   كانت بتتولد بهيكل الصفحة الرئيسية (h1 الرئيسية + سكاشنها). بنجيب الجدول من الموقع الحي
   قبل التوليد، ولو النت قطع بنكمّل زي الأول. */
const PLAN_SNAPSHOT = '/tmp/preview/api-plan.json';
const PLAN_SOURCE = process.env.PLAN_API || 'https://ph.groupamaken.workers.dev/api/plan';
let PLAN = null;
try {
  const res = await fetch(PLAN_SOURCE, { headers: { 'User-Agent': 'amaken-prerender' } });
  if (res.ok) {
    const body = await res.text();
    const parsed = JSON.parse(body);
    if (parsed && parsed.plans) {
      fs.mkdirSync('/tmp/preview', { recursive: true });
      fs.writeFileSync(PLAN_SNAPSHOT, body);
      PLAN = Buffer.from(body);
      console.error('plan snapshot refreshed: ' + (((parsed.counts || {}).posts) || 0) + ' posts');
    }
  }
} catch (e) {
  console.error('plan snapshot not refreshed: ' + e.message);
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:' + PORT);
  if (url.pathname === '/api/places') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(PLACES); return; }
  if (url.pathname === '/api/plan' && PLAN) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(PLAN); return; }
  let r;
  try { r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers }), env, ctx); }
  catch (e) { res.writeHead(500); res.end(String(e)); return; }
  const buf = Buffer.from(await r.arrayBuffer());
  const h = {}; r.headers.forEach((v, k) => h[k] = v);
  res.writeHead(r.status, h); res.end(buf);
}).listen(PORT);

// ---- headless chrome over CDP ----
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UD = fs.mkdtempSync('/tmp/prerender-profile-');
const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--hide-scrollbars', '--remote-debugging-port=0', '--user-data-dir=' + UD, 'about:blank'], { stdio: 'ignore' });
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
  await sleep(150);
  try {
    const port = fs.readFileSync(path.join(UD, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim();
    const list = await new Promise((res, rej) => { http.get(`http://127.0.0.1:${port}/json/list`, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });
    const page = list.find(x => x.type === 'page');
    if (page) wsUrl = page.webSocketDebuggerUrl;
  } catch {}
}
if (!wsUrl) { console.error('no devtools'); chrome.kill(); process.exit(1); }

const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 0; const pending = new Map(); const listeners = new Map();
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
  else if (m.method && listeners.has(m.method)) for (const fn of listeners.get(m.method)) fn(m.params);
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++nextId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };
const evaluate = async expression => {
  const r = await send('Runtime.evaluate', { returnByValue: true, expression, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
// the page keeps fetching after load (/api/places, /api/sections); a capture taken
// before those land would freeze the half-rendered state into the HTML
let lastReqAt = Date.now();
on('Network.requestWillBeSent', () => { lastReqAt = Date.now(); });
on('Network.loadingFinished', () => { lastReqAt = Date.now(); });
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const CAPTURE = `(() => {
  const main = document.querySelector('main');
  if (!main) return null;
  const clone = main.cloneNode(true);
  clone.querySelectorAll('[style]').forEach(el => {
    const s = el.getAttribute('style') || '';
    const cleaned = s.replace(/(^|;)\\s*font-size:[^;]*/g, '').replace(/^\\s*;+\\s*|\\s*;+\\s*$/g, '').trim();
    if (cleaned) el.setAttribute('style', cleaned); else el.removeAttribute('style');
  });
  // nearest free slots: they change every day, so the static HTML keeps the
  // app's neutral loading state instead of freezing "no free slots" or a date
  clone.querySelectorAll('#sessionSlotChips').forEach(el => { el.innerHTML = '<p class="muted">بنجيب المواعيد…</p>'; });
  // maps: keep the empty container the app builds, not the live Leaflet DOM
  clone.querySelectorAll('.venue-map').forEach(el => {
    el.className = 'place-map venue-map';
    el.removeAttribute('data-ready');
    el.removeAttribute('style');
    el.innerHTML = '';
  });
  return { html: clone.innerHTML, dir: main.getAttribute('dir') || '', title: document.title, chars: main.innerHTML.length };
})()`;

const manifest = APPEND && fs.existsSync(MANIFEST)
  ? (await import(MANIFEST + '?v=' + Date.now())).PRERENDER
  : {};
const report = [];
for (const route of routes) {
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  const loaded = new Promise(res => {
    const f = () => { const a = listeners.get('Page.loadEventFired') || []; listeners.set('Page.loadEventFired', a.filter(x => x !== f)); res(); };
    on('Page.loadEventFired', f); setTimeout(f, 25000);
  });
  await send('Page.navigate', { url: `http://localhost:${PORT}${route}?pr=1` });
  await loaded;
  // wait until the app has rendered into <main> and the markup stops changing
  let last = -1, stable = 0, cap = null;
  for (let i = 0; i < 30; i++) {
    await sleep(250);
    cap = await evaluate(CAPTURE);
    const size = cap ? cap.chars : 0;
    const quiet = Date.now() - lastReqAt > 300;
    if (size > 500 && quiet && size === last) { if (++stable >= 2) break; } else stable = 0;
    last = size;
  }
  if (!cap || cap.chars < 500) { console.error('EMPTY ' + route); report.push({ route, chars: cap ? cap.chars : 0, ok: false }); continue; }
  // a rendered page must carry its own heading, not the shell's
  const heading = await evaluate(`(document.querySelector('main h1')||{}).textContent||''`);
  const slug = route.replace(/^\/|\/$/g, '').replace(/\//g, '__');
  const file = `${slug}.html`;
  // the origin of the local build server must not leak into the page
  cap.html = cap.html.split(`http://localhost:${PORT}`).join('{{origin}}');
  fs.writeFileSync(path.join(OUT_DIR, file), cap.html);
  const bytes = Buffer.byteLength(cap.html);
  manifest[route] = { file: `/prerender/${file}`, bytes, dir: cap.dir || '', heading: String(heading).trim().slice(0, 80) };
  report.push({ route, bytes, heading: manifest[route].heading, ok: true });
  fs.writeFileSync(MANIFEST, '// Generated by scripts/prerender.mjs — do not edit by hand.\n' +
    '// The rendered <main> of every session and place page, captured from the site\n' +
    '// itself so the worker can put real content in the HTML.\n' +
    'export const PRERENDER = ' + JSON.stringify(manifest, null, 1) + ';\n');
}

ws.close(); chrome.kill();
try { fs.rmSync(UD, { recursive: true, force: true, maxRetries: 3 }); } catch {}

const body = '// Generated by scripts/prerender.mjs — do not edit by hand.\n' +
  '// The rendered <main> of every session and place page, captured from the site\n' +
  '// itself so the worker can put real content in the HTML.\n' +
  'export const PRERENDER = ' + JSON.stringify(manifest, null, 1) + ';\n';
fs.writeFileSync(MANIFEST, body);
const total = Object.values(manifest).reduce((a, r) => a + r.bytes, 0);
console.log(JSON.stringify({ routes: routes.length, captured: Object.keys(manifest).length, totalBytes: total, report }, null, 1));
process.exit(0);
