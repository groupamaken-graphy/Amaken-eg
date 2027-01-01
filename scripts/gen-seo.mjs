// Builds the SEO head for every page from the site's own data in public/assets/js/app.js:
// writes a static copy of index.html per route (title, description, canonical, Open Graph,
// JSON-LD) and public/sitemap.xml. The site is a single-page app, so without this every
// route would serve the same head.
// Run after changing sessions, places or photographers:  node scripts/gen-seo.mjs
// The worker uses this for page titles, descriptions, structured data and the sitemap.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const appSrc = fs.readFileSync(path.join(root, 'public/assets/js/amaken-data.js'), 'utf8');
const appCode = fs.readFileSync(path.join(root, 'public/assets/js/app.js'), 'utf8');
const BASE = 'https://ph.groupamaken.workers.dev';

function literal(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) throw new Error('marker not found: ' + marker);
  const open = marker[marker.length - 1];
  const close = open === '[' ? ']' : '}';
  let depth = 0, quote = null, esc = false;
  for (let k = i + marker.length - 1; k < src.length; k++) {
    const c = src[k];
    if (quote) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (!depth) return src.slice(i + marker.length - 1, k + 1); }
  }
  throw new Error('unbalanced literal: ' + marker);
}
const value = (src, marker) => new Function('return ' + literal(src, marker))();

const sessions = value(appSrc, 'window.AMAKEN_DATA.sessions=[');
const places = value(appSrc, 'window.AMAKEN_DATA.placeDirectory=[');
const hiddenPlaceIds = value(appCode, 'const hiddenPlaceIds=[');
const V2 = value(appSrc, 'window.AMAKEN_DATA.V2={');
const heroFiles = value(appSrc, 'window.AMAKEN_DATA.heroFiles={');
const placePhotoCount = value(appSrc, 'window.AMAKEN_DATA.placePhotoCount={');
const FOLDER_FILES = value(appSrc, 'window.AMAKEN_DATA.FOLDER_FILES={');
const PHOTOGRAPHER_PAGES = value(appSrc, 'window.AMAKEN_DATA.PHOTOGRAPHER_PAGES={');

const digits = /[0-9\u0660-\u0669\u06F0-\u06F9]+(?:[.,][0-9\u0660-\u0669\u06F0-\u06F9]+)*/gu;
const stripDigits = v => String(v ?? '').replace(digits, '').replace(/\s{2,}/g, ' ').replace(/^\s*[,،.:؛–-]+\s*|\s*[,،.:؛–-]+\s*$/g, '').trim();
/* العنوان: بنشيل بس كود بريدي ٥–٧ أرقام في الآخر. الأرقام المعنوية زي «بوابة ٢» و«مدخل 1» بتفضل. */
const cleanAddress = v => String(v || '').replace(/\s+\d{5,7}(?=[.،,]?$)/, '').replace(/[.،,]\s*$/, '').trim();
const displayName = raw => {
  const t = String(raw || '');
  const m = t.match(/^(.+?)\s*[\u2013\u2014-]\s*([A-Za-z].*)$/);
  return m && /[\u0600-\u06FF]/.test(m[1]) ? m[1].trim() : t;
};
/* صورة المشاركة ١٢٠٠×٦٣٠ اللي بتتعمل بـ scripts/share-images.mjs، لو موجودة. */
const shareImage = id => {
  const file = path.join(root, 'public', 'images', 'share', id + '.jpg');
  return fs.existsSync(file) ? `/images/share/${id}.jpg` : '';
};

const noDash = v => String(v ?? '').replace(/\s*[\u2014\u2013]\s*/g, '، ').replace(/\s{2,}/g, ' ').trim();
const regionOf = text => {
  const t = String(text || '');
  if (/البحر الأحمر|الغردقة/.test(t)) return 'البحر الأحمر';
  if (/الجيزة/.test(t)) return 'الجيزة';
  if (/القاهرة|المعادي|مدينة نصر|حلوان|التجمع|مصر الجديدة|شبرا/.test(t)) return 'القاهرة';
  return '';
};
const folder = s => s.imageFolder || s.id;
const exists = p => {
  if (!p) return false;
  try { return fs.statSync(path.join(root, 'public', decodeURIComponent(p))).isFile(); } catch { return false; }
};
const firstExisting = list => list.find(exists) || '';

const placeById = new Map(places.map(p => [p.id, p]));
const isHidden = id => hiddenPlaceIds.includes(String(id || ''));
const liveSessions = sessions.filter(s => !isHidden(s.placeId) && s.published !== false);
const photographerOf = s => s.photographer || 'إبراهيم مطر';
const coverOf = s => {
  const f = folder(s);
  const cfg = V2[s.id] || {};
  return firstExisting([
    cfg.cover,
    cfg.card,
    s.photoFiles && s.photoFiles[0] ? `/images/sessions/${f}/${s.photoFiles[0]}` : '',
    heroFiles[s.id] ? `/images/sessions/${f}/${heroFiles[s.id]}` : '',
    `/images/sessions/${f}/cover.webp`,
    ...(FOLDER_FILES[f] || []).slice(0, 3).map(n => `/images/sessions/${f}/${n}`)
  ]);
};
const photosOf = (s, max = 8) => {
  const f = folder(s);
  const list = (s.photoFiles && s.photoFiles.length ? s.photoFiles : (FOLDER_FILES[f] || []))
    .map(n => `/images/sessions/${f}/${n}`)
    .filter(exists);
  const cover = coverOf(s);
  const out = cover ? [cover] : [];
  for (const p of list) if (!out.includes(p)) out.push(p);
  return out.slice(0, max);
};
const placeCoverOf = p => {
  const cfg = V2[p.id] || {};
  const linked = sessions.find(s => s.placeId === p.id && s.photoFiles && s.photoFiles.length);
  return firstExisting([
    cfg.cover,
    cfg.card,
    p.folder ? `/images/sessions/${p.folder}/cover.webp` : '',
    linked ? coverOf(linked) : '',
    p.folder ? `/images/sessions/${p.folder}/01.webp` : ''
  ]);
};
const placePhotosOf = (p, max = 6) => {
  const out = [];
  const own = placeCoverOf(p);
  if (own) out.push(own);
  for (const s of sessions.filter(x => x.placeId === p.id)) for (const ph of photosOf(s, 4)) if (!out.includes(ph)) out.push(ph);
  return out.slice(0, max);
};
const abs = p => (p && /^https?:/.test(p) ? p : BASE + p);
const photoWord = n => (n === 1 ? 'صورة واحدة' : n === 2 ? 'صورتين' : n >= 3 && n <= 10 ? `${n} صور` : `${n} صورة`);
/* صفحات كريم أحمد الإنجليزية: عنوانها ووصفها إنجليزي، فالميتا لازم تكون إنجليزي برضه. */
const KAREM_EN_SESSION = /^\/sessions\/desert-rose-(pink-dress|couples|mother-and-son|family-sunset|family)\/$/;
const photoWordEn = n => (n === 1 ? '1 photograph' : `${n} photographs`);
const EN_PLACE_NAME = 'Desert Rose Resort';
/* عدد صور البورتفوليو اللي صفحة كريم بتعرضه (هيرو الصفحة بيقوله بنفس الرقم). */
const karemShowcasePhotos = (() => {
  try {
    const src = fs.readFileSync(path.join(root, 'public/assets/js/karem-showcase.js'), 'utf8');
    const block = (src.match(/photos\s*:\s*\[([\s\S]*?)\]/) || [])[1] || '';
    return (block.match(/\{src:/g) || []).length;
  } catch { return 0; }
})();
const sessionWord = n => (n === 1 ? 'جلسة واحدة' : n === 2 ? 'جلستين' : n >= 3 && n <= 10 ? `${n} جلسات` : `${n} جلسة`);
const placeWord = n => (n === 1 ? 'مكان واحد' : n === 2 ? 'مكانين' : n >= 3 && n <= 10 ? `${n} أماكن` : `${n} مكان`);
const photographerWord = n => (n === 1 ? 'مصور واحد' : n === 2 ? 'مصورين' : n >= 3 && n <= 10 ? `${n} مصورين` : `${n} مصور`);
const clip = (v, n) => {
  const t = String(v || '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/[\s،,.-]+$/, '') + '…';
};

const routes = {};
const sitemap = [];

function addRoute(route) {
  /* واتساب مش بيعرض WebP في المعاينة: أي صورة مشاركة لازم تكون JPG. */
  if (route.image && !/\.(jpe?g|png)$/i.test(route.image)) route.image = abs(shareImage('home') || '');
  routes[route.path] = route;
  if (!route.noindex) sitemap.push(route.path);
}

/* ── الرئيسية ── */
const homeCover = firstExisting([
  '/images/sessions/al-azhar-park/7E7EE9F7-B02C-4218-9634-C60F3CFE3C35.webp',
  placeCoverOf(placeById.get('al-azhar-park-place') || {}),
]);
addRoute({
  path: '/',
  type: 'home',
  title: 'أماكن | دليل أماكن التصوير في مصر',
  description: clip('دليل أماكن التصوير في مصر: صور جلسات حقيقية لمصورين محترفين، تصفح حسب المكان والمنطقة، وشوف صور كل جلسة.', 160),
  image: abs(shareImage('home') || shareImage('flamingo-adel') || homeCover),
  jsonld: [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Amaken', alternateName: 'أماكن', url: BASE + '/', inLanguage: 'ar', description: 'دليل أماكن التصوير والجلسات في مصر.' },
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'Amaken', alternateName: 'أماكن', url: BASE + '/', logo: abs(homeCover) }
  ]
});

/* ── الجلسات ── */
/* الحجز على صفحات بعت مسعد باقتها بس — نفس قاعدة الموقع في app.js. */
const BOOKING_SESSIONS = new Set(['rehana', 'flamingo', 'porto', 'flamingo-adel', 'mosheer', 'mosheer-2', 'mosheer-3', 'mosheer-4', 'loaloa-hotel', 'al-azhar-park', 'maadi-island', 'plaza', 'villa']);
const bookable = s => Boolean(s && BOOKING_SESSIONS.has(String(s.id)));
const namePairs = {};
for (const s of liveSessions) {
  const pl = placeById.get(s.placeId);
  const key = noDash(displayName(pl ? pl.name : s.name)) + '|' + noDash(photographerOf(s));
  namePairs[key] = (namePairs[key] || 0) + 1;
}
for (const s of liveSessions) {
  const place = placeById.get(s.placeId);
  const baseName = noDash(displayName(place ? place.name : s.name));
  const who = noDash(photographerOf(s));
  const ownName = noDash(displayName(s.name));
  const variant = ownName.startsWith(baseName) ? ownName.slice(baseName.length).replace(/^[\s،|]+/, '') : '';
  const name = variant && namePairs[baseName + '|' + who] > 1 ? `${baseName}، ${variant}` : baseName;
  const area = cleanAddress((place && place.area) || s.area);
  const cat = (place && place.category) || s.category || '';
  const photos = photosOf(s, 8);
  if (!photos.length) continue;
  /* عدد الصور اللي صفحة الجلسة بتعرضه فعلًا: صور الجلسة ناقص الغلاف (الغلاف مش بيتكرر
     جوه المعرض). نفس قاعدة الهيرو والعارض، عشان الوصف في الميتا ما يخالفش الصفحة. */
  const shownFiles = (s.photoFiles && s.photoFiles.length) ? s.photoFiles : (FOLDER_FILES[folder(s)] || []);
  const photoCount = Math.max(0, shownFiles.length - 1) || photos.length;
  const category = cat;
  const path = `/sessions/${s.id}/`;
  const kindPhrase = /زفاف/.test(variant) ? 'من جلسة عروسين' : '';
  const variantPhrase = !kindPhrase && variant ? `، ${variant}` : '';
  const description = KAREM_EN_SESSION.test(path)
    ? clip(`${photoWordEn(photoCount)} from ${ownName.replace(/\s+at\s+Desert Rose\s*$/i, '').replace(/^Desert Rose\s*/i, '') || baseName}, a photo session at ${EN_PLACE_NAME}${who ? ' by ' + who : ''}. See the photos${bookable(s) ? ' and the times you can book' : ' and the details'}.`, 165)
    : clip(`${photoWord(photoCount)}${kindPhrase ? ' ' + kindPhrase : ''} داخل ${baseName}${variantPhrase}. شوف الصور${bookable(s) ? ' والمواعيد المتاحة للحجز' : ''}.`, 165);
  const geo = Array.isArray((place && place.coordinates) || s.coordinates) && ((place && place.coordinates) || s.coordinates).every(Number.isFinite)
    ? (place && place.coordinates) || s.coordinates : null;
  const about = {
    '@type': 'Place',
    name,
    ...(area ? { address: { '@type': 'PostalAddress', streetAddress: area, addressCountry: 'EG' } } : {}),
    ...(geo ? { geo: { '@type': 'GeoCoordinates', latitude: geo[0], longitude: geo[1] } } : {})
  };
  /* الصفحات الإنجليزية (كريم / ديزرت روز): الـJSON-LD إنجليزي برضه. */
  const enSession = KAREM_EN_SESSION.test(path);
  const ldName = enSession ? `${EN_PLACE_NAME} | Photo session by ${who}` : `${name} | جلسة تصوير ${who}`;
  addRoute({
    path,
    type: 'session',
    title: enSession ? `${EN_PLACE_NAME} | Photo session by ${who}` : `${name} | جلسة تصوير ${who}`,
    description,
    image: abs(shareImage(s.id) || photos[0]),
    images: photos.map(abs),
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'ImageGallery',
        name: ldName,
        description,
        url: BASE + path,
        inLanguage: enSession ? 'en' : 'ar',
        image: photos.slice(0, 6).map((photo, index) => ({
          '@type': 'ImageObject',
          contentUrl: abs(photo),
          caption: enSession ? `${ldName} | photo ${index + 1}` : `${name} | جلسة تصوير ${who} | صورة ${index + 1}`
        })),
        author: { '@type': 'Person', name: who },
        about,
        isPartOf: { '@type': 'WebSite', name: 'Amaken', url: BASE + '/' }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'أماكن', item: BASE + '/' },
          { '@type': 'ListItem', position: 2, name, item: BASE + (place && isPublishedPlace(place) ? `/places/${place.id}/` : `/sessions/${s.id}/`) },
          { '@type': 'ListItem', position: 3, name: `جلسة ${who}`, item: BASE + path }
        ]
      }
    ]
  });
}
function isPublishedPlace(p) { return p && p.published === true && !isHidden(p.id); }

/* ── الأماكن ── */
for (const p of places) {
  if (!isPublishedPlace(p)) continue;
  const photos = placePhotosOf(p, 6);
  const name = noDash(displayName(p.name));
  const area = cleanAddress(p.area);
  if (!photos.length) continue;
  const path = `/places/${p.id}/`;
  const linked = liveSessions.filter(s => s.placeId === p.id);
  const cat = p.category || '';
  const region = regionOf(p.area);
  const placeFolders = [...new Set(linked.map(folder))];
  const placePhotos = placeFolders.reduce((sum, f) => sum + (placePhotoCount[f] || 0), 0)
    || placePhotoCount[p.folder || p.id] || photos.length;
  /* قاعدة الغردقة (٢٩ ديسمبر): صفحة ديزرت روز إنجليزي بالكامل — عنوان ووصف ومخطط وأسماء مناطق. */
  const enPlace = path === '/places/desert-rose-place/';
  const EN_PLACE_AREA = 'Village Road, Hurghada, Red Sea';
  const description = enPlace
    ? clip(`${linked.length ? (linked.length === 1 ? '1 photo session' : linked.length + ' photo sessions') + ' at ' + EN_PLACE_NAME + ', Hurghada' : photoWordEn(placePhotos) + ' at ' + EN_PLACE_NAME}. See the place.`, 165)
    : clip(
      `${linked.length ? sessionWord(linked.length) + ' داخل ' + name : photoWord(placePhotos) + ' داخل ' + name}. ` +
      'شوف المكان.', 165);
  const geo = Array.isArray(p.coordinates) && p.coordinates.every(Number.isFinite) ? p.coordinates : null;
  addRoute({
    path,
    type: 'place',
    title: enPlace ? `${EN_PLACE_NAME} | Photo location in Hurghada` : `${name} | مكان تصوير${region ? ' في ' + region : ''}`,
    description,
    /* صورة المشاركة لازم تكون JPG: واتساب مش بيعرض WebP في المعاينة. */
    image: abs(shareImage(p.id) || (linked[0] && shareImage(linked[0].id)) || photos[0]),
    images: photos.map(abs),
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'TouristAttraction',
        name: enPlace ? EN_PLACE_NAME : name,
        description,
        url: BASE + path,
        inLanguage: enPlace ? 'en' : 'ar',
        image: photos.slice(0, 5).map((photo, index) => ({
          '@type': 'ImageObject',
          contentUrl: abs(photo),
          caption: enPlace ? `${EN_PLACE_NAME} | photograph ${index + 1}` : `${name}${area ? '، ' + area.split(/[،,]/)[0] : ''} | صورة ${index + 1}`
        })),
        ...((enPlace || area) ? { address: { '@type': 'PostalAddress', streetAddress: enPlace ? EN_PLACE_AREA : area, addressCountry: 'EG' } } : {}),
        ...(geo ? { geo: { '@type': 'GeoCoordinates', latitude: geo[0], longitude: geo[1] } } : {}),
        ...(p.category ? { additionalType: p.category } : {})
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: enPlace ? 'Places' : 'أماكن', item: BASE + '/' },
          { '@type': 'ListItem', position: 2, name: enPlace ? EN_PLACE_NAME : name, item: BASE + path }
        ]
      }
    ],
    sessions: linked.map(s => ({ path: `/sessions/${s.id}/`, name: displayName(s.name) }))
  });
}

/* ── المصورون ── */
for (const [slug, pg] of Object.entries(PHOTOGRAPHER_PAGES)) {
  const path = `/photographers/${slug}/`;
  const mine = liveSessions.filter(s => photographerOf(s) === pg.name);
  const minePlaces = [...new Set(mine.map(s => noDash(displayName((placeById.get(s.placeId) || {}).name || s.name))))];
  const minePhotos = [...new Set(mine.map(folder))].reduce((sum, f) => sum + (placePhotoCount[f] || 0), 0);
  const cover = firstExisting([pg.cover, ...mine.map(coverOf)]);
  if (!cover) continue;
  const description = clip(mine.length
    ? (slug === 'karem-ahmed'
      ? `${mine.length === 1 ? '1 session' : mine.length + ' sessions'} in one place: ${EN_PLACE_NAME}. ` +
        `${karemShowcasePhotos ? photoWordEn(karemShowcasePhotos) + ' to see.' : 'See the work.'}`
      : `${sessionWord(mine.length)} في ${placeWord(minePlaces.length)}${minePlaces.length ? ': ' + minePlaces.slice(0, 3).join('، ') + (minePlaces.length > 3 ? ' وغيره' : '') : ''}. ` +
        `${minePhotos ? photoWord(minePhotos) + ' تشوفها.' : 'شوف الأعمال.'}`)
    : `صفحة المصور ${pg.name} على أماكن: جلسات تصوير وأماكن تصوير في مصر.`, 165);
  /* صفحات كريم إنجليزي بالكامل (قاعدة الغردقة): العنوان والمخطط كمان إنجليزي. */
  const enPg = slug === 'karem-ahmed';
  addRoute({
    path,
    type: 'photographer',
    title: enPg ? `${pg.name} | Photographer | Amaken` : `${pg.name} | جلسات التصوير`,
    description,
    image: abs(shareImage(slug) || mine.map(x => shareImage(x.id)).find(Boolean) || cover),
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: BASE + path,
        inLanguage: enPg ? 'en' : 'ar',
        mainEntity: {
          '@type': 'Person',
          name: pg.name,
          jobTitle: enPg ? 'Photographer' : 'مصور فوتوغرافي',
          ...(pg.bio ? { description: pg.bio } : {}),
          ...(mine.length ? { image: abs(cover) } : {})
        }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'أماكن', item: BASE + '/' },
          { '@type': 'ListItem', position: 2, name: pg.name, item: BASE + path }
        ]
      }
    ]
  });
}

/* ── صفحة كل الجلسات ── */
const allSessions = liveSessions.filter(s => photosOf(s, 1).length);
const allPlaceNames = [...new Set(allSessions.map(s => displayName((placeById.get(s.placeId) || {}).name || s.name)))];
const allPhotographers = [...new Set(allSessions.map(photographerOf))];
addRoute({
  path: '/sessions/',
  type: 'session',
  title: 'جلسات التصوير في مصر | أماكن',
  description: clip(`كل جلسات التصوير في مكان واحد: ${sessionWord(allSessions.length)} في ${placeWord(allPlaceNames.length)} مع ${photographerWord(allPhotographers.length)}. فلتر بالمصور أو المحافظة وشوف الصور.`, 165),
  image: abs(allSessions.map(coverOf).find(Boolean) || homeCover),
  jsonld: [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'كل الجلسات',
      url: BASE + '/sessions/',
      inLanguage: 'ar',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: allSessions.map((s, i) => ({
          '@type': 'ListItem', position: i + 1, name: displayName((placeById.get(s.placeId) || {}).name || s.name), url: BASE + `/sessions/${s.id}/`
        }))
      }
    }
  ]
});

/* ── صفحة كل الأماكن ── */
const indexPlaces = places.filter(p => p.published !== false && !isHidden(p.id));
const placeRegionOf = place => {
  const text = String(place && place.area || '');
  if (/البحر الأحمر|الغردقة/.test(text)) return 'البحر الأحمر';
  if (/الجيزة/.test(text)) return 'الجيزة';
  if (/القاهرة|المعادي|مدينة نصر|حلوان|التجمع|مصر الجديدة/.test(text)) return 'القاهرة';
  return 'غير محدد';
};
const placeRegions = [...new Set(indexPlaces.map(placeRegionOf))].filter(r => r !== 'غير محدد');
addRoute({
  path: '/places/',
  type: 'place',
  title: 'دليل أماكن التصوير في مصر',
  description: clip(`كل أماكن التصوير في صفحة واحدة: ${placeWord(indexPlaces.length)} في ${placeRegions.join('، ')}. افتح صفحة المكان وشوف جلساته وصوره.`, 165),
  image: abs(indexPlaces.map(placeCoverOf).find(Boolean) || homeCover),
  jsonld: [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'كل الأماكن',
      url: BASE + '/places/',
      inLanguage: 'ar',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: indexPlaces.map((p, i) => ({
          '@type': 'ListItem', position: i + 1, name: displayName(p.name), url: BASE + `/places/${p.id}/`
        }))
      }
    }
  ]
});

/* ── صفحة المصورين ── */
const photographersIndex = Object.entries(PHOTOGRAPHER_PAGES).map(([slug, pg]) => ({
  slug, name: pg.name, path: `/photographers/${slug}/`, cover: firstExisting([pg.cover]), sessions: liveSessions.filter(s => photographerOf(s) === pg.name).length
}));
addRoute({
  path: '/photographers/',
  type: 'photographer',
  title: 'فريق تصوير أماكن | المصورين',
  description: clip(`فريق تصوير أماكن: ${photographersIndex.map(p => p.name).join('، ')}. تصفح جلسات كل مصور وأماكن التصوير في مصر، واختار اللي يناسبك.`, 165),
  image: abs(photographersIndex.find(p => p.cover)?.cover || ''),
  jsonld: [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'فريق تصوير اماكن',
      url: BASE + '/photographers/',
      inLanguage: 'ar',
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: photographersIndex.map((p, i) => ({
          '@type': 'ListItem', position: i + 1, name: p.name, url: BASE + p.path
        }))
      }
    }
  ]
});

/* ── بورتفوليو كريم أحمد ── */
const karemCover = firstExisting(['/images/showcase/karem-ahmed/cover.webp']);
if (karemCover) {
  const path = '/photographers/karem-ahmed/showcase/';
  addRoute({
    path,
    type: 'session',
    title: 'Karem Ahmed | The Desert Rose Portfolio',
    description: clip('A curated portfolio by Karem Ahmed, photographed at Desert Rose Resort in Hurghada on the Red Sea. Editorial wedding and family sessions on the lagoon.', 165),
    image: abs(shareImage('karem-ahmed') || karemCover),
    jsonld: [
      {
        '@context': 'https://schema.org',
        '@type': 'ImageGallery',
        name: 'The Desert Rose Portfolio',
        url: BASE + path,
        inLanguage: 'en',
        image: [abs(karemCover)],
        author: { '@type': 'Person', name: 'Karem Ahmed' },
        about: { '@type': 'Place', name: 'Desert Rose Resort, Hurghada' }
      }
    ]
  });
}

/* ── صفحة المشاركة (للمصورين) ── */
addRoute({
  path: '/share/',
  type: 'page',
  title: 'صور شغلك على أماكن | Amaken',
  description: clip('لو انت مصور وعندك جلسة في مكان حقيقي، ابعت المكان والصور، وفريق أماكن يراجع الطلب قبل النشر، وشغلك يوصل لناس بتدور على مكان ومصور.', 160),
  image: abs(shareImage('invite-photographers') || homeCover),
  jsonld: []
});

/* ── صفحة إضافة مكان (لأصحاب الأماكن) ── */
addRoute({
  path: '/add-place/',
  type: 'page',
  title: 'مكانك يظهر على أماكن | Amaken',
  description: clip('عندك مكان تصوير وعايزه يظهر على أماكن؟ ابعت الاسم والعنوان والسعة والصور، وفريق أماكن يراجع الطلب قبل النشر.', 160),
  image: abs(shareImage('invite-venues') || homeCover),
  jsonld: []
});

/* ── صفحة «لقطات» ── */
addRoute({
  path: '/shots/',
  type: 'page',
  title: 'لقطات | Amaken',
  description: clip('لقطات من جلسات التصوير على أماكن: صورة واحدة مختارة من كل جلسة، بالمكان والمصور، وتقدر تفتح الجلسة كاملة منها.', 160),
  image: abs(homeCover),
  jsonld: []
});

/* ── صفحة حقائق البوت (نصية) ── */
addRoute({
  path: '/bot/',
  type: 'page',
  noindex: true,
  title: 'حقائق الموقع للنص | Amaken',
  description: clip('نسخة نصية من حقائق موقع أماكن: الأماكن، الجلسات، الأسعار، المواعيد، وقواعد الحجز.', 160),
  image: abs(homeCover),
  jsonld: []
});

/* ── دليل أماكن الفرح (صفحة ثابتة في /guides/) ── */
addRoute({
  path: '/guides/wedding-places-cairo/',
  type: 'page',
  title: 'دليل أماكن الفرح في القاهرة | Amaken',
  description: clip('دليل أماكن تصوير الفرح في القاهرة والجيزة على أماكن: فيلات وقاعات ومساجد وحدائق، بصور من جلسات حقيقية وميعاد كل مكان.', 165),
  image: abs(homeCover),
  jsonld: []
});

/* ── صفحة «عندك معلومة عن المكان؟» ── */
addRoute({
  path: '/suggest/',
  type: 'page',
  title: 'عندك معلومة عن المكان؟ | Amaken',
  description: clip('صاحب مكان أو عندك معلومة عن مكان تصوير؟ ابعت المعلومة أو التصحيح من هنا، وفريق أماكن يراجعها قبل النشر.', 160),
  image: abs(homeCover),
  jsonld: []
});

const order = ['home', 'session', 'place', 'photographer', 'page'];
sitemap.sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : order.indexOf(routes[a].type) - order.indexOf(routes[b].type) || a.localeCompare(b)));


/* ── الرأس: عنوان ووصف وكانونيكال وأوبن جراف وبيانات منظمة ── */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ESC[c]);
const jsonLd = blocks => blocks
  .map(b => '<script type="application/ld+json">' + JSON.stringify(b).replace(/</g, '\\u003c') + '</script>')
  .join('');

function headTags(route, canonical) {
  const title = esc(route.title);
  const description = esc(route.description);
  const image = esc(route.image || '');
  const parts = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    '<meta name="robots" content="index,follow,max-image-preview:large">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Amaken">',
    '<meta property="og:locale" content="ar_EG">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${esc(canonical)}">`
  ];
  if (image) {
    parts.push(
      `<meta property="og:image" content="${image}">`,
      `<meta property="og:image:alt" content="${title}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:image" content="${image}">`
    );
  } else {
    parts.push('<meta name="twitter:card" content="summary">');
  }
  parts.push(
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`
  );
  if (route.jsonld && route.jsonld.length) parts.push(jsonLd(route.jsonld));
  return parts.join('\n');
}

/* public/assets/js/share-titles.js — نفس العنوان والوصف للتاب ولشيت المشاركة،
   عشان اللي بيتبعت على واتساب يبقى هو نفسه اللي في كارت اللينك. */
const shareTitles = {};
for (const [routePath, route] of Object.entries(routes)) shareTitles[routePath] = { t: route.title, d: route.description };
fs.writeFileSync(path.join(root, 'public/assets/js/share-titles.js'),
  '// Generated by scripts/gen-seo.mjs — do not edit by hand.\n' +
  'window.AMAKEN_SHARE=' + JSON.stringify(shareTitles) + ';\n');

/* ── جدول النشر: نفس بيانات الموقع، بترتيبها، ومعاها صورة صغيرة لكل بند ──
   الخطة بتتحسب في العامل (worker) من البيانات دي، مش مكتوبة بالإيد: أي جلسة أو مكان
   جديد بينزل على الموقع بيظهر في الجدول في دوره تلقائيًا. */
const thumbOf = value => {
  const m = /^(.*)\.(webp|jpe?g|png)$/i.exec(String(value || ''));
  if (m) {
    const small = m[1] + '.480.webp';
    if (exists(small)) return small;
  }
  return String(value || '');
};
const placeNameOf = id => displayName((placeById.get(id) || {}).name || '');
const planSession = s => ({
  id: s.id,
  name: displayName(s.name || '') || placeNameOf(s.placeId),
  place: placeNameOf(s.placeId),
  placeId: s.placeId || '',
  photographer: photographerOf(s),
  thumb: thumbOf(coverOf(s))
});
const planPlace = p => ({
  id: p.id,
  name: displayName(p.name || ''),
  area: cleanAddress(p.area || ''),
  thumb: thumbOf(placeCoverOf(p))
});
const planSessions = liveSessions.filter(s => !s.hidden).map(planSession);
const planPlaces = places.filter(p => p.published === true && !isHidden(p.id)).map(planPlace);
const planWaitingSessions = sessions
  .filter(s => isHidden(s.placeId) || s.published === false || s.hidden)
  .map(s => ({ id: s.id, name: displayName(s.name || '') || placeNameOf(s.placeId), place: placeNameOf(s.placeId), photographer: photographerOf(s) }));
const planWaitingPlaces = places
  .filter(p => !(p.published === true && !isHidden(p.id)))
  .map(p => ({ id: p.id, name: displayName(p.name || ''), area: cleanAddress(p.area || '') }));
const planData = {
  sessions: planSessions,
  places: planPlaces,
  waiting: { sessions: planWaitingSessions, places: planWaitingPlaces }
};

/* worker/seo-data.js — the route table the worker renders from. */
const built = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(root, 'worker/seo-data.js'),
  '// Generated by scripts/gen-seo.mjs — do not edit by hand.\n' +
  '// Source of truth: public/assets/js/amaken-data.js (sessions, placeDirectory) and app.js (hiddenPlaceIds).\n' +
  `export const SEO = ${JSON.stringify({
    base: BASE,
    built,
    /* العدّادات دي هي اللي اللوحة بتعرضها: كام مكان وكام جلسة منشور فعلاً على الموقع،
       وكام واحد مخفي. مصدرها نفس البيانات اللي الصفحات بتتبني منها. */
    counts: {
      placesLive: places.filter(p => p.published === true && !isHidden(p.id)).length,
      placesHidden: places.filter(p => !(p.published === true && !isHidden(p.id))).length,
      sessionsLive: liveSessions.filter(s => !s.hidden).length,
      sessionsHidden: sessions.length - liveSessions.filter(s => !s.hidden).length
    },
    routes,
    sitemap,
    /* صفحات الأخبار ملفات جاهزة مش في جدول routes، فبتتضاف لخريطة الموقع من هنا. */
    news: (() => {
      const manifest = path.join(root, 'scripts', 'news-index.json');
      if (!fs.existsSync(manifest)) return [];
      try {
        const data = JSON.parse(fs.readFileSync(manifest, 'utf8'));
        return [{ path: '/news/', pr: '0.6' }].concat((data.items || []).map(it => ({ path: '/news/' + it.slug + '/', pr: '0.5' })));
      } catch { return []; }
    })(),
    plan: planData
  }, null, 1)};\n`);

/* Home page head is written into public/index.html itself, so the home page keeps
   its own meta even before the worker answers. */
const homePath = path.join(root, 'public/index.html');
let home = fs.readFileSync(homePath, 'utf8')
  .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->\s*/, '')
  .replace(/<meta\s+name="description"[^>]*>\s*/gi, '')
  .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
  .replace(/<meta\s+(?:property|name)="(?:og:[^"]+|twitter:[^"]+|robots)"[^>]*>\s*/gi, '')
  .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '')
  .replace(/<title>[\s\S]*?<\/title>\s*/i, '');
if (!/<head>/i.test(home)) throw new Error('public/index.html has no <head>');
home = home.replace(/<head>\s*/i, m => m + '<!--seo:start-->\n' + headTags(routes['/'], BASE + '/') + '\n<!--seo:end-->\n');
fs.writeFileSync(homePath, home);

console.log('routes:', Object.keys(routes).length, '| sitemap urls:', sitemap.length);
console.log(Object.entries(routes).slice(0, 5).map(([p, r]) => `${p} → ${r.title}`).join('\n'));

/* حقائق البوت بتتولد من نفس البيانات، فبتتحدّث مع كل بناء تلقائيًا. */
try {
  execFileSync(process.execPath, [new URL('./facts.mjs', import.meta.url).pathname], { stdio: 'ignore' });
} catch (e) {
  console.warn('facts.mjs failed:', e.message);
}
