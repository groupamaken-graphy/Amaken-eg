// فحص الموقع بعد كل نشر: قراءة بس، مفيش أي كتابة على الموقع ولا على قاعدة البيانات.
// بيتشغل من GitHub Actions بعد الدفع على main، وبيحفظ نتيجته في public/site-check.json
// اللي اللوحة بتقراه.
//   node scripts/site-check.mjs [--tag siteNNN-20261226] [--base https://ph.groupamaken.workers.dev]
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const arg = name => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : '';
};
const BASE = arg('--base') || 'https://ph.groupamaken.workers.dev';

const src = fs.readFileSync(path.join(root, 'public/assets/js/amaken-data.js'), 'utf8');
function literal(marker) {
  const i = src.indexOf(marker);
  const open = src.indexOf('[', i);
  let depth = 0, quote = null, esc = false, end = -1;
  for (let k = open; k < src.length; k++) {
    const c = src[k];
    if (quote) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '[') depth++;
    else if (c === ']') { depth--; if (!depth) { end = k; break; } }
  }
  return new Function('return ' + src.slice(open, end + 1))();
}

const TAG = arg('--tag') || (fs.readFileSync(path.join(root, 'public/index.html'), 'utf8').match(/site\d+-20261226/) || [''])[0];

/* قايمة الصفحات بتيجي من الموقع نفسه: الأماكن من /api/places، والجلسات والمصورين
   من لينكات صفحتي «كل الجلسات» و«فريق التصوير». كده أي 404 حقيقي مش صفحة مخفية. */
const fixed = ['/', '/places/', '/sessions/', '/areas/', '/areas/maadi/', '/areas/nasr-city/', '/areas/giza/', '/about/', '/faq/', '/booking/', '/publish-plan/', '/guides/wedding-places-cairo/'];

async function liveRoutes() {
  const out = { places: [], sessions: [], photographers: [] };
  try {
    const response = await fetch(BASE + '/api/places', { headers: { 'user-agent': 'amaken-site-check' } });
    if (response.ok) {
      const data = await response.json();
      out.places = (data.places || []).map(p => '/places/' + encodeURIComponent(p.id) + '/');
    }
  } catch {}
  for (const [key, page] of [['sessions', '/sessions/'], ['photographers', '/photographers/']]) {
    try {
      const response = await fetch(BASE + page, { headers: { 'user-agent': 'amaken-site-check' } });
      if (!response.ok) continue;
      const html = await response.text();
      const prefix = key === 'sessions' ? '/sessions/' : '/photographers/';
      const found = [...html.matchAll(/href="(\/(?:sessions|photographers)\/[^"?#]+\/)"/g)]
        .map(m => m[1])
        .filter(href => href.startsWith(prefix) && href !== page);
      out[key] = [...new Set(found)];
    } catch {}
  }
  return out;
}

const live = await liveRoutes();
const routes = [...new Set([...fixed, ...live.places, ...live.sessions, ...live.photographers])];
const bookingPage = live.sessions.includes('/sessions/flamingo/') ? '/sessions/flamingo/' : (live.sessions[0] || '/sessions/');

const get = async url => {
  const response = await fetch(url, { headers: { 'user-agent': 'amaken-site-check' }, redirect: 'follow' });
  const body = response.ok ? await response.text() : '';
  return { status: response.status, body };
};
const headOk = async url => {
  try {
    const response = await fetch(url, { method: 'HEAD', headers: { 'user-agent': 'amaken-site-check' } });
    return response.status;
  } catch {
    return 0;
  }
};

const failures = [];
const seenImages = new Set();
const seenLinks = new Set();
let pagesChecked = 0;
let imagesChecked = 0;
let linksChecked = 0;

for (const route of routes) {
  const url = BASE + route;
  let page;
  try {
    page = await get(url);
  } catch (error) {
    failures.push({ page: route, reason: 'الصفحة مش بتفتح: ' + error.message });
    continue;
  }
  if (page.status !== 200) {
    failures.push({ page: route, reason: 'الصفحة رجّعت كود ' + page.status + ' بدل 200' });
    continue;
  }
  pagesChecked += 1;
  const html = page.body;
  if (!TAG) {
    /* مفيش تاج في الريبو: ما نعملش فحص تاج وهمي. */
  } else if (!html.includes(TAG)) {
    const found = (html.match(/site\d+-20261226/) || [''])[0];
    failures.push({ page: route, reason: 'التاج مش مطابق: المفروض ' + TAG + ' والموجود ' + (found || 'مفيش') });
  }
  /* الصور: كل صورة في الصفحة تتفحص مرة واحدة على مستوى الفحص كله. */
  for (const match of html.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    let src = match[1];
    if (!src || src.startsWith('data:')) continue;
    if (src.startsWith('/')) src = BASE + src;
    if (!src.startsWith(BASE)) continue;
    if (seenImages.has(src)) continue;
    seenImages.add(src);
    const status = await headOk(src);
    imagesChecked += 1;
    if (status !== 200) failures.push({ page: route, reason: 'صورة مكسورة (' + status + '): ' + src.replace(BASE, '') });
  }
  /* اللينكات الداخلية: مرة واحدة لكل لينك. */
  for (const match of html.matchAll(/<a[^>]+href="([^"]+)"/g)) {
    let href = match[1];
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    if (href.startsWith('/')) href = BASE + href;
    if (!href.startsWith(BASE)) continue;
    const clean = href.split('#')[0];
    if (seenLinks.has(clean)) continue;
    seenLinks.add(clean);
    const status = await headOk(clean);
    linksChecked += 1;
    if (status >= 400 || status === 0) failures.push({ page: route, reason: 'لينك داخلي مكسور (' + status + '): ' + clean.replace(BASE, '') });
  }
}

/* صفحة حجز: لازم فورم الحجز يكون موجود في الصفحة نفسها. */
if (bookingPage) {
  try {
    const page = await get(BASE + bookingPage);
    const hasForm = /id="bookingForm"|s2-cta-bar|data-book-session=/.test(page.body);
    if (!hasForm) failures.push({ page: bookingPage, reason: 'صفحة الحجز مفيهاش فورم حجز' });
  } catch (error) {
    failures.push({ page: bookingPage, reason: 'صفحة الحجز مش بتفتح: ' + error.message });
  }
}

const entry = {
  at: new Date().toISOString(),
  tag: TAG,
  ok: failures.length === 0,
  pages: pagesChecked,
  images: imagesChecked,
  links: linksChecked,
  failures: failures.slice(0, 60)
};

const file = path.join(root, 'public', 'site-check.json');
let history = [];
if (fs.existsSync(file)) {
  try { history = JSON.parse(fs.readFileSync(file, 'utf8')).history || []; } catch { history = []; }
}
history = [entry, ...history].slice(0, 10);
fs.writeFileSync(file, JSON.stringify({ latest: history[0], history }, null, 1) + '\n');
console.log(JSON.stringify(entry, null, 1));
if (!entry.ok) process.exitCode = 1;
