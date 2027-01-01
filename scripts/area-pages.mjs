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

/* الأماكن المنشورة مصدرها جدول اللوحة (admin_places) مش الملف، فالملف ممكن يبقى فيه
   مكان مخفي. بناخد القايمة من /api/places بتاع الموقع نفسه، وبنحفظ نسخة محلية
   (scripts/places-published.json) عشان البناء يشتغل لو الشبكة وقعت. */
const snapshotPath = path.join(here, 'places-published.json');
async function publishedIds() {
  try {
    const response = await fetch('https://ph.groupamaken.workers.dev/api/places', {
      headers: { 'user-agent': 'amaken-area-pages' }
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
const places = literal('window.AMAKEN_DATA.placeDirectory=[').filter(place => publishedFromSite.has(place.id));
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
    slug: 'new-cairo',
    name: 'القاهرة الجديدة',
    lead: 'أماكن تصوير في القاهرة الجديدة ومدينتي، مداخل واسعة ومساحات مفتوحة.',
    match: /القاهرة الجديدة|مدينتي/
  },
  {
    slug: 'helwan',
    name: 'حلوان',
    lead: 'أماكن تصوير في حلوان، نوادي ومساحات مفتوحة على طرف القاهرة.',
    match: /حلوان/
  },
  {
    slug: 'hurghada',
    name: 'الغردقة',
    lead: 'أماكن تصوير على البحر في الغردقة، منتجعات وشواطئ ولاجونات.',
    match: /الغردقة|البحر الأحمر/
  },
  {
    slug: 'giza',
    name: 'الجيزة وأوسيم',
    lead: 'أماكن تصوير في الجيزة وأوسيم على طرف النيل، فيلات وقاعات وحدائق.',
    match: /الجيزة|أوسيم|الحرانية|الحرانية/
  },
  {
    slug: 'cairo',
    name: 'القاهرة',
    lead: 'أماكن تصوير في القاهرة: قاعات وفنادق ومساجد ومساحات مفتوحة.',
    match: /القاهرة/
  }
];

/* غلاف كل منطقة: صورة من صور الموقع نفسه، اختارها البصر على الشاشة.
   لو الملف مش موجود، الصفحة بتطلع من غير غلاف خالص — مفيش صورة بديلة ضعيفة. */
const AREA_COVER = {
  maadi: { src: '/images/sessions/maadi-island/cover.webp', pos: 'center 42%', alt: 'جلسة تصوير على كورنيش المعادي والنيل' },
  'new-cairo': { src: '/images/sessions/madinaty/01.webp', pos: 'center 42%', alt: 'جلسة تصوير في مدينتي بالقاهرة الجديدة' },
  helwan: { src: '/images/sessions/happiness/01.webp', pos: 'center 42%', alt: 'جلسة تصوير في هابينيس حلوان' },
  hurghada: { src: '/images/sessions/desert-rose-couples/cover.webp', pos: 'center 45%', alt: 'جلسة تصوير على البحر في الغردقة' },
  cairo: { src: '/images/sessions/plaza/01.webp', pos: 'center 42%', alt: 'جلسة تصوير في بلازا لوكيشن بمدينة نصر' },
  'nasr-city': { src: '/images/sessions/moshir-tantawy/EMP_3383%20copy.webp', pos: 'center 40%', alt: 'جلسة تصوير في مسجد المشير طنطاوي بمدينة نصر' },
  giza: { src: '/images/sessions/villa/cover.webp', pos: 'center 45%', alt: 'جلسة تصوير في لوكيشن فيلا بالجيزة' }
};

const published = places.filter(p => p.published);
const publishedSessions = sessions.filter(s => !s.hidden);

function sessionsOfPlace(placeId) {
  return publishedSessions.filter(s => s.placeId === placeId);
}

const exists = rel => rel && fs.existsSync(path.join(root, 'public', rel));

const coverOf = place => {
  const own = sessionsOfPlace(place.id);
  const folders = [];
  for (const s of own) folders.push(s.imageFolder || s.id);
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
  /* بدون «…»: بناخد أول جزء من العنوان ونقصّه عند آخر كلمة كاملة. */
  if (first.length <= 34) return first;
  const cut = first.slice(0, 34);
  const at = cut.lastIndexOf(' ');
  return (at > 12 ? cut.slice(0, at) : cut).trim();
};

/* خريطة المنطقة بتستخدم نفس مكوّن خريطة الموقع (.places-map) ونفس الدبابيس (.map-pin)،
   فمفيش أي ستايل جديد ولا مكتبة جديدة. */
const LEAFLET_HEAD = '';
const LEAFLET_SCRIPT = '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>';

const mapScript = list => {
  const points = list
    .filter(p => Array.isArray(p.coordinates) && p.coordinates.length === 2)
    .map(p => ({ n: p.name, lat: p.coordinates[0], lng: p.coordinates[1], h: '/places/' + encodeURIComponent(p.id) + '/' }));
  if (!points.length) return '';
  /* الخريطة بتتبني أول ما تدخل الشاشة (أو تقرب منها)، مش مع تحميل الصفحة. */
  return '<script>(function(){var pts=' + JSON.stringify(points) + ';'
    + 'var el=document.getElementById("areaMap");if(!el)return;var made=false;'
    + 'function build(){if(made||!window.L)return;made=true;try{'
    + 'var map=L.map(el,{scrollWheelZoom:false});'
    + 'L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);'
    + 'var b=[];pts.forEach(function(p){var m=L.marker([p.lat,p.lng],{icon:L.divIcon({className:"map-pin",html:"<span></span>",iconSize:[40,40],iconAnchor:[20,40]}),title:p.n,alt:p.n}).addTo(map);'
    + 'm.on("add",function(){var ic=m.getElement();if(ic){ic.setAttribute("aria-label",p.n);ic.setAttribute("title",p.n);}});'
    + 'm.on("click",function(){location.href=p.h;});b.push([p.lat,p.lng]);});'
    + 'if(b.length>1)map.fitBounds(b,{padding:[30,30]});else map.setView(b[0],14);'
    + '}catch(e){el.style.display="none";}}'
    + 'if("IntersectionObserver" in window){var io=new IntersectionObserver(function(es){es.forEach(function(en){if(en.isIntersecting){io.disconnect();build();}});},{rootMargin:"300px"});io.observe(el);}else{build();}'
    + '})();</script>';
};

/* تلات سطور لكل منطقة: كلها من بيانات الموقع — أعداد ونوع الأماكن وأسماء المصورين.
   مفيش جملة تسويقية ومفيش رقم من عندنا. */
const arabicList = list => {
  const items = list.filter(Boolean);
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join('، ') + '، و' + items[items.length - 1];
};
const placeCount = n => n + (n === 1 ? ' مكان' : ' أماكن');
const sessionCount = n => n + (n === 1 ? ' جلسة مصورة' : ' جلسات مصورة');

const esc = value => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const shell = fs.readFileSync(path.join(root, 'public/about/index.html'), 'utf8');
const head = shell.slice(0, shell.indexOf('<body>') + 6);
const header = shell.slice(shell.indexOf('<header'), shell.indexOf('</header>') + 9);
const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>') + 9);
const audienceBand = shell.slice(shell.indexOf('<section class=\"audience-band\"'), shell.indexOf('</section>', shell.indexOf('<section class=\"audience-band\"')) + 10);
const style = (shell.match(/<style>[\s\S]*?<\/style>/) || [''])[0];

const extraStyle = `<style>
.area-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px;margin:22px 0 0}
@media (max-width:560px){.area-grid{grid-template-columns:repeat(2,1fr);gap:12px}.area-card img{aspect-ratio:1/1}.area-card h3{font-size:14px}.area-card p{font-size:12px}.area-card .area-body{padding:9px 10px}}
.area-card{display:block;border-radius:14px;overflow:hidden;background:#fffdf8;border:1px solid #e7e1d5;text-decoration:none;color:inherit}
.area-card img,.area-card .area-noimg{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.area-card .area-noimg{display:flex;align-items:center;justify-content:center;background:#efe9dc;color:#b9ad93;font-size:34px;font-weight:700}
.area-card .area-body{padding:12px 14px}
.area-card h3{margin:0 0 4px;font-size:16px}
.area-card p{margin:0;font-size:13px;color:#6b6459}
.area-list{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 0}
.area-list a{padding:9px 16px;border-radius:999px;border:1px solid #d9cfb8;color:#8a6a2f;text-decoration:none;font-size:14px}
.area-hero{min-height:340px;margin-bottom:4px}
.area-hero .cv-place h1{font-size:clamp(23px,3.4vw,42px)}
.area-lines{list-style:none;margin:20px 0 0;padding:0}
.area-lines li{position:relative;padding-inline-start:17px;margin:0 0 5px;font-size:15px;line-height:1.95;color:#3f3a33}
.area-lines li::before{content:"";position:absolute;inset-inline-start:0;top:.95em;width:5px;height:5px;border-radius:50%;background:#A7834D}
@media (max-width:720px){.area-hero{min-height:270px}.area-lines{margin-top:16px}.area-lines li{font-size:14px}}
</style>`;

const built = [];
for (const area of AREAS) {
  const inArea = published.filter(p => area.match.test(p.area || '') || area.match.test(p.name || ''));
  /* منطقة بمكان واحد برضه ليها صفحة — الزائر لازم يوصل للمكان من منطقته. */
  if (inArea.length < 1) continue;
  const areaSessions = inArea.flatMap(p => sessionsOfPlace(p.id));
  const photographers = [...new Set(areaSessions.map(s => s.photographer).filter(Boolean))];
  const lines = [];
  lines.push(placeCount(inArea.length) + (areaSessions.length ? ' و' + sessionCount(areaSessions.length) : '') + ' في ' + area.name + '.');
  lines.push('الأماكن: ' + arabicList(inArea.map(p => p.name)) + '.');
  if (photographers.length) lines.push('مصورون: ' + arabicList(photographers) + '.');
  const cover = AREA_COVER[area.slug];
  const heroImg = cover && exists(decodeURIComponent(cover.src)) ? cover : null;
  const hero = heroImg
    ? '<section class="cover-v2 area-hero" style="--cv-pos:' + heroImg.pos + '">'
      + '<img class="cv-img" src="' + heroImg.src + '" alt="' + esc(heroImg.alt) + '" loading="eager" fetchpriority="high" decoding="async">'
      + '<span class="cv-veil"></span><div class="cv-copy"><div class="cv-text">'
      + '<p class="eyebrow">أماكن · منطقة</p>'
      + '<div class="cv-place"><h1>أماكن تصوير في ' + esc(area.name) + '</h1></div>'
      + '<p class="cv-area">' + esc(area.lead) + '</p>'
      + '</div></div></section>'
    : '<main class="about-page"><h1>أماكن تصوير في ' + esc(area.name) + '</h1><p class="about-lead">' + esc(area.lead) + '</p>';
  const cards = inArea.map(p => {
    const cover = coverOf(p);
    const count = sessionsOfPlace(p.id).length;
    return '<a class="area-card" href="/places/' + encodeURIComponent(p.id) + '/">'
      + (cover ? '<img src="' + esc(cover) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '<span class="area-noimg" aria-hidden="true">A</span>')
      + '<div class="area-body"><h3>' + esc(p.name) + '</h3><p>' + esc(shortArea(p.area)) + (count ? ' · ' + count + (count === 1 ? ' جلسة' : ' جلسات') : '') + '</p></div></a>';
  }).join('');
  const page = head
    .replace(/<title>[\s\S]*?<\/title>/, '<title>أماكن تصوير في ' + esc(area.name) + ' | Amaken</title>')
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(area.lead) + '">')
    .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/areas/' + area.slug + '/">')
    .replace('</head>', style + extraStyle + LEAFLET_HEAD + '\n</head>')
    + '\n' + header
    + '\n' + hero + '\n'
    + (heroImg ? '<main class="about-page">\n' : '')
    + '<ul class="area-lines">' + lines.map(line => '<li>' + esc(line) + '</li>').join('') + '</ul>\n'
    + '<h2 class="sr-only">الأماكن والجلسات في ' + esc(area.name) + '</h2>\n'
    + '<div class="area-grid">' + cards + '</div>\n'
    /* الخريطة بعد الكروت، زي ترتيبها على الرئيسية (كروت الأماكن الأول وبعدها الخريطة). */
    + '<div id="areaMap" class="places-map" role="application" aria-label="خريطة أماكن ' + esc(area.name) + '"></div>\n'
    + '<div class="about-links"><a href="/places/">كل الأماكن</a><a class="ghost" href="/areas/">كل المناطق</a><a class="ghost" href="/about/">عن المشروع</a></div>\n</main>\n'
    + audienceBand + '\n' + footer + '\n' + LEAFLET_SCRIPT + mapScript(inArea) + '\n</body>\n</html>\n';
  const dir = path.join(root, 'public', 'areas', area.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  built.push({ slug: area.slug, places: inArea.length });
}

// صفحة فهرس المناطق
const indexCards = built.map(b => {
  const area = AREAS.find(a => a.slug === b.slug);
  const cover = AREA_COVER[b.slug];
  const img = cover && exists(decodeURIComponent(cover.src)) ? '<img src="' + cover.src + '" alt="' + esc(cover.alt) + '" loading="lazy" decoding="async">' : '';
  return '<a class="area-card" href="/areas/' + b.slug + '/">' + img + '<div class="area-body"><h3>' + esc(area.name) + '</h3><p>' + b.places + ' أماكن</p></div></a>';
}).join('');
const indexPage = head
  .replace(/<title>[\s\S]*?<\/title>/, '<title>أماكن التصوير حسب المنطقة | Amaken</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="أماكن التصوير في مصر مرتبة حسب المنطقة: المعادي، مدينة نصر، الجيزة وغيرها.">')
  .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/areas/">')
  .replace('</head>', style + extraStyle + '\n</head>')
  + '\n' + header
  + '\n<main class="about-page">\n<h1>أماكن التصوير حسب المنطقة</h1>\n<p class="about-lead">اختار المنطقة اللي بتدور فيها، وشوف الأماكن والجلسات اللي فيها.</p>\n'
  + '<h2 class="sr-only">المناطق</h2>\n'
  + '<div class="area-grid">' + indexCards + '</div>\n'
  + '<h2>دليل بالمناسبة</h2>\n'
  + '<div class="area-list"><a href="/guides/wedding-places-cairo/">أماكن تصوير الفرح في القاهرة</a></div>\n'
  + '<div class="about-links"><a href="/places/">كل الأماكن</a><a class="ghost" href="/about/">عن المشروع</a></div>\n</main>\n'
  + audienceBand + '\n' + footer + '\n</body>\n</html>\n';
fs.mkdirSync(path.join(root, 'public', 'areas'), { recursive: true });
fs.writeFileSync(path.join(root, 'public', 'areas', 'index.html'), indexPage);

console.log(JSON.stringify({ areas: built }, null, 1));
