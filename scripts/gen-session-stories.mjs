// حكاية الجلسة في سطرين: المناسبة، والمكان، واللون العام للصور.
// اللون بيتقاس من صور الجلسة نفسها (متوسط السطوع ودفء اللون)، مش من تخمين.
//   node scripts/gen-session-stories.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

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

const sessions = literal('window.AMAKEN_DATA.sessions=[').filter(s => !s.hidden);
const places = literal('window.AMAKEN_DATA.placeDirectory=[');
const placeById = new Map(places.map(p => [p.id, p]));
const occasions = (() => {
  const m = src.match(/window\.AMAKEN_DATA\.placeOccasions=(\{[\s\S]*?\});/);
  return m ? new Function('return ' + m[1])() : {};
})();

const imgDir = path.join(root, 'public', 'images', 'sessions');
const exists = rel => fs.existsSync(path.join(root, 'public', rel));

/* صورة واحدة ممثلة لكل جلسة: الغلاف لو موجود، وإلا أول صورة في الفولدر. */
function heroOf(session) {
  const folder = session.imageFolder || session.id;
  const files = Array.isArray(session.photoFiles) ? session.photoFiles : [];
  const candidates = [];
  if (files.length) candidates.push(files[0]);
  candidates.push('cover.webp', '01.webp');
  for (const f of candidates) {
    const rel = '/images/sessions/' + folder + '/' + f;
    if (exists(rel)) return path.join(root, 'public', rel);
  }
  return '';
}

function stats(file) {
  try {
    const out = execFileSync('identify', ['-format', '%[fx:mean] %[fx:mean.r] %[fx:mean.b]', file], { encoding: 'utf8' }).trim();
    const [l, r, b] = out.split(/\s+/).map(Number);
    if (![l, r, b].every(Number.isFinite)) return null;
    return { light: l, warm: r - b };
  } catch {
    return null;
  }
}

/* الكلمات بتتوصف بالقياس: سطوع متوسط، ودفء (أحمر مقابل أزرق). */
function lightWord(st) {
  if (!st) return '';
  if (st.light >= 0.55) return 'نهارية فاتحة';
  if (st.light >= 0.42) return 'نهارية هادية';
  if (st.light >= 0.32) return 'متوسطة الإضاءة';
  return 'ليلية أو خفيفة الإضاءة';
}
function warmWord(st) {
  if (!st) return '';
  if (st.warm >= 0.16) return 'دافية';
  if (st.warm >= 0.06) return 'مايلة للدفء';
  if (st.warm >= -0.02) return 'متوازنة';
  return 'باردة شوية';
}

const occasionOf = placeId => {
  const list = occasions[placeId] || [];
  return list[0] || '';
};

const shortArea = value => {
  const first = String(value || '').split('،')[0].replace(/\s*\d{5,7}\s*$/, '').trim();
  return first;
};

/* كل جلسة بتاخد صياغة مختلفة عشان السطور ما تتكررش بنفس الشكل. */
const OPENERS = [
  (occ, place) => `جلسة ${occ} في ${place}`,
  (occ, place) => `${occ} في ${place}`,
  (occ, place) => `تصوير ${occ} داخل ${place}`,
  (occ, place) => `جلسة ${occ} في ${place}`
];
const LIGHT_LINES = [
  (light, warm) => `الصور ${light}، ودرجاتها ${warm}.`,
  (light, warm) => `الصور ${light}، وألوانها ${warm}.`,
  (light, warm) => `الصور ${light}، ودرجات الألوان ${warm}.`,
  (light, warm) => `الصور ${light}، والألوان ${warm}.`
];
const hash = text => {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
};

const out = {};
for (const session of sessions) {
  const place = placeById.get(session.placeId) || null;
  const placeName = (place && place.name) || session.name || '';
  const occ = occasionOf(session.placeId) || '';
  if (!placeName || !occ) continue;
  const st = stats(heroOf(session));
  const light = lightWord(st);
  const warm = warmWord(st);
  if (!light) continue;
  const seed = hash(session.id);
  const line1 = OPENERS[seed % OPENERS.length](occ, placeName);
  const line2 = LIGHT_LINES[((seed >> 3) >>> 0) % LIGHT_LINES.length](light, warm);
  out[session.id] = { text: line1 + '. ' + line2, light, warm, source: shortArea(place.area) };
}

const file = path.join(root, 'public', 'assets', 'js', 'session-stories.js');
const body = '/* مولّد آليًا من scripts/gen-session-stories.mjs — الحكاية من بيانات الجلسة\n'
  + '   ومن قياس إضاءة وصور الجلسة نفسها. مفيش سعر ولا وعد ولا رقم من عندنا. */\n'
  + 'window.SESSION_STORY=' + JSON.stringify(out) + ';\n';
fs.writeFileSync(file, body);
console.log(JSON.stringify({ sessions: Object.keys(out).length, sample: Object.entries(out).slice(0, 3) }, null, 1));
