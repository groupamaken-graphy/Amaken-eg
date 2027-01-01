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
  /* القوايم دي مكتوبة بمفاتيح من غير علامات تنصيص، فبنتقيّمها كود مش JSON. */
  const m = src.match(new RegExp(name + '\\s*=\\s*(\\[[\\s\\S]*?\\]|\\{[\\s\\S]*?\\})'));
  if (!m) throw new Error('مش لاقي ' + name + ' في app.js');
  return new Function('return ' + m[1])();
};
const placeStyles = literalJS(appSrc, 'PLACE_STYLES');
const placeStyleMap = literalJS(appSrc, 'PLACE_STYLE');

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
const livePlaces = places.filter(p => hasRoute(p.url));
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
