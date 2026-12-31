// فحص الموقع بعد كل نشر — بنفس قاعدة اللوحة بالحرف، عشان الفحصين ما يختلفوش:
// نفس الصفحات العشرة، وزرار الحجز بيتحسب من الصفحة نفسها (باقة ظاهرة) ومن واجهة
// المواعيد (فيه مواعيد متاحة فعلًا)، مش من قايمة مكتوبة بإيد.
// مفيش أساس محفوظ لأعداد الصور خلاص: عدد الصور بيتغير مع كل شغل صور، وكان بيطلع
// «مشاكل» وهمية كل مرة.
//
//   node scripts/live-check.mjs
//   node scripts/live-check.mjs --wait-for-tag site709-20261226
//   LIVE_BASE=http://127.0.0.1:8787 node scripts/live-check.mjs
//
// بيرجع بكود خروج ١ لو لقى مشكلة.

const BASE = process.env.LIVE_BASE || 'https://ph.groupamaken.workers.dev';

// نفس قايمة اللوحة (public/admin/admin.js → LIVE_CHECK_ROUTES).
const ROUTES = [
  '/',
  '/places/',
  '/sessions/',
  '/sessions/rehana/',
  '/sessions/flamingo/',
  '/sessions/mosheer/',
  '/photographers/ibrahim-matar/',
  '/about/',
  '/faq/',
  '/areas/'
];

// صفحات الجلسات اللي زرار الحجز فيها بيتحسب (نفس LIVE_CHECK_SESSIONS في اللوحة).
const SESSION_ROUTES = [
  '/sessions/rehana/',
  '/sessions/flamingo/',
  '/sessions/mosheer/',
  '/sessions/porto/',
  '/sessions/villa/',
  '/sessions/qasr/',
  '/sessions/plaza/'
];

const args = process.argv.slice(2);
const tagArg = args.indexOf('--wait-for-tag');
const wantTag = tagArg >= 0 ? args[tagArg + 1] : '';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(path) {
  const url = BASE + path + (path.includes('?') ? '&' : '?') + 'livecheck=' + Date.now();
  const response = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  const text = response.status === 200 ? await response.text() : '';
  return { status: response.status, text };
}

async function getJson(path) {
  try {
    const response = await fetch(BASE + path + (path.includes('?') ? '&' : '?') + 'livecheck=' + Date.now(), {
      headers: { 'cache-control': 'no-cache' }
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

if (wantTag) {
  let seen = '';
  for (let i = 0; i < 60; i++) {
    const { text } = await get('/');
    seen = (text.match(/site\d+-\d+/) || [''])[0];
    if (seen === wantTag) break;
    await sleep(5000);
  }
  if (seen !== wantTag) {
    console.log('الإصدار ' + wantTag + ' مش ظاهر على الموقع لسه (الظاهر: ' + (seen || 'مفيش') + ').');
    process.exit(1);
  }
}

const problems = [];
let tag = '';
let pages = 0;

for (const route of ROUTES) {
  try {
    const { status, text } = await get(route);
    pages++;
    if (status !== 200) {
      problems.push(route + ' رجّع ' + status + ' مش 200.');
      continue;
    }
    const found = (text.match(/site\d+-\d+/) || [''])[0];
    if (found) tag = found;
    if (!/<h1|<section|<main/.test(text)) problems.push(route + ' صفحة فاضية.');
  } catch {
    problems.push(route + ' مش بيفتح.');
  }
}

/* زرار الحجز مسموح بس لما الصفحة تعرض باقة ومواعيدها قابلة للحجز فعلًا. */
const probeDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
for (const route of SESSION_ROUTES) {
  try {
    const { text } = await get(route);
    const hasPackage = /class="s2-price"|class="s2-pkg-price"|class="package-price"/.test(text);
    const id = route.replace(/^\/sessions\//, '').replace(/\/$/, '');
    const data = await getJson('/api/bookings/availability?session=' + encodeURIComponent(id) + '&date=' + probeDate);
    const hasHours = Array.isArray(data?.slots) && data.slots.length > 0;
    const wantsButton = hasPackage && hasHours;
    const hasButton = /data-book-session/.test(text);
    if (wantsButton && !hasButton) problems.push(route + ' فيه باقة ومواعيد المفروض يبقى فيها زرار حجز ومفيش.');
    if (!wantsButton && hasButton) {
      problems.push(route + ' فيه زرار حجز من غير ' + (hasPackage ? 'مواعيد متاحة' : 'باقة معروضة') + '.');
    }
  } catch {
    problems.push(route + ' مش عارفين نقرأه.');
  }
}

try {
  const bogus = await get('/livecheck-not-a-page-' + Date.now());
  if (bogus.status !== 404) problems.push('اللينك الغلط رجّع ' + bogus.status + ' بدل 404.');
} catch {}

console.log(JSON.stringify({ base: BASE, tag, pages, ok: problems.length === 0, problems }, null, 1));
if (problems.length) {
  console.log('الفحص لقى ' + problems.length + ' مشكلة.');
  process.exitCode = 1;
} else {
  console.log('الفحص تمام: ' + pages + ' صفحة، الإصدار ' + (tag || 'مش ظاهر') + '.');
}
