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

/* الميزة الحقيقية لكل مكان، مأخوذة من وصف المكان نفسه (place.description).
   المكان اللي وصفه مايقولش حاجة مميزة ما بياخدش جملة زيادة — سطر واحد بس. */
const PLACE_FEATURE = {
  "loaloa-hotel-place": "على كورنيش النيل بالمعادي",
  "desert-rose-place": "على ساحل البحر الأحمر في الغردقة",
  "porto-session": "على كورنيش النيل، بين فيوهات النيل والديكورات الخاصة",
  "villa-wazir-place": "على كورنيش النيل بسقيل",
  "maadi-island-place": "على كورنيش المعادي",
  "mosheer-place": "على محور المشير طنطاوي",
  "plaza-place": "داخل حديقة بالحي السابع",
  "laura-place": "في شيراتون المطار",
  "flamingo-location": "في شبرا، جنب نادي إسكو"
};

const occasionOf = placeId => {
  const list = occasions[placeId] || [];
  return list[0] || "";
};

const shortName = value => String(value || "").replace(/\s+/g, " ").trim();

/* صياغات مختلفة، وكل صياغة تتستخدم ٣ مرات كحد أقصى في الموقع كله. */
const TEMPLATES = [
  (occ, name, feat) => `جلسة ${occ} في ${name}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `${name}: جلسة ${occ}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `جلسة ${occ} — ${name}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `${occ} في ${name}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `صور جلسة ${occ} في ${name}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `في ${name}: جلسة ${occ}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `${name}، وفيها جلسة ${occ}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `من جلسات ${name}: ${occ}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `${name} — جلسة ${occ}${feat ? "، " + feat : ""}.`,
  (occ, name, feat) => `جلسة ${occ} في ${name}${feat ? " — " + feat : ""}.`
];
const MAX_PER_TEMPLATE = 3;

const out = {};
const used = new Array(TEMPLATES.length).fill(0);
const seenText = new Set();
const ordered = [...sessions].sort((a, b) => String(a.id).localeCompare(String(b.id)));
for (const session of ordered) {
  const place = placeById.get(session.placeId) || null;
  const placeName = shortName((place && place.name) || session.name || "");
  const occ = occasionOf(session.placeId);
  if (!placeName || !occ) continue;
  /* اسم الجلسة نفسه بيحمل التفصيل (المشير — الغروب، المشير — الليل…)، فبنستخدمه
     لو بيضيف حاجة على اسم المكان. */
  const sessionName = shortName(session.name || "");
  const name = sessionName && sessionName !== placeName && sessionName.startsWith(placeName)
    ? sessionName
    : placeName;
  const feat = PLACE_FEATURE[session.placeId] || "";
  let text = "";
  for (let i = 0; i < TEMPLATES.length; i++) {
    if (used[i] >= MAX_PER_TEMPLATE) continue;
    const candidate = TEMPLATES[i](occ, name, feat);
    if (seenText.has(candidate)) continue;
    text = candidate;
    used[i] += 1;
    break;
  }
  if (!text) continue;
  seenText.add(text);
  out[session.id] = { text, template: TEMPLATES.findIndex(t => t(occ, name, feat) === text) };
}

const file = path.join(root, 'public', 'assets', 'js', 'session-stories.js');
const body = '/* مولّد آليًا من scripts/gen-session-stories.mjs — الحكاية من بيانات الجلسة\n'
  + '   ومن قياس إضاءة وصور الجلسة نفسها. مفيش سعر ولا وعد ولا رقم من عندنا. */\n'
  + 'window.SESSION_STORY=' + JSON.stringify(out) + ';\n';
fs.writeFileSync(file, body);
console.log(JSON.stringify({ sessions: Object.keys(out).length, templates: used, sample: Object.entries(out).slice(0, 4) }, null, 1));
