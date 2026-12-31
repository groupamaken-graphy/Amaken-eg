/* فحص ما بعد النشر: يتأكد إن النسخة اللي على الدومين هي اللي في الملفات،
   وإن الصفحات المهمة بترجع 200، وإن القائمة فيها «لقطات»،
   وإن كل رابط جلسة في /shots/ بيرجع 200.
   الاستخدام: node scripts/post-publish-check.mjs [base]
   بيطبع JSON، وبيخرج بكود 1 لو فيه أي مشكلة. */
import fs from 'node:fs';

const BASE = (process.argv[2] || 'https://ph.groupamaken.workers.dev').replace(/\/$/, '');
const expected = (fs.readFileSync('public/index.html', 'utf8').match(/site\d+-20261226/) || [''])[0];
const pages = ['/', '/places/', '/sessions/', '/photographers/', '/about/', '/faq/', '/shots/'];
const problems = [];
const skipped = [];

async function get(path) {
  const res = await fetch(BASE + path + (path.includes('?') ? '&' : '?') + 'cb=' + Date.now(), {
    headers: { 'User-Agent': 'amaken-post-publish-check' },
    redirect: 'follow'
  });
  const body = await res.text();
  return { status: res.status, body };
}

let home;
try { home = await get('/'); } catch (e) { problems.push({ page: '/', problem: 'تعذر الوصول للدومين: ' + e.message }); }
if (home) {
  const served = (home.body.match(/site\d+-20261226/) || [''])[0];
  if (home.status !== 200) problems.push({ page: '/', problem: 'HTTP ' + home.status });
  if (expected && served !== expected) problems.push({ page: '/', problem: 'النسخة اللي بتتقدم ' + (served || 'مش معروفة') + ' مش المبنية ' + expected });
}

for (const path of pages) {
  if (path === '/') continue;
  try {
    const { status, body } = await get(path);
    if (status !== 200) problems.push({ page: path, problem: 'HTTP ' + status });
    else if (!body.includes('href="/shots/"')) problems.push({ page: path, problem: 'بند «لقطات» مش موجود في القائمة' });
  } catch (e) {
    problems.push({ page: path, problem: 'تعذر الوصول: ' + e.message });
  }
}

/* حارس الكروت الميتة: أي كارت مكان أو جلسة في صفحة القايمة لازم يكون ليه صفحة بترد 200.
   ده اللي بيمنع كارت لمكان مخفي أو ملهوش صفحة إنه يفضل معروض. */
for (const listPath of ['/places/', '/sessions/']) {
  try {
    const { status, body } = await get(listPath);
    if (status !== 200) continue;
    const prefix = listPath === '/places/' ? '/places/' : '/sessions/';
    const links = [...new Set([...body.matchAll(new RegExp('href="(' + prefix + '[a-zA-Z0-9_-]+/)"', 'g'))].map(m => m[1]))];
    for (const link of links) {
      const target = await get(link);
      if (target.status !== 200) problems.push({ page: listPath, problem: 'كارت بيوصل لصفحة مش موجودة: ' + link + ' (HTTP ' + target.status + ')' });
    }
  } catch (e) {
    problems.push({ page: listPath, problem: 'تعذر فحص كروت الصفحة: ' + e.message });
  }
}

/* حارس نصوص: كلام اتشال بقصد ما يرجعش تاني في الـHTML المسلّم
   (ده اللي حصل مع بلوك «إزاي الحجز بيمشي»: اتصلح في الملفات وفضل في prerender). */
const MUST_NOT_APPEAR = {
  '/sessions/rehana/': ['إزاي أحجز', 'الميعاد بيتحفظ لمدة', 'الصور بتوصل إمتى', 'أقدر أأجل', 'وأسئلة سريعة', 's2-faq'],
  '/sessions/flamingo/': ['إزاي أحجز', 'الميعاد بيتحفظ لمدة', 'الصور بتوصل إمتى', 'أقدر أأجل', 'وأسئلة سريعة', 's2-faq'],
  '/sessions/porto/': ['إزاي أحجز', 'الميعاد بيتحفظ لمدة', 'الصور بتوصل إمتى', 'أقدر أأجل', 'وأسئلة سريعة', 's2-faq']
};
for (const [route, banned] of Object.entries(MUST_NOT_APPEAR)) {
  try {
    const { status, body } = await get(route);
    if (status !== 200) continue;
    for (const text of banned) {
      if (body.includes(text)) problems.push({ page: route, problem: 'نص المفروض يكون اتشال لسه موجود: «' + text + '»' });
    }
  } catch (e) {
    problems.push({ page: route, problem: 'تعذر الوصول: ' + e.message });
  }
}

try {
  const { body } = await get('/shots/');
  const ids = [...new Set([...body.matchAll(/"session":"([a-z0-9-]+)"/g)].map(m => m[1]))];
  for (const id of ids) {
    const { status } = await get('/sessions/' + id + '/');
    if (status !== 200) problems.push({ page: '/sessions/' + id + '/', problem: 'HTTP ' + status + ' (رابط من /shots/)' });
  }
} catch (e) {
  problems.push({ page: '/shots/', problem: 'تعذر قراءة روابط الجلسات: ' + e.message });
}

console.log(JSON.stringify({ base: BASE, expected, checkedAt: new Date().toISOString(), ok: problems.length === 0, problems, notPrerendered: skipped }, null, 1));
process.exit(problems.length ? 1 : 0);
