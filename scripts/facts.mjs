/* يبني worker/facts-data.js من بيانات الموقع نفسها (amaken-data.js + app.js).
   مفيش أي رقم أو اسم مكتوب بإيد هنا. شغّله بعد أي تغيير في البيانات:
     node scripts/facts.mjs
   الـendpoint /api/bot/facts بيقرأ من الملف ده + قاعدة البيانات للمواعيد. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataSrc = fs.readFileSync(path.join(root, 'public/assets/js/amaken-data.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'public/assets/js/app.js'), 'utf8');

const win = {};
new Function('window', dataSrc)(win);
const DATA = win.AMAKEN_DATA;

const listLiteral = (src, name) => {
  /* بيقبل [..] و new Set([..]) */
  const m = src.match(new RegExp(name + '\\s*=\\s*(?:new Set\\()?\\s*(\\[[^\\]]*\\])'));
  if (!m) throw new Error('مش لاقي ' + name + ' في app.js');
  return JSON.parse(m[1]);
};
const hiddenPlaces = listLiteral(appSrc, 'hiddenPlaceIds');
const bookingSessions = listLiteral(appSrc, 'BOOKING_SESSIONS');
/* طابع المكان: نفس القايمة الثابتة اللي الموقع بيرسم بيها الشيبس، والخريطة
   الاحتياطية اللي بيستخدمها لو المكان في اللوحة من غير طابع. */
const literalJS = (src, name) => {
  /* القوايم دي مكتوبة بمفاتيح من غير علامات تنصيص، فبنتقيّمها كود مش JSON.
     وبنقفل الأقواس بالتوازن (مش regex) عشان الكائنات اللي جوه كائنات. */
  const at = src.search(new RegExp('(?:const|let|var)\\s+' + name + '\\s*='));
  if (at < 0) throw new Error('مش لاقي ' + name + ' في app.js');
  const from = src.indexOf(src.slice(at).match(/[\[{]/)[0], at);
  let depth = 0, quote = null, esc = false;
  for (let i = from; i < src.length; i += 1) {
    const c = src[i];
    if (quote) {
      if (esc) { esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') {
      depth -= 1;
      if (depth === 0) return new Function('return ' + src.slice(from, i + 1))();
    }
  }
  throw new Error('قوس مفتوح: ' + name);
};
const placeStyles = literalJS(appSrc, 'PLACE_STYLES');
const placeStyleMap = literalJS(appSrc, 'PLACE_STYLE');
/* مواعيد القفل لكل مكان + قاعدة «أفضل وقت للتصوير» (قرار مسعد ١ يناير ٢٠٢٧):
   ساعتين قبل المغرب، والأماكن اللي بتقفل قبل الوقت ده ليها آخر ساعة قبل القفل.
   نفس معادلة الغروب اللي في app.js (NOAA) — النسختين لازم يفضلوا زي بعض. */
const placeFacts = literalJS(appSrc, 'PLACE_FACTS');
const hoursDefault = literalJS(appSrc, 'PLACE_HOURS_DEFAULT');
function sunsetUtc(date, lat, lon) {
  const rad = Math.PI / 180;
  const startOfYear = Date.UTC(date.getFullYear(), 0, 1);
  const doy = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - startOfYear) / 86400000) + 1;
  const g = 2 * Math.PI / 365 * (doy - 1 + 0.5);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosHa = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  if (!(cosHa >= -1 && cosHa <= 1)) return null;
  const ha = Math.acos(cosHa) / rad;
  const minutes = 720 - 4 * (lon - ha) - eq;
  const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) + minutes * 60000);
  return isNaN(t.getTime()) ? null : t;
}
function cairoMinutes(value) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(value);
  const hour = Number((parts.find(p => p.type === 'hour') || {}).value) % 24;
  const minute = Number((parts.find(p => p.type === 'minute') || {}).value);
  return hour * 60 + minute;
}
function bestTimeFor(place) {
  const general = 'ساعتين قبل المغرب';
  const late = 'آخر ساعة قبل القفل';
  /* وقت متأكد من صور المكان نفسه (PLACE_FACTS.bestTime) بيغلب القاعدة العامة. */
  const own = (placeFacts[String(place.id)] || {}).bestTime;
  if (own && own.ar) return own.ar;
  const close = Number((placeFacts[String(place.id)] || {}).closeMin) || hoursDefault.closeMin;
  const coords = place.coordinates;
  if (!Array.isArray(coords) || coords.length !== 2) return general;
  try {
    const sun = sunsetUtc(new Date(new Date().getFullYear(), 5, 21), Number(coords[0]), Number(coords[1]));
    if (!sun) return general;
    const setMin = cairoMinutes(sun);
    return close <= setMin - 120 ? late : general;
  } catch { return general; }
}

const placeById = new Map((DATA.placeDirectory || []).map(p => [p.id, p]));

const sessions = (DATA.sessions || []).map(s => {
  const place = placeById.get(s.placeId) || {};
  const packages = Array.isArray(s.packages) ? s.packages.map(pk => ({
    name: String(pk.name || ''),
    price: String(pk.price || ''),
    durationMin: Number(pk.durationMin) || null
  })).filter(pk => pk.name) : [];
  return {
    id: s.id,
    name: s.name || '',
    placeId: s.placeId || '',
    place: place.name || '',
    area: place.area || s.area || '',
    photographer: s.photographer || '',
    url: '/sessions/' + s.id + '/',
    bookable: bookingSessions.includes(s.id) && packages.length > 0,
    packages
  };
});

const places = (DATA.placeDirectory || []).map(p => ({
  id: p.id,
  name: p.name || '',
  area: p.area || '',
  description: String(p.description || ''),
  coordinates: Array.isArray(p.coordinates) ? p.coordinates : null,
  url: '/places/' + p.id + '/',
  published: p.published !== false && !hiddenPlaces.includes(String(p.id))
}));

/* صفحة موجودة فعلًا = مسار في seo-data (نفس اللي الموقع بيخدمه). أي جلسة أو مكان
   مالوش مسار بيتشال، عشان البوت ما يبعتش لينك ميت. */
let routes = {};
try {
  const seo = await import(path.join(root, 'worker/seo-data.js'));
  routes = (seo.SEO && seo.SEO.routes) || {};
} catch {}
const hasRoute = p => Object.prototype.hasOwnProperty.call(routes, p);
const liveSessions = sessions.filter(s => hasRoute(s.url));
const livePlaces = places.filter(p => hasRoute(p.url)).map(p => {
  const extra = placeFacts[String(p.id)] || {};
  const entry = {
    id: p.id,
    name: p.name,
    area: p.area,
    description: p.description,
    url: p.url,
    published: p.published,
    bestTime: bestTimeFor(p)
  };
  /* النوع والسعة المؤكدين من جدول بيانات الأماكن (مش تصنيف قصير ولا تخمين). */
  if (extra.type) entry.type = extra.type;
  entry.hours = extra.hours || hoursDefault.ar;
  /* مكان فيه جزء داخلي وجزء خارجي: سطرين بدل سطر واحد. */
  if (extra.parts === 'both') {
    entry.bestTimeIndoor = 'أي وقت';
    entry.bestTimeOutdoor = bestTimeFor(p);
    delete entry.bestTime;
  }
  return entry;
});
const droppedSessions = sessions.filter(s => !hasRoute(s.url)).map(s => s.id);
const droppedPlaces = places.filter(p => !hasRoute(p.url)).map(p => p.id);
if (droppedSessions.length) console.warn('جلسات اتشالت (مالهاش صفحة): ' + droppedSessions.join(', '));
if (droppedPlaces.length) console.warn('أماكن اتشالت (مالهاش صفحة): ' + droppedPlaces.join(', '));

const out = '/** مولّد آليًا من scripts/facts.mjs — ممنوع التعديل بإيد. */\n' +
  'export const HIDDEN_PLACES = ' + JSON.stringify(hiddenPlaces) + ';\n' +
  'export const FACTS_PLACES = ' + JSON.stringify(livePlaces, null, 0) + ';\n' +
  'export const FACTS_SESSIONS = ' + JSON.stringify(liveSessions, null, 0) + ';\n' +
  'export const FACTS_PLACE_STYLES = ' + JSON.stringify(placeStyles, null, 0) + ';\n' +
  'export const FACTS_PLACE_STYLE = ' + JSON.stringify(placeStyleMap, null, 0) + ';\n';

fs.writeFileSync(path.join(root, 'worker/facts-data.js'), out);
console.log('facts:', liveSessions.length, 'جلسة،', livePlaces.length, 'مكان،', liveSessions.filter(s => s.bookable).length, 'جلسة فيها حجز');
