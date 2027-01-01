// موك أب صفحة «أخبار أماكن التصوير» على /news/ + صفحة لكل خبر.
// كل المحتوى متولّد من بيانات الموقع نفسها (أماكن، جلسات، مصورين) — مفيش رقم أو تاريخ متألف.
//   node scripts/news-pages.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const src = fs.readFileSync(path.join(root, 'public/assets/js/amaken-data.js'), 'utf8');

function literal(marker) {
  const i = src.indexOf(marker);
  const open = src.indexOf('[', i);
  let depth = 0, quote = null, esc = false, end = -1;
  for (let k = open; k < src.length; k++) {
    const c = src[k];
    if (quote) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '[') depth++; else if (c === ']') { depth--; if (!depth) { end = k; break; } }
  }
  return new Function('return ' + src.slice(open, end + 1))();
}
const snapshotPath = path.join(here, 'places-published.json');
async function publishedIds() {
  try {
    const r = await fetch('https://ph.groupamaken.workers.dev/api/places', { headers: { 'user-agent': 'amaken-news' } });
    if (r.ok) { const d = await r.json(); const ids = (d.places || []).map(p => p.id).filter(Boolean); if (ids.length) { fs.writeFileSync(snapshotPath, JSON.stringify(ids, null, 2) + '\n'); return new Set(ids); } }
  } catch {}
  if (fs.existsSync(snapshotPath)) return new Set(JSON.parse(fs.readFileSync(snapshotPath, 'utf8')));
  throw new Error('مفيش بيانات أماكن');
}
const published = await publishedIds();
const places = literal('window.AMAKEN_DATA.placeDirectory=[').filter(p => p.published && published.has(p.id));
const sessions = literal('window.AMAKEN_DATA.sessions=[').filter(s => !s.hidden);
const appSrc = fs.readFileSync(path.join(root, 'public/assets/js/app.js'), 'utf8');
const newSessionIds = (appSrc.match(/const newSessionIds=\[([^\]]*)\]/) || [])[1] || '';
const NEW_SESSIONS = (new Function('return [' + newSessionIds + ']'))();
const exists = rel => rel && fs.existsSync(path.join(root, 'public', rel));
const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const TODAY = '١ يناير ٢٠٢٧';
const sessionsOf = id => sessions.filter(s => s.placeId === id);
const prices = list => list.flatMap(x => (x.packages || []).map(p => Number(String(p.price || '').replace(/[^\d.]/g, '')))).filter(n => n > 0);
const coverOf = place => {
  const own = sessionsOf(place.id);
  const folders = own.map(s => s.imageFolder || s.id);
  if (place.folder) folders.push(place.folder);
  for (const folder of folders) {
    for (const rel of ['/images/sessions/' + folder + '/cover.webp', '/images/sessions/' + folder + '/01.webp']) if (exists(rel)) return rel;
    const s = own.find(x => (x.imageFolder || x.id) === folder);
    if (s && Array.isArray(s.photoFiles)) for (const f of s.photoFiles) { const rel = '/images/sessions/' + folder + '/' + f; if (exists(rel)) return rel; }
  }
  return '';
};
const galleryOf = place => {
  const own = sessionsOf(place.id);
  const out = [];
  for (const s of own) {
    const folder = s.imageFolder || s.id;
    for (const f of (s.photoFiles || []).slice(0, 2)) { const rel = '/images/sessions/' + folder + '/' + f; if (exists(rel)) out.push(rel); }
    if (out.length >= 3) break;
  }
  return out.slice(0, 3);
};

/* ---------- الأخبار من بيانات حقيقية ---------- */
const items = [];
/* ١) أماكن بقت متاحة للحجز: المكان اللي فيه باقات على الموقع. */
places.filter(p => prices(sessionsOf(p.id)).length).slice(0, 3).forEach(p => {
  const min = Math.min(...prices(sessionsOf(p.id)));
  const n = sessionsOf(p.id).length;
  items.push({
    type: 'متاح للحجز',
    slug: 'booking-' + p.id,
    title: p.name + ' بقى متاح للحجز على أماكن',
    excerpt: 'تقدر تحجز جلسة تصوير في ' + p.name + ' من الموقع مباشرة، من ' + min + ' جنيه، والميعاد بيتأكد مع المصور.',
    place: p.id, session: '',
    body: [
      p.name + ' من الأماكن اللي عليها حجز على أماكن: ' + n + (n === 1 ? ' جلسة مصورة' : ' جلسات مصورة') + ' في المكان ده.',
      'أقل باقة في المكان بتبدأ من ' + min + ' جنيه، والسعر بيشمل المصور والمكان مع بعض.',
      String(p.description || '').trim(),
      'الحجز بيتم من صفحة المكان أو صفحة الجلسة، والطلب بيوصل للمصور أو فريق المكان.'
    ].filter(Boolean)
  });
});
/* ٢) جلسات جديدة: من قايمة «جديد» اللي على الموقع. */
NEW_SESSIONS.slice(0, 3).forEach(id => {
  const s = sessions.find(x => x.id === id);
  if (!s) return;
  const place = places.find(p => p.id === s.placeId);
  items.push({
    type: 'جلسات جديدة',
    slug: 'session-' + id,
    title: 'جلسة جديدة: ' + (s.name || '') + (place ? ' في ' + place.name : ''),
    excerpt: 'جلسة مصورة على أماكن، صورها من المكان نفسه — تقدر تفتح الجلسة كاملة وتشوف كل الصور.',
    place: s.placeId, session: id,
    body: [
      'جلسة ' + (s.name || '') + ' اتضافت على أماكن، وصورها من ' + (place ? place.name : 'المكان') + '.',
      'المصور: ' + (s.photographer || '') + '.',
      place ? 'المكان في ' + String(place.area || '').split('،').slice(0, 2).join('،') + '.' : '',
      'تقدر تفتح الجلسة كاملة من صفحتها وتشوف كل الصور.'
    ].filter(Boolean)
  });
});
/* ٣) مصورين: عدد الجلسات والأماكن لكل مصور على الموقع. */
const photographers = {};
sessions.forEach(s => { if (s.photographer) { photographers[s.photographer] = photographers[s.photographer] || { n: 0, places: new Set() }; photographers[s.photographer].n++; photographers[s.photographer].places.add(s.placeId); } });
Object.entries(photographers).filter(([name]) => !/فريق/.test(name)).slice(0, 2).forEach(([name, info], pIndex) => {
  const p = places.find(x => sessionsOf(x.id).some(s => s.photographer === name));
  items.push({
    type: 'مصورين',
    slug: 'photographer-' + (pIndex + 1),
    title: 'المصور ' + name + ' على أماكن',
    excerpt: info.n + ' جلسة مصورة في ' + info.places.size + ' مكان على الموقع، وكل جلسة بصورها.',
    place: p ? p.id : '', session: '',
    body: [
      'المصور ' + name + ' عنده ' + info.n + ' جلسة منشورة على أماكن.',
      'الجلسات مصورة في ' + info.places.size + ' مكان.',
      'كل جلسة ليها صفحة كاملة بالصور وبيانات المكان.'
    ]
  });
});
/* ٤) بيانات المكان: رسوم الدخول وتليفون الحجز — بس للأماكن اللي بياناتها مكتوبة عندنا.
   المصدر المكتوب: مستند «تفاصيل الأماكن من مسعد» — رسالة مسعد في الشات، ١ يناير ٢٠٢٧.
   أي مكان مش في القايمة دي: مفيش خبر بيانات مكان، ومفيش سطر فاضي. */
const PLACE_DATA = {
  'qasr-place': {
    fees: '٨٠٠ جنيه طول أيام الأسبوع، و١٠٠٠ جنيه الخميس والجمعة',
    feesLine: 'الدخول ٨٠٠ جنيه طول أيام الأسبوع، و١٠٠٠ جنيه يوم الخميس والجمعة.',
    includes: 'الرسوم شاملة العروسين والمصور والمساعد وفردين فري.',
    phones: ['01029112998', '01127909700'],
    source: 'بيانات فريق أماكن',
    date: '١ يناير ٢٠٢٧'
  },
  'laura-place': {
    fees: '',
    feesLine: '',
    includes: 'رسوم دخول القاعة لسه مش معلنة، ولما توصل هتتنشر بتاريخها.',
    phones: ['01095803694'],
    source: 'بيانات فريق أماكن',
    date: '١ يناير ٢٠٢٧'
  }
};
places.filter(p => PLACE_DATA[p.id]).forEach(p => {
  const d = PLACE_DATA[p.id];
  const facts = [];
  if (d.fees) facts.push({ label: 'رسوم الدخول', value: d.fees });
  if (d.phones.length) facts.push({ label: d.phones.length > 1 ? 'تليفونات الحجز' : 'تليفون الحجز', value: d.phones.join(' — '), tels: d.phones });
  items.push({
    type: 'بيانات المكان',
    slug: 'place-data-' + p.id,
    title: d.fees ? 'رسوم دخول ' + p.name + ' وتليفون الحجز' : 'تليفون حجز ' + p.name,
    excerpt: d.fees
      ? 'الدخول ' + d.fees + ' — شاملة العروسين والمصور والمساعد، ومعاها تليفونات الحجز.'
      : 'تليفون الحجز المباشر لـ' + p.name + ' — والرسوم لسه مش معلنة.',
    place: p.id, session: '',
    facts,
    body: [
      d.feesLine || (p.name + ' في ' + String(p.area || '').split('،').slice(0, 2).join('،') + '.'),
      d.includes,
      'المعلومات دي بتنزل بتاريخها، ولو الرسوم اتغيرت الخبر الجديد بيكمّل والقديم بيفضل بتاريخه.'
    ].filter(Boolean),
    source: d.source, sourceDate: d.date
  });
});
/* ٤) أرقام الشهر: أعداد حقيقية من الموقع. */
items.push({
  type: 'أرقام الشهر',
  slug: 'numbers',
  title: 'أرقام أماكن النهاردة: ' + places.length + ' مكان و' + sessions.length + ' جلسة',
  excerpt: 'الأرقام اللي على الموقع دلوقتي: أماكن، جلسات، ومصورين — من غير أي رقم تقديري.',
  place: '', session: '',
  body: [
    'على أماكن دلوقتي ' + places.length + ' مكان منشور.',
    'و' + sessions.length + ' جلسة مصورة منشورة.',
    'و' + Object.keys(photographers).length + ' مصور وفريق تصوير.',
    'كل رقم هنا محسوب من بيانات الموقع نفسه.'
  ]
});
items.forEach((it, i) => { it.date = TODAY; it.index = i; });
const imageOf = it => {
  if (it.session) { const s = sessions.find(x => x.id === it.session); const folder = s && (s.imageFolder || s.id); if (folder) for (const f of ['cover.webp', '01.webp']) { const rel = '/images/sessions/' + folder + '/' + f; if (exists(rel)) return rel; } }
  const p = places.find(x => x.id === it.place);
  return p ? coverOf(p) : '';
};

/* ---------- الشل ---------- */
const shell = fs.readFileSync(path.join(root, 'public/about/index.html'), 'utf8');
const head = shell.slice(0, shell.indexOf('<body>') + 6);
const header = shell.slice(shell.indexOf('<header'), shell.indexOf('</header>') + 9);
const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>') + 9);
const style = (shell.match(/<style>[\s\S]*?<\/style>/) || [''])[0];

const css = `<style>
.nw-wrap{max-width:1080px;margin:0 auto;padding:26px 16px 50px}
.nw-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 14px}
.nw-head h1{margin:0;font-size:clamp(22px,3vw,32px)}
.nw-note{margin:0;font-size:12.5px;color:#6b6459}
.nw-chips{display:flex;gap:8px;overflow:auto;padding:2px 0 10px}
.nw-chip{flex:none;padding:8px 14px;border-radius:999px;border:1px solid #ddd2bd;background:#fffdf8;color:#6b6459;font:600 13px/1 "Cairo",sans-serif;cursor:pointer}
.nw-chip.is-on{background:#8a6a2f;border-color:#8a6a2f;color:#fff}
.nw-hero{display:block;position:relative;border-radius:16px;overflow:hidden;margin:6px 0 18px;text-decoration:none;color:#fff;aspect-ratio:16/9}
.nw-hero img{width:100%;height:100%;object-fit:cover;display:block}
.nw-hero .nw-hero-copy{position:absolute;inset:auto 0 0 0;padding:16px;background:linear-gradient(0deg,rgba(12,10,7,.9),rgba(12,10,7,.25) 70%,transparent)}
.nw-hero h2{margin:6px 0 6px;font-size:clamp(18px,2.4vw,26px);line-height:1.3}
.nw-hero p{margin:0;font-size:13px;line-height:1.7;color:#f2ead9}
.nw-type{display:inline-block;padding:3px 10px;border-radius:999px;font:700 11.5px/1.6 "Cairo",sans-serif;background:#8a6a2f;color:#fff}
.nw-type.t-sessions{background:#3f6b3c}
.nw-type.t-photographers{background:#2f5a74}
.nw-type.t-numbers{background:#6b4a74}
.nw-type.t-booking{background:#8a6a2f}
.nw-type.t-placedata{background:#5a5445}
.nw-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media(min-width:721px){.nw-grid{grid-template-columns:repeat(3,1fr);gap:16px}}
.nw-card{display:block;background:#fffdf8;border:1px solid #e7e1d5;border-radius:14px;overflow:hidden;text-decoration:none;color:inherit}
.nw-card img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}
.nw-body{padding:9px 11px 11px}
.nw-card h3{margin:6px 0 4px;font-size:13.5px;line-height:1.35}
.nw-card p{margin:0;font-size:12px;line-height:1.6;color:#6b6459}
.nw-meta{display:flex;gap:8px;align-items:center;margin:7px 0 0;font-size:11.5px;color:#8a8275}
.nw-empty{padding:24px;text-align:center;color:#6b6459;font-size:14px}
/* صفحة الخبر */
.nw-art{max-width:760px;margin:0 auto;padding:22px 16px 50px}
.nw-cover{border-radius:16px;overflow:hidden;margin:12px 0 16px}
.nw-cover img{width:100%;display:block;aspect-ratio:16/9;object-fit:cover}
.nw-art h1{font-size:clamp(22px,3vw,30px);margin:8px 0 10px;line-height:1.35}
.nw-art .nw-bodytext p{font-size:15px;line-height:2;margin:0 0 12px;color:#3f3a33}
.nw-art .nw-shots{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}
.nw-art .nw-shots img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;display:block}
.nw-facts{margin:14px 0 16px;border:1px solid #e7e1d5;border-radius:14px;background:#fffdf8;overflow:hidden}
.nw-fact{display:flex;justify-content:space-between;gap:12px;padding:11px 14px;border-bottom:1px solid #efe9dc;font-size:14px}
.nw-fact:last-child{border-bottom:0}
.nw-fact-l{color:#6b6459;font-weight:700;flex:none}
.nw-fact-v{color:#2f2a23;text-align:left}
.nw-fact-v a{color:#8a6a2f;font-weight:700;text-decoration:none}
.nw-src{margin:14px 0 0;font-size:12px;color:#8a8275;line-height:1.8}
.nw-cta{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:18px 0 0;padding:14px 16px;border:1px solid #e7e1d5;border-radius:14px;background:#fffdf8;text-decoration:none;color:inherit}
.nw-cta b{font-size:15px}
.nw-cta span{font-size:12.5px;color:#6b6459}
.nw-more{margin:26px 0 0}
.nw-more h2{font-size:18px;margin:0 0 10px}
</style>`;

const base = 'https://ph.groupamaken.workers.dev';
const page = (title, description, canonical, bodyHtml, jsonld) => head
  .replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(title) + '</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(description) + '">')
  .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + canonical + '">')
  .replace('</head>', style + css + (jsonld ? '<script type="application/ld+json">' + JSON.stringify(jsonld) + '</script>' : '') + '\n</head>')
  + '\n' + header + '\n' + bodyHtml + '\n' + footer + '\n</body>\n</html>\n';

/* ---------- صفحة الأخبار ---------- */
const typeClass = t => t === 'جلسات جديدة' ? 't-sessions' : t === 'مصورين' ? 't-photographers' : t === 'أرقام الشهر' ? 't-numbers' : t === 'بيانات المكان' ? 't-placedata' : 't-booking';
const hero = items[0];
const heroImg = imageOf(hero);
const cardOf = it => {
  const img = imageOf(it);
  return '<a class="nw-card" href="/news/' + encodeURIComponent(it.slug) + '/" data-type="' + esc(it.type) + '">'
    + (img ? '<img src="' + esc(img) + '" alt="' + esc(it.title) + '" loading="lazy" decoding="async">' : '')
    + '<div class="nw-body"><span class="nw-type ' + typeClass(it.type) + '">' + esc(it.type) + '</span>'
    + '<h3>' + esc(it.title) + '</h3><p>' + esc(it.excerpt) + '</p>'
    + '<div class="nw-meta"><span>' + esc(it.date) + '</span>' + (it.place ? '<span>·</span><span>' + esc((places.find(p => p.id === it.place) || {}).name || '') + '</span>' : '') + '</div>'
    + '</div></a>';
};
const types = ['الكل', ...new Set(items.map(i => i.type))];
const indexBody = '<main class="nw-wrap">'
  + '<div class="nw-head"><h1>أخبار أماكن التصوير</h1><p class="nw-note">موك أب — المحتوى متولّد من بيانات الموقع</p></div>'
  + '<div class="nw-chips" role="group" aria-label="فلترة الأخبار">' + types.map((t, i) => '<button type="button" class="nw-chip' + (i === 0 ? ' is-on' : '') + '" data-nw="' + esc(t) + '" aria-pressed="' + (i === 0) + '">' + esc(t) + '</button>').join('') + '</div>'
  + '<a class="nw-hero" href="/news/' + encodeURIComponent(hero.slug) + '/">'
  + (heroImg ? '<img src="' + esc(heroImg) + '" alt="' + esc(hero.title) + '" loading="eager" fetchpriority="high">' : '')
  + '<span class="nw-hero-copy"><span class="nw-type ' + typeClass(hero.type) + '">' + esc(hero.type) + '</span><h2>' + esc(hero.title) + '</h2><p>' + esc(hero.excerpt) + '</p></span></a>'
  + '<div class="nw-grid" id="nwGrid">' + items.slice(1).map(cardOf).join('') + '</div>'
  + '<p class="nw-empty" id="nwEmpty" hidden>مفيش أخبار في الفلتر ده لسه.</p>'
  + '</main>'
  + `<script>(function(){var chips=[].slice.call(document.querySelectorAll('.nw-chip'));var cards=[].slice.call(document.querySelectorAll('#nwGrid .nw-card'));var empty=document.getElementById('nwEmpty');chips.forEach(function(c){c.addEventListener('click',function(){chips.forEach(function(x){x.classList.remove('is-on');x.setAttribute('aria-pressed','false');});c.classList.add('is-on');c.setAttribute('aria-pressed','true');var t=c.getAttribute('data-nw');var shown=0;cards.forEach(function(k){var ok=(t==='الكل'||k.getAttribute('data-type')===t);k.hidden=!ok;if(ok)shown++;});empty.hidden=shown>0;});});})();</script>`;

const indexJsonLd = {
  '@context': 'https://schema.org', '@type': 'CollectionPage',
  name: 'أخبار أماكن التصوير', url: base + '/news/',
  description: 'أخبار أماكن التصوير: أماكن جديدة، جلسات جديدة، مصورين، وأرقام الشهر.',
  hasPart: items.map(it => ({ '@type': 'Article', headline: it.title, url: base + '/news/' + encodeURIComponent(it.slug) + '/', datePublished: '2027-01-01' }))
};
const dir = path.join(root, 'public', 'news');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'index.html'), page('أخبار أماكن التصوير | Amaken', 'أخبار أماكن التصوير: أماكن بقت متاحة للحجز، جلسات جديدة، مصورين، وأرقام الموقع.', base + '/news/', indexBody, indexJsonLd));

/* ---------- صفحة كل خبر ---------- */
for (const it of items) {
  const img = imageOf(it);
  const p = places.find(x => x.id === it.place);
  const shots = p ? galleryOf(p) : [];
  const others = items.filter(x => x.slug !== it.slug).slice(0, 3);
  const ctaHref = it.session ? '/sessions/' + it.session + '/' : (it.place ? '/places/' + it.place + '/' : '/places/');
  const ctaLabel = it.session ? 'افتح الجلسة كاملة' : (it.place ? 'افتح صفحة المكان' : 'كل الأماكن');
  const body = '<main class="nw-art">'
    + '<span class="nw-type ' + typeClass(it.type) + '">' + esc(it.type) + '</span>'
    + '<h1>' + esc(it.title) + '</h1>'
    + '<p class="nw-meta"><span>' + esc(it.date) + '</span>' + (p ? '<span>·</span><span>' + esc(p.name) + '</span>' : '') + '</p>'
    + (img ? '<div class="nw-cover"><img src="' + esc(img) + '" alt="' + esc(it.title) + '" loading="eager" fetchpriority="high"></div>' : '')
    + (it.facts && it.facts.length ? '<div class="nw-facts">' + it.facts.map(f => '<div class="nw-fact"><span class="nw-fact-l">' + esc(f.label) + '</span>' + (f.tels ? '<span class="nw-fact-v">' + f.tels.map(t => '<a href="tel:+2' + esc(t) + '" dir="ltr">' + esc(t) + '</a>').join('<span class="nw-sep"> — </span>') + '</span>' : '<span class="nw-fact-v">' + esc(f.value) + '</span>') + '</div>').join('') + '</div>' : '')
    + '<div class="nw-bodytext">' + it.body.map(t => '<p>' + esc(t) + '</p>').join('') + '</div>'
    + (it.source ? '<p class="nw-src">آخر تحديث للبيانات: ' + esc(it.sourceDate) + ' · المصدر: ' + esc(it.source) + '</p>' : '')
    + (shots.length ? '<div class="nw-shots">' + shots.map(s => '<img src="' + esc(s) + '" alt="' + esc((p && p.name) || '') + '" loading="lazy" decoding="async">').join('') + '</div>' : '')
    + '<a class="nw-cta" href="' + ctaHref + '"><b>' + ctaLabel + '</b><span>' + esc((p && p.name) || 'أماكن') + ' ←</span></a>'
    + '<section class="nw-more"><h2>أخبار تانية</h2><div class="nw-grid">' + others.map(cardOf).join('') + '</div></section>'
    + '</main>';
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: it.title, description: it.excerpt,
    datePublished: '2027-01-01', dateModified: '2027-01-01',
    inLanguage: 'ar', mainEntityOfPage: base + '/news/' + encodeURIComponent(it.slug) + '/',
    image: img ? [base + img] : undefined,
    publisher: { '@type': 'Organization', name: 'Amaken', url: base + '/' },
    articleSection: it.type
  };
  const d = path.join(dir, it.slug);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'index.html'), page(it.title + ' | Amaken', it.excerpt, base + '/news/' + encodeURIComponent(it.slug) + '/', body, jsonld));
}
console.log(JSON.stringify({ items: items.length, types, slugs: items.map(i => i.slug) }, null, 1));
