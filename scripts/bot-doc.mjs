// مولّد قسم الحقائق في مستند دستور بوت الواتساب.
//
// المصدر الوحيد هو بيانات الموقع نفسها: public/assets/js/amaken-data.js
// (الأماكن والجلسات والمصورين)، و PLACE_FACTS و PLACE_INTROS من app.js
// (المواعيد والأوصاف)، و PLACE_HOURS_SEED من worker/bookings.js (مواعيد الحجز
// الحقيقية). أي مكان أو جلسة مش منشورة ما بتتكتبش. مفيش حاجة هنا مكتوبة بإيد.
//
// الاستخدام:  node scripts/bot-doc.mjs            ← يطبع المحتوى
//            node scripts/bot-doc.mjs --out FILE  ← يكتبه في ملف
//            node scripts/bot-doc.mjs --json       ← عدّاد + بصمة البيانات بس
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const SITE = 'https://ph.groupamaken.workers.dev';

/* ── تحميل بيانات الموقع ─────────────────────────────────────────────── */
function loadData() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/assets/js/amaken-data.js'), 'utf8'), ctx);
  return ctx.window.AMAKEN_DATA;
}
/* literal جوه app.js: بنقراه ونقيّمه في نفس الـvm بدل ما نستورد الملف كله. */
function braceSlice(src, from) {
  /* من أول قوس لآخر قوس مقفول بيقابله، مع احترام النصوص والكومنتات. */
  let depth = 0, i = from, quote = null, esc = false;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) return src.slice(from, i + 1); }
  }
  throw new Error('unbalanced literal from ' + from);
}
function grabLiteral(file, name) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const start = src.indexOf('const ' + name + '=');
  if (start < 0) throw new Error(name + ' not found in ' + file);
  const from = src.indexOf('{', start);
  const ctx = { window: {} };
  vm.createContext(ctx);
  return vm.runInContext('(' + braceSlice(src, from) + ')', ctx, { timeout: 2000 });
}
function grabArray(file, name) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const start = src.indexOf('const ' + name + ' = [');
  if (start < 0) throw new Error(name + ' not found in ' + file);
  const from = src.indexOf('[', start);
  const ctx = {};
  vm.createContext(ctx);
  return vm.runInContext(src.slice(from, src.indexOf('\n];', from) + 2), ctx, { timeout: 2000 });
}

const D = loadData();
const FACTS = grabLiteral('public/assets/js/app.js', 'PLACE_FACTS');
const INTROS = grabLiteral('public/assets/js/app.js', 'PLACE_INTROS');
const SEED = grabArray('worker/bookings.js', 'PLACE_HOURS_SEED');

/* ── القواعد اللي الموقع بيمشي عليها ──────────────────────────────────── */
const places = D.placeDirectory || [];
const sessions = D.sessions || [];
const aliases = D.placeSearchAliases || {};
/* نفس قواعد الموقع بالحرف: صفحة «كل الأماكن» بتعرض published===true بس،
   وصفحة «كل الجلسات» بتعرض الجلسة الحية اللي ليها صور محلية. */
const photos = D.placePhotoCount || {};
const folderOf = s => s.imageFolder || s.id;
const hasPhotos = p => !!p && ((photos[p.folder] || 0) > 0 || sessions.some(s => s.placeId === p.id && s.published !== false && (photos[folderOf(s)] || 0) > 0));
const livePlace = p => p && p.published === true && hasPhotos(p);
const liveSession = s => s && s.published !== false && livePlace(places.find(p => p.id === s.placeId)) && (photos[folderOf(s)] || 0) > 0;
const live = places.filter(livePlace);
/* بيانات الأماكن من البحث (رسوم/مواعيد/قاعات/خلفيات) — بتتولد من مولّد الأخبار. */
/* ممنوع أي رقم تليفون في مستند البوت — بنشيله من نص البحث قبل ما يتكتب. */
const stripPhones = t => String(t || '')
  .replace(/\+?20\s?1[0-9](?:[\s-]?[0-9]){8}/g, '')
  .replace(/\b01[0-9](?:[\s-]?[0-9]){8}\b/g, '')
  .replace(/\s{2,}/g, ' ')
  .trim();
const PLACE_DATA = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'place-data.json'), 'utf8')); } catch { return {}; }
})();
const liveSessions = sessions.filter(liveSession);

const clock = m => {
  const h = Math.floor(m / 60), mm = m % 60;
  const suffix = h < 12 ? 'ص' : 'م';
  const hh = h % 12 || 12;
  return hh + (mm ? ':' + String(mm).padStart(2, '0') : '') + ' ' + suffix;
};
const dayNames = d => (d === '0,1,2,3,4,5,6' ? 'كل يوم' : d.split(',').map(x => ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'][Number(x)]).join(' و'));
const priceOf = s => {
  const pk = (s.packages && s.packages.length ? s.packages : (places.find(p => p.id === s.placeId) || {}).packages) || [];
  if (!pk.length) return '';
  return pk.map(p => p.price ? p.price + ' جنيه' + (p.name ? ' (' + p.name + ')' : '') : '').filter(Boolean).join(' / ');
};
const placeOf = s => places.find(p => p.id === s.placeId) || {};
const shortArea = p => String(p.area || '').split('،').map(x => x.replace(/\s*\d{5,7}\s*$/, '').trim()).filter(Boolean).slice(0, 2).join('، ');

/* ── بناء القسم ───────────────────────────────────────────────────────── */
const lines = [];
const push = s => lines.push(s);
const H = t => { push(''); push(t); push(''); };

const fingerprint = crypto.createHash('sha1').update(JSON.stringify({
  p: live.map(p => [p.id, p.name, p.area]),
  s: liveSessions.map(s => [s.id, s.name, s.placeId, s.photographer, priceOf(s)]),
  f: FACTS,
  a: live.map(p => [p.id, (aliases[p.id] || []).join('|')]),
  d: PLACE_DATA
})).digest('hex').slice(0, 10);

push('١. جدول الحقائق — المصدر هو الموقع');
push('');
push('القسم ده بيتولّد أوتوماتيك من بيانات الموقع (scripts/bot-doc.mjs)، ومفيش حد بيكتبه بإيده. كل مكان وكل جلسة هنا منشورة على الموقع فعلاً؛ المخفي مش مكتوب. بصمة البيانات: ' + fingerprint + '.');
push('لينك المكان: ' + SITE + '/places/<الاسم في اللينك>/ — ولينك الجلسة: ' + SITE + '/sessions/<الاسم في اللينك>/');

H('الأماكن اللي على الموقع (' + live.length + ')');
push('كل سطر: اسم المكان — المنطقة — الاسم في اللينك — الأسماء اللي العميل بيكتبها.');
push('');
push('قاعدة قبل أي حاجة: أي مكان في القايمة دي، أو في أسمائه البديلة تحت، يبقى موجود على الموقع. ممنوع ترد عليه «مش عندنا» أو «معنديش معلومة أكيدة»، وممنوع تحوّله لجروب الفيسبوك. الجروب لمكان مش موجود على الموقع خالص بس.');
push('أسماء الأماكن اللي على الموقع (' + live.length + '): ' + live.map(p => p.name).join(' — '));
for (const p of live) {
  const al = (aliases[p.id] || []).filter(a => a !== p.name).slice(0, 8).join('، ');
  push('');
  push(p.name + ' — ' + shortArea(p) + ' — ' + p.id + (al ? ' — الأسماء: ' + al : ''));
}

H('وصف سطر واحد لكل مكان — من صفحة المكان');
for (const p of live) {
  const intro = INTROS[p.id] || p.description || '';
  if (intro) push('• ' + p.name + ': ' + intro);
}

H('مواعيد المكان — من بيانات الموقع (للعرض بس، البوت ما بيقولش مواعيد من عنده)');
for (const p of live) {
  const f = FACTS[p.id] || {};
  const bits = [];
  if (f.hours) bits.push(f.hours);
  if (f.days) bits.push(f.days);
  if (f.capacity) bits.push('السعة: ' + f.capacity);
  if (f.parking) bits.push('موقف: ' + f.parking);
  if (bits.length) push('• ' + p.name + ': ' + bits.join(' — '));
}

H('بيانات الأماكن من البحث — رسوم ومواعيد وقاعات وخلفيات');
push('المعلومات دي متجمّعة من البحث ومصدرها مكتوب جنبها. قواعد الرد عليها:');
push('• الرسوم تتقال دايمًا معاها «بتتغير — أكد وقت الحجز». ممنوع تقولها كسعر نهائي أو تعمل بيها وعد.');
push('• أي رقم تليفون ما يتقالش من المستند ده خالص — الأرقام بتيجي من صفحة المكان أو من مسعد.');
push('• ممنوع توعد بحاجة مش على الموقع (حجز ميعاد معين، خصم، توفير قاعة).');
for (const [id, d] of Object.entries(PLACE_DATA)) {
  push('');
  push('• ' + d.name + (d.area ? ' — ' + d.area : '') + ' — ' + SITE + '/places/' + id + '/');
  if (d.fees) push('  رسوم الدخول: ' + stripPhones(d.fees) + ' (بتتغير — أكد وقت الحجز).');
  for (const f of (d.facts || [])) push('  ' + stripPhones(f.label) + ': ' + stripPhones(f.value));
  for (const line of (d.body || [])) push('  ' + stripPhones(line));
  if (d.source) push('  المصدر: ' + d.source + (d.date ? ' — ' + d.date : ''));
}

H('قواعد الحجز اللي لازم تتقال للعميل');
push('• الحجز من صفحة الجلسة على الموقع، وأقل مدة قبل الميعاد ٢٤ ساعة.');
push('• الميعاد بيتقفل باسم العميل ٢٤ ساعة لحد ما العربون يتأكد مع المصور.');
push('• مفيش دفع أونلاين؛ العربون بالاتفاق مع المصور بعد ما الحجز يوصله.');
push('• أحسن ميعاد للتصوير ٣:٣٠ العصر، وبيتعرض الأول لو فاضي، وبعده ١:٣٠.');
push('• المواعيد الفاضية بتتحدث لحظيًا على صفحة الجلسة (أقرب ٣ مواعيد). البوت مايقولش ميعاد من عنده ولا يأكد ميعاد.');
push('• التأجيل أو الإلغاء بالاتفاق مع فريق المكان.');

H('الجلسات اللي على الموقع (' + liveSessions.length + ') — المكان | المصور | السعر | الاسم في اللينك');
for (const s of liveSessions) {
  const pl = placeOf(s);
  push('• ' + s.name + ' | ' + (pl.name || s.placeId) + ' | ' + (s.photographer || '—') + ' | ' + (priceOf(s) || 'من غير سعر منشور') + ' | ' + s.id);
}

const bookable = liveSessions.filter(s => s.packages && s.packages.length);
H('الجلسات اللي فيها باقة وحجز على الموقع (' + bookable.length + ')');
for (const s of bookable) {
  const row = SEED.find(r => r.placeId === s.placeId);
  const when = row ? ' — مواعيد الحجز المسجلة: ' + dayNames(row.days) + ' من ' + clock(row.openMin) + ' لـ ' + clock(row.closeMin) : '';
  push('• ' + s.name + ' | ' + (placeOf(s).name || s.placeId) + ' | ' + priceOf(s) + when + ' | ' + SITE + '/sessions/' + s.id + '/');
}
push('');
push('الجلسات اللي مالهاش باقة مش بتظهر عليها شبكة مواعيد، والبوت ما بيديش مواعيد من عنده — بيبعت صفحة الجلسة أو المكان أو بيحوّل لمسعد.');

H('المصورين اللي على الموقع (' + new Set(liveSessions.map(s => s.photographer).filter(Boolean)).size + ')');
for (const name of new Set(liveSessions.map(s => s.photographer).filter(Boolean))) {
  const own = liveSessions.filter(s => s.photographer === name);
  push('• ' + name + ' — ' + own.length + ' جلسة على الموقع: ' + own.map(s => s.name).join('، '));
}

H('حاجات ثابتة');
push('• الموقع: ' + SITE + '/');
push('• كل الأماكن: ' + SITE + '/places/ — كل الجلسات: ' + SITE + '/sessions/');
push('• صفحة الحجز: ' + SITE + '/booking/ — أي حجز بيتعمل من صفحة الجلسة نفسها.');
push('• الأرقام مش بتتكتب في المستند ده. أي رقم بيتبعت من صفحة المكان أو من مسعد.');

const content = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';

/* --live: يقارن اللي في الريبو باللي بيتخدم فعلاً من /api/places.
   الفرق معناه إن الموقع اتغير من اللوحة والريبو لسه ما اتعملهوش سحب. */
if (process.argv.includes('--live')) {
  const res = await fetch(SITE + '/api/places');
  const api = await res.json();
  const apiIds = (api.places || []).map(p => p.id).sort();
  const repoIds = live.map(p => p.id).sort();
  const onlyApi = apiIds.filter(id => !repoIds.includes(id));
  const onlyRepo = repoIds.filter(id => !apiIds.includes(id));
  console.log(JSON.stringify({ api: apiIds.length, repo: repoIds.length, onlyApi, onlyRepo, same: !onlyApi.length && !onlyRepo.length }));
  if (onlyApi.length || onlyRepo.length) process.exitCode = 1;
}

const argOut = process.argv.indexOf('--out');
if (process.argv.includes('--routes')) {
  const routes = [...live.map(p => '/places/' + p.id + '/'), ...liveSessions.map(s => '/sessions/' + s.id + '/')];
  console.log(routes.map(r => SITE + r).join('\n'));
} else if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ fingerprint, places: live.length, sessions: liveSessions.length, bookingSessions: liveSessions.filter(x => x.packages && x.packages.length).length, chars: content.length }));
} else if (argOut > 0) {
  fs.writeFileSync(process.argv[argOut + 1], content);
  console.log(JSON.stringify({ written: process.argv[argOut + 1], fingerprint, places: live.length, sessions: liveSessions.length, chars: content.length }));
} else {
  process.stdout.write(content);
}
