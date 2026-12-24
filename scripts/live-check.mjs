// فحص الموقع بعد كل نشر: الصفحات بتفتح، وعدد صور كل جلسة زي المسجل،
// وزرار الحجز موجود في صفحاته بس، ورقم الإصدار الجديد ظاهر.
//   node scripts/live-check.mjs                 # بيقارن بالمسجل في scripts/live-check-baseline.json
//   node scripts/live-check.mjs --record        # بيسجل الحالة الحالية كأساس
//   node scripts/live-check.mjs --wait-for-tag site130-20261224
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASE = process.env.LIVE_BASE || 'https://ph.groupamaken.workers.dev';
const BASELINE = path.join(ROOT, 'scripts', 'live-check-baseline.json');
const args = process.argv.slice(2);
const record = args.includes('--record');
const tagArg = args.indexOf('--wait-for-tag');
const wantTag = tagArg >= 0 ? args[tagArg + 1] : '';

const ROUTES = [
  '/',
  '/places/',
  '/sessions/',
  '/sessions/rehana/',
  '/sessions/flamingo/',
  '/sessions/mosheer/',
  '/sessions/villa/',
  '/sessions/plaza/',
  '/sessions/qasr/',
  '/sessions/porto/',
  '/photographers/ibrahim-matar/',
  '/photographers/mahmoud-adel/',
  '/about/',
  '/share/',
  '/add-place/'
];

// الأماكن اللي فيها حجز متاح (من قاعدة الشغل: فيلا ريحانة، فلامنجو، بورتو).
const BOOKING_ROUTES = ['/sessions/rehana/', '/sessions/flamingo/', '/sessions/porto/'];

const sleep = ms => new Promise(r => setTimeout(r, ms));

function chromePath() {
  const candidates = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  for (const c of candidates) if (c && fs.existsSync(c)) return c;
  throw new Error('مفيش كروم على الجهاز. ظبط CHROME_PATH.');
}

async function withBrowser(fn) {
  const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'live-check-'));
  const chrome = spawn(chromePath(), ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + UD, 'about:blank'], { stdio: 'ignore' });
  try {
    let ws = null;
    for (let i = 0; i < 150 && !ws; i++) {
      await sleep(150);
      try {
        const port = fs.readFileSync(path.join(UD, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim();
        const list = await new Promise((res, rej) => {
          http.get(`http://127.0.0.1:${port}/json/list`, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
        });
        const page = list.find(x => x.type === 'page');
        if (page) ws = page.webSocketDebuggerUrl;
      } catch {}
    }
    if (!ws) throw new Error('مش قادر أشغل كروم.');
    const sock = new WebSocket(ws);
    await new Promise((res, rej) => { sock.onopen = res; sock.onerror = rej; });
    let id = 0;
    const pending = new Map();
    sock.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) {
        const { res, rej } = pending.get(m.id);
        pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      }
    };
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); sock.send(JSON.stringify({ id: i, method, params })); });
    const evaluate = async expr => {
      const r = await send('Runtime.evaluate', { returnByValue: true, expression: expr, awaitPromise: true });
      return r.result?.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    try { await fn({ send, evaluate }); } finally { try { sock.close(); } catch {} }
  } finally {
    chrome.kill();
    try { fs.rmSync(UD, { recursive: true, force: true, maxRetries: 2 }); } catch {}
  }
}

async function visit(evaluate, route) {
  const url = BASE + route + '?livecheck=' + Date.now();
  await evaluate(`location.href=${JSON.stringify(url)}`);
  await sleep(3200);
  const facts = await evaluate(`(function(){
    try{
      var tag=(document.querySelector('script[src*="image-sizes"]')||{}).getAttribute?document.querySelector('script[src*="image-sizes"]').getAttribute('src'):'';
      var m=tag&&tag.match(/site\\d+-\\d+/);
      return JSON.stringify({
        status:document.readyState,
        tag:m?m[0]:'',
        h1:((document.querySelector('h1')||{}).textContent||'').trim().slice(0,60),
        gallery:document.querySelectorAll('.gallery img, .gallery a img').length,
        book:document.querySelectorAll('[data-book-session]').length,
        noindex:!!document.querySelector('meta[name="robots"][content*="noindex"]')
      });
    }catch(e){return JSON.stringify({error:String(e.message)})}
  })()`);
  return JSON.parse(facts || '{}');
}

async function httpStatus(route) {
  const res = await fetch(BASE + route + '?statuscheck=' + Date.now(), { redirect: 'manual' });
  return res.status;
}

function repoTag() {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const m = html.match(/site\d+-\d+/);
  return m ? m[0] : '';
}

async function waitForTag(tag, minutes = 12) {
  if (!tag) return true;
  const until = Date.now() + minutes * 60000;
  while (Date.now() < until) {
    const html = await (await fetch(BASE + '/?tagcheck=' + Date.now())).text();
    if (html.includes(tag)) return true;
    await sleep(15000);
  }
  return false;
}

const problems = [];
const results = {};

if (wantTag || repoTag()) {
  const tag = wantTag || repoTag();
  const live = await waitForTag(tag);
  if (!live) problems.push('رقم الإصدار ' + tag + ' مش ظاهر على الموقع بعد ١٢ دقيقة.');
}

await withBrowser(async ({ evaluate }) => {
  for (const route of ROUTES) {
    const facts = await visit(evaluate, route);
    results[route] = facts;
    const status = await httpStatus(route);
    if (status !== 200) problems.push(route + ' رجّع ' + status + ' مش 200.');
    if (!facts.h1) problems.push(route + ' مفيش فيه عنوان ظاهر.');
    if (facts.error) problems.push(route + ' فيه خطأ في الصفحة: ' + facts.error);
    const wantsBook = BOOKING_ROUTES.includes(route);
    if (wantsBook && !facts.book) problems.push(route + ' المفروض فيه زرار حجز ومفيش.');
    if (!wantsBook && facts.book) problems.push(route + ' فيه زرار حجز ومش المفروض.');
  }
  const bogus = await httpStatus('/livecheck-not-a-page-' + Date.now());
  if (bogus !== 404) problems.push('اللينك الغلط رجّع ' + bogus + ' بدل 404.');
});

if (record) {
  fs.writeFileSync(BASELINE, JSON.stringify({ recorded_at: new Date().toISOString(), base: BASE, routes: results }, null, 2) + '\n');
  console.log('اتسجل الأساس في ' + path.relative(ROOT, BASELINE));
} else if (fs.existsSync(BASELINE)) {
  const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  for (const [route, want] of Object.entries(baseline.routes || {})) {
    const got = results[route];
    if (!got) continue;
    if (typeof want.gallery === 'number' && got.gallery !== want.gallery) {
      problems.push(route + ' عدد الصور اتغير: كان ' + want.gallery + ' وبقى ' + got.gallery + '. لو التغيير مقصود، سجّل الأساس من جديد بـ --record.');
    }
  }
}

if (problems.length) {
  console.error('الفحص لقى ' + problems.length + ' مشكلة:');
  for (const p of problems) console.error(' - ' + p);
  process.exit(1);
}
console.log('الفحص تمام: ' + ROUTES.length + ' صفحة، وزرار الحجز في مكانه، واللينك الغلط 404.');
