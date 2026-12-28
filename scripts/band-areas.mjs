// يبني سطر المناطق في باند الفوتر من نفس القائمة المحسوبة اللي الموقع بيستخدمها،
// ويكتبه جوه الصفحات الثابتة وقت البناء — عشان إضافة منطقة ما تحتاجش تعديل يدوي،
// وما يحصلش تبديل في السطر بعد التحميل.
//
// المصدر الوحيد للقائمة هو AREA_PAGES جوه app.js، وعدد الأماكن من placeDirectory.
// الترتيب زي الموقع، والسقف خمس مناطق وبعدها «كل المناطق».
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const APP = path.join(ROOT, 'public/assets/js/app.js');
const DATA = path.join(ROOT, 'public/assets/js/amaken-data.js');
const PAGES = [
  'public/index.html',
  'public/about/index.html',
  'public/faq/index.html',
  'public/areas/index.html',
  'public/areas/maadi/index.html',
  'public/areas/giza/index.html',
  'public/areas/nasr-city/index.html',
  'public/404.html'
];

const app = fs.readFileSync(APP, 'utf8');
const tableMatch = app.match(/const AREA_PAGES=\[([\s\S]*?)\n\];/);
if (!tableMatch) throw new Error('AREA_PAGES not found in app.js');
const AREA_PAGES = new Function('return [' + tableMatch[1] + '];')();
const hiddenMatch = app.match(/hiddenPlaceIds\s*=\s*\[([\s\S]*?)\]/);
const hiddenIds = hiddenMatch ? new Function('return [' + hiddenMatch[1] + '];')() : [];

const sandbox = { AMAKEN_DATA: {} };
new Function('window', fs.readFileSync(DATA, 'utf8'))(sandbox);
const directory = (sandbox.AMAKEN_DATA.placeDirectory || []).filter(
  place => place && place.published === true && !hiddenIds.includes(place.id)
);

const list = AREA_PAGES.map(area => ({ slug: area.slug, label: area.label, n: 0 }));
for (const place of directory) {
  const text = String(place.area || '');
  const hit = AREA_PAGES.find(area => area.match.test(text));
  if (hit) list.find(item => item.slug === hit.slug).n += 1;
}
const top = list.filter(item => item.n > 0).slice(0, 5);
const dot = '<span class="ab-dot" aria-hidden="true">·</span>';
const links = top.map(item => `<a href="/areas/${item.slug}/">${item.label}</a>`).join(dot) + dot + '<a href="/areas/">كل المناطق</a>';
const block = `<div class="ab-areas"><h3 class="ab-kicker">أماكن حسب المنطقة</h3><p class="ab-line">${links}</p></div>`;

let touched = 0;
for (const rel of PAGES) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('class="ab-areas"')) continue;
  const next = html.replace(/<div class="ab-areas">[\s\S]*?<\/div>/, block);
  if (next !== html) { fs.writeFileSync(file, next); touched += 1; }
}
console.log(JSON.stringify({
  areas: top.map(item => `${item.label}:${item.n}`),
  line: top.map(item => item.label).join(' · ') + ' · كل المناطق',
  pages: touched
}, null, 1));
