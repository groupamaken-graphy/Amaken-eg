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

/* اسم الجلسة من غير اسم المكان: «مسجد المشير — الغروب» → «الغروب» */
const shortSession = (name, placeName) => {
  let out = String(name || '').trim();
  const pn = String(placeName || '').trim();
  if (pn && out.indexOf(pn) === 0) out = out.slice(pn.length).replace(/^[\s—–\-·:،]+/, '').trim();
  if (/\sat\s/i.test(out)) out = out.split(/\sat\s/i)[0].trim();
  if (out === pn) out = '';
  return out;
};

const shortArea = value => {
  const first = String(value || '').split(/[،–—\-·]/)[0].replace(/\s*\d{5,7}\s*$/, '').trim();
  return first.length > 30 ? first.slice(0, 29).trim() + '…' : first;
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
const audienceBand = shell.slice(shell.indexOf('<section class=\"audience-band\"'), shell.indexOf('</section>', shell.indexOf('<section class=\"audience-band\"')) + 10);
const style = (shell.match(/<style>[\s\S]*?<\/style>/) || [''])[0];

const extraStyle = `<style>
.gp-intro{margin:20px 0 0;display:grid;gap:12px}
.about-page .gp-lead{margin:0;font-size:15px;line-height:1.95;color:#3f3a33}
.gp-note{display:flex;gap:10px;align-items:flex-start;background:#f8f2e4;border:1px solid #e6d9bd;border-radius:14px;padding:12px 14px}
.gp-note svg{flex:none;margin-top:2px;color:#8a6a2f}
.gp-note strong{display:block;font-size:14px;color:#6d5220;margin:0 0 3px;font-weight:700}
.gp-note span{display:block;font-size:13px;line-height:1.85;color:#5a5347}
.gp-h2{display:flex;align-items:center;gap:8px}
.gp-count{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:22px;padding:0 8px;border-radius:999px;background:#f0e7d4;color:#8a6a2f;font-size:13px;font-weight:700}
.gp-list{display:grid;grid-template-columns:1fr;gap:12px;margin:14px 0 0}
@media (min-width:720px){.gp-list{grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}}
.gp-card{display:flex;align-items:stretch;background:#fffdf8;border:1px solid #e7e1d5;border-radius:16px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:0 1px 2px rgba(58,48,30,.04)}
.gp-card img,.gp-card .gp-noimg{width:112px;flex:none;object-fit:cover;display:block}
@media (min-width:720px){.gp-card{flex-direction:column}.gp-card img,.gp-card .gp-noimg{width:100%;aspect-ratio:4/3}}
.gp-card .gp-noimg{display:flex;align-items:center;justify-content:center;background:#efe9dc;color:#b9ad93;font-size:32px;font-weight:700}
.gp-body{display:flex;flex-direction:column;justify-content:center;gap:4px;padding:12px 14px;min-width:0}
.gp-name{font-size:16px;font-weight:700;line-height:1.35}
.gp-area{font-size:13px;color:#6b6459;line-height:1.5}
.gp-sessions{font-size:13px;color:#8a6a2f;line-height:1.6}
.gp-cta{margin-top:4px;align-self:flex-start;padding:6px 12px;border:1px solid #d9cfb8;border-radius:999px;font-size:13px;font-weight:700;color:#8a6a2f;display:inline-flex;align-items:center;gap:6px;background:#fff}
.guide-hero .cv-copy{padding-bottom:24px}
@media (max-width:720px){.about-page .gp-lead{font-size:14.5px}}
.guide-hero{min-height:340px;margin-bottom:4px}
.guide-hero .cv-place h1{font-size:clamp(23px,3.4vw,42px)}
.guide-text{margin:22px 0 0}
.guide-text p{margin:0 0 10px;font-size:15px;line-height:1.95;color:#3f3a33}
@media (max-width:720px){.guide-text{margin-top:16px}.guide-text p{font-size:14px}}
@media (max-width:720px){.guide-hero{min-height:270px}}
</style>`;

/* الدليل الوحيد دلوقتي: الفرح. أي مناسبة تانية بتتضاف هنا بنفس الشكل. */
const GUIDES = [
  {
    slug: 'wedding-places-cairo',
    occasion: 'فرح',
    h1: 'أحسن أماكن تصوير الفرح في القاهرة',
    lead: 'أماكن بتستقبل جلسات فرح، وفيها جلسات مصورة فعلًا على أماكن. الترتيب بعدد الجلسات المصورة في كل مكان.',
    note: 'لما تحجز من أماكن بتحجز جلسة تصوير كاملة بسعر واحد: المصور والمكان مع بعض. مش حجز مكان لوحده.',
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


  const heroImg = guide.cover && exists(decodeURIComponent(guide.cover.src)) ? guide.cover : null;
  const hero = heroImg
    ? '<section class="cover-v2 guide-hero" style="--cv-pos:' + heroImg.pos + '">'
      + '<img class="cv-img" src="' + heroImg.src + '"' + respAttrs(heroImg.src, 100, 100) + ' alt="' + esc(heroImg.alt) + '" loading="eager" fetchpriority="high" decoding="async">'
      + '<span class="cv-veil"></span><div class="cv-copy"><div class="cv-text">'
      + '<p class="eyebrow">أماكن · دليل</p>'
      + '<div class="cv-place"><h1>' + esc(guide.h1) + '</h1></div>'
      + '</div></div></section>'
    : '';

  /* زرار واحد لكل مكان: الكارت نفسه لينك واحد لصفحة المكان، والجلسات سطر واحد جواه.
     مفيش زرار لكل جلسة — الجلسة بتتختار جوه صفحة المكان. */
  const arrow = '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const cards = inGuide.map(({ place, count }) => {
    const cover = coverOf(place);
    const own = sessionsOfPlace(place.id);
    const bookableHere = own.filter(x => Array.isArray(x.packages) && x.packages.length);
    const variants = [...new Set(own.map(x => shortSession(x.name, place.name)).filter(Boolean))];
    /* سطر واحد بس، وبس لما المكان فيه أكتر من جلسة: أسماء الجلسات لو كلها ليها اسم مختلف،
       وإلا العدد لوحده. الأماكن اللي فيها جلسة واحدة مش بتاخد سطر — الاسم فوق كفاية. */
    const sessionLine = count > 1
      ? (variants.length >= 2 && variants.length >= count - 1
        ? count + ' جلسات: ' + variants.slice(0, 3).join(' · ')
        : count + ' جلسات مصورة')
      : '';
    const href = '/places/' + encodeURIComponent(place.id) + '/' + (bookableHere.length ? '#sessions' : '');
    return '<a class="gp-card" href="' + href + '">'
      + (cover ? '<img src="' + esc(cover) + '"' + respAttrs(cover, 27, 22) + ' alt="' + esc(place.name) + '" loading="lazy" decoding="async">' : '<span class="gp-noimg" aria-hidden="true">A</span>')
      + '<span class="gp-body"><span class="gp-name">' + esc(place.name) + '</span>'
      + '<span class="gp-area">' + esc(shortArea(place.area)) + '</span>'
      + (sessionLine ? '<span class="gp-sessions">' + esc(sessionLine) + '</span>' : '')
      + '<span class="gp-cta">' + (bookableHere.length ? 'احجز جلسة' : 'شوف الجلسات') + arrow + '</span>'
      + '</span></a>';
  }).join('');

  const page = head
    .replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(guide.h1) + ' | Amaken</title>')
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(guide.description) + '">')
    .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/guides/' + guide.slug + '/">')
    .replace('</head>', style + extraStyle + '\n</head>')
    + '\n' + header
    + '\n' + hero + '\n'
    + '<main class="about-page">\n'
    + '<div class="gp-intro">'
    + '<p class="gp-lead">' + esc(guide.lead) + '</p>'
    + '<div class="gp-note"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 12.5l2.6 2.6L16 9.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    + '<div><strong>الحجز جلسة تصوير كاملة</strong><span>' + esc(guide.note) + '</span></div></div>'
    + '</div>\n'
    + '<h2 class="gp-h2">الأماكن <span class="gp-count">' + inGuide.length + '</span></h2>\n'
    + '<div class="gp-list">' + cards + '</div>\n'
    + '<div class="about-links"><a href="/places/">كل الأماكن</a><a class="ghost" href="/areas/">كل المناطق</a><a class="ghost" href="/about/">عن المشروع</a></div>\n'
    + '</main>\n'
    + audienceBand + '\n'
    + footer + '\n</body>\n</html>\n';
  const dir = path.join(root, 'public', 'guides', guide.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  built.push({ slug: guide.slug, places: inGuide.length, sessions: guideSessions.length, bookable: bookable.length });
}

console.log(JSON.stringify({ guides: built }, null, 1));
