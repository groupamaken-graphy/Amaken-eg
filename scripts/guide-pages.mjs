// صفحات الدليل: صفحة واحدة لكل مناسبة (الفرح، الخطوبة…)، بتتبني من الأماكن
// والجلسات المنشورة على الموقع بس — مفيش رقم ولا وصف من عندنا.
//   node scripts/guide-pages.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const src = fs.readFileSync(path.join(root, 'public/assets/js/amaken-data.js'), 'utf8');

/* نسخ الصور الصغيرة: نفس قايسة image-sizes.js اللي الموقع بيستخدمها،
   عشان أغلفة الدليل تاخد srcset بدل ما تنزّل الأصل كامل. */
const imageSizes = (() => {
  try {
    const text = fs.readFileSync(path.join(root, 'public/assets/js/image-sizes.js'), 'utf8');
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return JSON.parse(json);
  } catch { return {}; }
})();
function respAttrs(src, phoneVw, deskVw) {
  const width = imageSizes[src] || imageSizes[encodeURI(src)] || imageSizes[decodeURIComponent(src)] || 0;
  if (!width) return "";
  const base = encodeURI(decodeURIComponent(src)).replace(/\.webp$/i, "");
  return ' srcset="' + base + '.480.webp 480w, ' + base + '.960.webp 960w, ' + encodeURI(decodeURIComponent(src)) + ' ' + width + 'w" sizes="(max-width:720px) ' + phoneVw + 'vw, ' + deskVw + 'vw"';
}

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

/* الأماكن المنشورة مصدرها جدول اللوحة، زي صفحات المناطق بالظبط. */
const snapshotPath = path.join(here, 'places-published.json');
async function publishedIds() {
  try {
    const response = await fetch('https://ph.groupamaken.workers.dev/api/places', {
      headers: { 'user-agent': 'amaken-guide-pages' }
    });
    if (response.ok) {
      const data = await response.json();
      const ids = (data.places || []).map(place => place.id).filter(Boolean);
      if (ids.length) {
        fs.writeFileSync(snapshotPath, JSON.stringify(ids, null, 2) + '\n');
        return new Set(ids);
      }
    }
  } catch (error) {}
  if (fs.existsSync(snapshotPath)) return new Set(JSON.parse(fs.readFileSync(snapshotPath, 'utf8')));
  throw new Error('مش عارفين الأماكن المنشورة: مفيش اتصال بالموقع ومفيش نسخة محفوظة.');
}

const publishedFromSite = await publishedIds();
const places = literal('window.AMAKEN_DATA.placeDirectory=[').filter(place => place.published && publishedFromSite.has(place.id));
const sessions = literal('window.AMAKEN_DATA.sessions=[').filter(s => !s.hidden);
const occasions = (() => {
  const m = src.match(/window\.AMAKEN_DATA\.placeOccasions=(\{[\s\S]*?\});/);
  return m ? new Function('return ' + m[1])() : {};
})();

const exists = rel => rel && fs.existsSync(path.join(root, 'public', rel));
const esc = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const sessionsOfPlace = placeId => sessions.filter(s => s.placeId === placeId);

const coverOf = place => {
  const own = sessionsOfPlace(place.id);
  const folders = own.map(s => s.imageFolder || s.id);
  if (place.folder) folders.push(place.folder);
  for (const folder of folders) {
    const candidates = [];
    const s = own.find(x => (x.imageFolder || x.id) === folder);
    if (s && Array.isArray(s.photoFiles)) for (const f of s.photoFiles) candidates.push('/images/sessions/' + folder + '/' + f);
    candidates.push('/images/sessions/' + folder + '/cover.webp');
    candidates.push('/images/sessions/' + folder + '/01.webp');
    for (const rel of candidates) if (exists(rel)) return rel;
  }
  return '';
};

const shortArea = value => {
  const first = String(value || '').split('،')[0].replace(/\s*\d{5,7}\s*$/, '').trim();
  return first.length > 34 ? first.slice(0, 33).trim() + '…' : first;
};

const arabicList = list => {
  const items = list.filter(Boolean);
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join('، ') + '، و' + items[items.length - 1];
};

const shell = fs.readFileSync(path.join(root, 'public/about/index.html'), 'utf8');
const head = shell.slice(0, shell.indexOf('<body>') + 6);
const header = shell.slice(shell.indexOf('<header'), shell.indexOf('</header>') + 9);
const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>') + 9);
const style = (shell.match(/<style>[\s\S]*?<\/style>/) || [''])[0];

const extraStyle = `<style>
.guide-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px;margin:22px 0 0}
@media (max-width:560px){.guide-grid{grid-template-columns:repeat(2,1fr);gap:12px}.guide-card img{aspect-ratio:1/1}.guide-card h3{font-size:14px}.guide-card p{font-size:12px}.guide-card .guide-body{padding:9px 10px}}
.guide-card{display:block;border-radius:14px;overflow:hidden;background:#fffdf8;border:1px solid #e7e1d5;text-decoration:none;color:inherit}
.guide-card img,.guide-card .guide-noimg{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.guide-card .guide-noimg{display:flex;align-items:center;justify-content:center;background:#efe9dc;color:#b9ad93;font-size:34px;font-weight:700}
.guide-card .guide-body{padding:12px 14px}
.guide-card h3{margin:0 0 4px;font-size:16px}
.guide-card p{margin:0;font-size:13px;color:#6b6459}
.guide-hero{min-height:340px;margin-bottom:4px}
.guide-hero .cv-place h1{font-size:clamp(23px,3.4vw,42px)}
.guide-text{margin:22px 0 0}
.guide-text p{margin:0 0 10px;font-size:15px;line-height:1.95;color:#3f3a33}
@media (max-width:720px){.guide-text{margin-top:16px}.guide-text p{font-size:14px}}
.guide-book{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 0}
.guide-book a{padding:10px 16px;border-radius:999px;border:1px solid #d9cfb8;color:#8a6a2f;text-decoration:none;font-size:14px}
@media (max-width:720px){.guide-hero{min-height:270px}}
</style>`;

/* الدليل الوحيد دلوقتي: الفرح. أي مناسبة تانية بتتضاف هنا بنفس الشكل. */
const GUIDES = [
  {
    slug: 'wedding-places-cairo',
    occasion: 'فرح',
    h1: 'أحسن أماكن تصوير الفرح في القاهرة',
    lead: 'أماكن منشورة على أماكن بتستقبل جلسات الفرح، وفيها جلسات مصورة فعلًا. الترتيب بعدد الجلسات المصورة في كل مكان.',
    description: 'أماكن تصوير الفرح في القاهرة: فيلات وقاعات وحدائق فيها جلسات مصورة على أماكن، وكل مكان بيفتح صفحته وجلساته وحجزه.',
    cover: { src: '/images/sessions/moshir-tantawy/EMP_3388 copy.webp', pos: 'center 0%', alt: 'مدخل مسجد المشير طنطاوي بأقواسه الحجرية' }
  }
];

const built = [];
for (const guide of GUIDES) {
  const inGuide = places
    .filter(place => (occasions[place.id] || []).includes(guide.occasion))
    .map(place => ({ place, count: sessionsOfPlace(place.id).length }))
    .sort((a, b) => b.count - a.count || String(a.place.name).localeCompare(String(b.place.name), 'ar'));
  if (inGuide.length < 3) continue;

  const guideSessions = inGuide.flatMap(item => sessionsOfPlace(item.place.id));
  const bookable = guideSessions.filter(s => Array.isArray(s.packages) && s.packages.length);
  const photographers = [...new Set(guideSessions.map(s => s.photographer).filter(Boolean))];

  const lines = [];
  lines.push(inGuide.length + ' أماكن و' + guideSessions.length + ' جلسة مصورة، و' + bookable.length + ' جلسة فيها حجز على الموقع.');
  lines.push('الأماكن: ' + arabicList(inGuide.map(item => item.place.name)) + '.');
  if (photographers.length) lines.push('مصورون: ' + arabicList(photographers) + '.');

  const heroImg = guide.cover && exists(decodeURIComponent(guide.cover.src)) ? guide.cover : null;
  const hero = heroImg
    ? '<section class="cover-v2 guide-hero" style="--cv-pos:' + heroImg.pos + '">'
      + '<img class="cv-img" src="' + heroImg.src + '"' + respAttrs(heroImg.src, 100, 100) + ' alt="' + esc(heroImg.alt) + '" loading="eager" fetchpriority="high" decoding="async">'
      + '<span class="cv-veil"></span><div class="cv-copy"><div class="cv-text">'
      + '<p class="eyebrow">أماكن · دليل</p>'
      + '<div class="cv-place"><h1>' + esc(guide.h1) + '</h1></div>'
      + '</div></div></section>'
    : '';

  const cards = inGuide.map(({ place, count }) => {
    const cover = coverOf(place);
    return '<a class="guide-card" href="/places/' + encodeURIComponent(place.id) + '/">'
      + (cover ? '<img src="' + esc(cover) + '"' + respAttrs(cover, 46, 22) + ' alt="' + esc(place.name) + '" loading="lazy" decoding="async">' : '<span class="guide-noimg" aria-hidden="true">A</span>')
      + '<div class="guide-body"><h3>' + esc(place.name) + '</h3><p>' + esc(shortArea(place.area)) + (count ? ' · ' + count + (count === 1 ? ' جلسة' : ' جلسات') : '') + '</p></div></a>';
  }).join('');

  /* نفس مسار الحجز: اللينكات بتفتح صفحات المكان والجلسة اللي فيها زرار الحجز نفسه. */
  const bookLinks = bookable.slice(0, 6).map(s => '<a href="/sessions/' + encodeURIComponent(s.id) + '/">احجز ' + esc(s.name) + '</a>').join('');

  const page = head
    .replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(guide.h1) + ' | Amaken</title>')
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(guide.description) + '">')
    .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/guides/' + guide.slug + '/">')
    .replace('</head>', style + extraStyle + '\n</head>')
    + '\n' + header
    + '\n' + hero + '\n'
    + '<main class="about-page">\n'
    + '<div class="guide-text">' + [guide.lead].concat(lines).map(line => '<p>' + esc(line) + '</p>').join('') + '</div>\n'
    + (bookLinks ? '<div class="guide-book">' + bookLinks + '</div>\n' : '')
    + '<h2>الأماكن</h2>\n'
    + '<div class="guide-grid">' + cards + '</div>\n'
    + '<div class="about-links"><a href="/places/">كل الأماكن</a><a class="ghost" href="/areas/">كل المناطق</a><a class="ghost" href="/about/">عن المشروع</a></div>\n'
    + '</main>\n'
    + footer + '\n</body>\n</html>\n';
  const dir = path.join(root, 'public', 'guides', guide.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  built.push({ slug: guide.slug, places: inGuide.length, sessions: guideSessions.length, bookable: bookable.length });
}

console.log(JSON.stringify({ guides: built }, null, 1));
