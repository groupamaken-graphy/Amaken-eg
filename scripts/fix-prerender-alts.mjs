// بيصلّح وصف الصور في النسخ اللي بتتبعت من السيرفر (public/prerender):
// صورة الغلاف بتاخد الوصف الحقيقي بتاعها، وصور المعرض بتاخد المكان والجلسة والمصور ورقم الصورة.
// بيتشغل بعد أي تغيير في الوصف:  node scripts/fix-prerender-alts.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const dataPath = path.join(root, 'public/assets/js/amaken-data.js');
const src = fs.readFileSync(dataPath, 'utf8');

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

const sessions = literal('window.AMAKEN_DATA.sessions=[');
const byId = new Map(sessions.map(s => [s.id, s]));

const esc = value => String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let files = 0, covers = 0, gallery = 0;
for (const name of fs.readdirSync(path.join(root, 'public/prerender'))) {
  if (!name.startsWith('sessions__') || !name.endsWith('.html')) continue;
  const id = name.slice('sessions__'.length, -'.html'.length);
  const session = byId.get(id);
  if (!session) continue;
  const file = path.join(root, 'public/prerender', name);
  let html = fs.readFileSync(file, 'utf8');
  const before = html;
  const coverAlt = session.coverAlt ? String(session.coverAlt) : '';
  const photographer = session.photographer || 'إبراهيم مطر';

  if (coverAlt) {
    html = html.replace(/(<img[^>]*class="cv-img"[^>]*?)alt="[^"]*"/, (m, head) => head + 'alt="' + esc(coverAlt) + '"');
    if (html !== before) covers++;
  }

  let index = 0;
  html = html.replace(/<img([^>]*)>/g, (match, attrs) => {
    if (/class="cv-img"/.test(attrs) || !/alt="/.test(attrs)) return match;
    if (!/\/images\/sessions\//.test(attrs)) return match;
    if (/class="(hs-img|sc-|card-|c2-|thumb)/.test(attrs)) return match;
    const file = (String(attrs).match(/\/images\/sessions\/[^/]+\/([^"?]+)/) || [])[1] || '';
    const own = session.photoAlts && file ? session.photoAlts[decodeURIComponent(file)] : '';
    const alt = own || (index === 0 && coverAlt ? coverAlt : session.name + ' — جلسة تصوير ' + photographer + ' — صورة ' + (index + 1));
    index++;
    gallery++;
    return '<img' + attrs.replace(/alt="[^"]*"/, 'alt="' + esc(alt) + '"') + '>';
  });

  if (html !== before) { fs.writeFileSync(file, html); files++; }
}

console.log(JSON.stringify({ files, covers, gallery }));
