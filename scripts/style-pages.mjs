// صفحات طابع المكان: صفحة لكل طابع فيه أماكن منشورة (نهري / خضرة / داخلي / كلاسيكي / أثري).
// بتتبني من بيانات الأماكن نفسها، وكل مكان بياخد كارت زي كروت المناطق.
//   node scripts/style-pages.mjs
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

const STYLES = [
  { id: 'river', name: 'نهري', line: 'أماكن على النيل أو على الماء' },
  { id: 'green', name: 'خضرة', line: 'أماكن فيها حديقة أو مساحة خضرا' },
  { id: 'indoor', name: 'داخلي', line: 'أماكن التصوير فيها جوه مبنى' },
  { id: 'classic', name: 'كلاسيكي', line: 'أماكن بطابع كلاسيكي' },
  { id: 'heritage', name: 'أثري', line: 'أماكن بطابع أثري' }
];

const snapshotPath = path.join(here, 'places-styles.json');
async function livePlaces() {
  try {
    const response = await fetch('https://ph.groupamaken.workers.dev/api/places', { headers: { 'user-agent': 'amaken-style-pages' } });
    if (response.ok) {
      const data = await response.json();
      const rows = (data.places || []).map(p => ({ id: p.id, name: p.name, area: p.area, description: p.description, style: p.style || '' })).filter(p => p.id);
      if (rows.length) { fs.writeFileSync(snapshotPath, JSON.stringify(rows, null, 2) + '\n'); return rows; }
    }
  } catch (error) {}
  if (fs.existsSync(snapshotPath)) return JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
  throw new Error('مش عارفين الأماكن: مفيش اتصال بالموقع ومفيش نسخة محفوظة.');
}

const places = await livePlaces();
const sessions = literal('window.AMAKEN_DATA.sessions=[').filter(s => !s.hidden);
const exists = rel => rel && fs.existsSync(path.join(root, 'public', rel));
const coverOf = place => {
  const own = sessions.filter(s => s.placeId === place.id);
  for (const s of own) {
    const folder = s.imageFolder || s.id;
    const candidates = [];
    if (Array.isArray(s.photoFiles)) for (const f of s.photoFiles) candidates.push('/images/sessions/' + folder + '/' + f);
    candidates.push('/images/sessions/' + folder + '/cover.webp', '/images/sessions/' + folder + '/01.webp');
    for (const rel of candidates) if (exists(rel)) return rel;
  }
  return '';
};
const shortArea = value => {
  const first = String(value || '').split('،')[0].replace(/\s*\d{5,7}\s*$/, '').trim();
  if (first.length <= 34) return first;
  const cut = first.slice(0, 34); const at = cut.lastIndexOf(' ');
  return (at > 12 ? cut.slice(0, at) : cut).trim();
};
const esc = value => String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const arNum = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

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
.area-lines{list-style:none;margin:20px 0 0;padding:0}
.area-lines li{position:relative;padding-inline-start:17px;margin:0 0 5px;font-size:15px;line-height:1.95;color:#3f3a33}
.area-lines li::before{content:"";position:absolute;inset-inline-start:0;top:.95em;width:5px;height:5px;border-radius:50%;background:#A7834D}
</style>`;

const built = [];
for (const st of STYLES) {
  const list = places.filter(p => String(p.style || '') === st.id);
  if (!list.length) continue;
  const cards = list.map(p => {
    const cover = coverOf(p);
    const area = shortArea(p.area);
    return '<a class="area-card" href="/places/' + encodeURIComponent(p.id) + '/">'
      + (cover ? '<img src="' + esc(cover) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '<span class="area-noimg" aria-hidden="true">A</span>')
      + '<div class="area-body"><h3>' + esc(p.name) + '</h3><p>' + esc(area) + '</p></div></a>';
  }).join('');
  const others = STYLES.filter(x => x.id !== st.id && places.some(p => p.style === x.id));
  const page = head
    .replace(/<title>[\s\S]*?<\/title>/, '<title>أماكن تصوير بطابع ' + esc(st.name) + ' | Amaken</title>')
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(arNum(list.length) + ' أماكن تصوير بطابع ' + st.name + ' على أماكن، بصور من جلسات حقيقية في كل مكان.') + '">')
    .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://ph.groupamaken.workers.dev/styles/' + st.id + '/">')
    .replace('</head>', style + extraStyle + '\n</head>')
    + '\n' + header
    + '\n<main class="about-page">\n'
    + '<h1>أماكن تصوير بطابع ' + esc(st.name) + '</h1>\n'
    + '<p class="about-lead">' + esc(st.line) + '</p>\n'
    + '<ul class="area-lines"><li>' + esc(arNum(list.length)) + (list.length === 1 ? ' مكان' : ' أماكن') + ' بطابع ' + esc(st.name) + ' على الموقع.</li></ul>\n'
    + '<div class="area-grid">' + cards + '</div>\n'
    + '<div class="area-list">' + others.map(x => '<a href="/styles/' + x.id + '/">طابع ' + esc(x.name) + '</a>').join('') + '<a href="/places/">كل الأماكن</a></div>\n'
    + '</main>\n' + audienceBand + '\n' + footer + '\n</body>\n</html>\n';
  const dir = path.join(root, 'public', 'styles', st.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  built.push({ style: st.id, places: list.length });
}
/* نسخة للبوت: أي طابع له صفحة فعلًا، عشان /api/bot/facts ما يبعتش لينك لصفحة مش موجودة. */
const pageRows = STYLES.filter(st => built.some(b => b.style === st.id)).map(st => ({
  id: st.id,
  name: st.name,
  line: st.line,
  url: '/styles/' + st.id + '/',
  count: (built.find(b => b.style === st.id) || {}).places || 0
}));
fs.writeFileSync(path.join(root, 'worker/style-pages-data.js'),
  '/** مولّد آليًا من scripts/style-pages.mjs — ممنوع التعديل بإيد. */\n' +
  'export const STYLE_PAGES = ' + JSON.stringify(pageRows, null, 0) + ';\n');
console.log(JSON.stringify({ built, pages: pageRows.length }, null, 1));
