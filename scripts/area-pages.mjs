// صفحات المناطق: صفحة لكل منطقة فيها مكانين منشورين على الأقل.
// بتتبني من بيانات الأماكن نفسها، والربط من صفحة «كل الأماكن».
//   node scripts/area-pages.mjs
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

const places = literal('window.AMAKEN_DATA.placeDirectory=[');
const sessions = literal('window.AMAKEN_DATA.sessions=[');

// المناطق: اسم المنطقة، وصف قصير، والمحافظات/الكلمات اللي بتحدد أماكنها.
const AREAS = [
  {
    slug: 'maadi',
    name: 'المعادي',
    lead: 'أماكن تصوير على كورنيش المعادي وجزيرته، من الفنادق لقاعات المناسبات.',
    match: /المعادي|معادي/
  },
  {
    slug: 'nasr-city',
    name: 'مدينة نصر',
    lead: 'أماكن تصوير في مدينة نصر، مسجد وقاعة وبلازا في نفس المنطقة.',
    match: /مدينة نصر/
  },
  {
    slug: 'giza',
    name: 'الجيزة وأوسيم',
    lead: 'أماكن تصوير في الجيزة وأوسيم على طرف النيل، فيلات وقاعات وحدائق.',
    match: /الجيزة|أوسيم|الحرانية|الحرانية/
  }
];

const published = places.filter(p => p.published);
const publishedSessions = sessions.filter(s => !s.hidden);

function sessionsOfPlace(placeId) {
  return publishedSessions.filter(s => s.placeId === placeId);
}

const coverOf = place => {
  const own = sessionsOfPlace(place.id);
  if (own.length) {
    const s = own[0];
    const folder = s.imageFolder || s.id;
    const file = (s.photoFiles || [])[0] || 'cover.webp';
    return `/images/sessions/${folder}/${file}`;
  }
  return place.folder ? `/images/sessions/${place.folder}/cover.webp` : '';
};

const shortArea = value => {
  const first = String(value || '').split('،')[0].replace(/\s*\d{5,7}\s*$/, '').trim();
  return first.length > 34 ? first.slice(0, 33).trim() + '…' : first;
};

const esc = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const shell = fs.readFileSync(path.join(root, 'public/about/index.html'), 'utf8');
const head = shell.slice(0, shell.indexOf('<body>') + 6);
const header = shell.slice(shell.indexOf('<header'), shell.indexOf('</header>') + 9);
const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>') + 9);
const style = (shell.match(/<style>[\s\S]*?<\/style>/) || [''])[0];

const extraStyle = `<style>
.area-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px;margin:22px 0 0}
@media (max-width:560px){.area-grid{grid-template-columns:repeat(2,1fr);gap:12px}.area-card img{aspect-ratio:1/1}.area-card h3{font-size:14px}.area-card p{font-size:12px}.area-card .area-body{padding:9px 10px}}
.area-card{display:block;border-radius:14px;overflow:hidden;background:#fffdf8;border:1px solid #e7e1d5;text-decoration:none;color:inherit}
.area-card img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.area-card .area-body{padding:12px 14px}
.area-card h3{margin:0 0 4px;font-size:16px}
.area-card p{margin:0;font-size:13px;color:#6b6459}
.area-list{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 0}
.area-list a{padding:9px 16px;border-radius:999px;border:1px solid #d9cfb8;color:#8a6a2f;text-decoration:none;font-size:14px}
</style>`;

const built = [];
for (const area of AREAS) {
  const inArea = published.filter(p => area.match.test(p.area || '') || area.match.test(p.name || ''));
  if (inArea.length < 2) continue;
  const cards = inArea.map(p => {
    const cover = coverOf(p);
    const count = sessionsOfPlace(p.id).length;
    return '<a class="area-card" href="/places/' + encodeURIComponent(p.id) + '/">'
      + (cover ? '<img src="' + esc(cover) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '')
      + '<div class="area-body"><h3>' + esc(p.name) + '</h3><p>' + esc(shortArea(p.area)) + (count ? ' · ' + count + (count === 1 ? ' جلسة' : ' جلسات') : '') + '</p></div></a>';
  }).join('');
  const page = head
    .replace(/<title>[\s\S]*?<\/title>/, '<title>أماكن تصوير في ' + esc(area.name) + ' | Amaken</title>')
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(area.lead) + '">')
    .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/areas/' + area.slug + '/">')
    .replace('</head>', style + extraStyle + '\n</head>')
    + '\n' + header
    + '\n<main class="about-page">\n<h1>أماكن تصوير في ' + esc(area.name) + '</h1>\n<p class="about-lead">' + esc(area.lead) + '</p>\n'
    + '<div class="area-grid">' + cards + '</div>\n'
    + '<div class="about-links"><a href="/places/">كل الأماكن</a><a class="ghost" href="/areas/">كل المناطق</a><a class="ghost" href="/about/">عن المشروع</a></div>\n</main>\n'
    + footer + '\n</body>\n</html>\n';
  const dir = path.join(root, 'public', 'areas', area.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  built.push({ slug: area.slug, places: inArea.length });
}

// صفحة فهرس المناطق
const indexCards = built.map(b => {
  const area = AREAS.find(a => a.slug === b.slug);
  return '<a class="area-card" href="/areas/' + b.slug + '/"><div class="area-body"><h3>' + esc(area.name) + '</h3><p>' + b.places + ' أماكن</p></div></a>';
}).join('');
const indexPage = head
  .replace(/<title>[\s\S]*?<\/title>/, '<title>أماكن التصوير حسب المنطقة | Amaken</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="أماكن التصوير في مصر مرتبة حسب المنطقة: المعادي، مدينة نصر، الجيزة وغيرها.">')
  .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/areas/">')
  .replace('</head>', style + extraStyle + '\n</head>')
  + '\n' + header
  + '\n<main class="about-page">\n<h1>أماكن التصوير حسب المنطقة</h1>\n<p class="about-lead">اختار المنطقة اللي بتدور فيها، وشوف الأماكن والجلسات اللي فيها.</p>\n'
  + '<div class="area-grid">' + indexCards + '</div>\n'
  + '<div class="about-links"><a href="/places/">كل الأماكن</a><a class="ghost" href="/about/">عن المشروع</a></div>\n</main>\n'
  + footer + '\n</body>\n</html>\n';
fs.mkdirSync(path.join(root, 'public', 'areas'), { recursive: true });
fs.writeFileSync(path.join(root, 'public', 'areas', 'index.html'), indexPage);

console.log(JSON.stringify({ areas: built }, null, 1));
