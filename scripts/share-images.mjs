// صورة مشاركة ١٢٠٠×٦٣٠ لكل جلسة، عشان اللينك على واتساب وفيسبوك يطلع بعرض مش مقصوص.
// بتختار أوسع صورة أفقية في فولدر الجلسة وتقصها من النص.
//   node scripts/share-images.mjs            # بيعمل الناقص بس
//   node scripts/share-images.mjs --force    # بيعيد عمل الكل
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const OUT = path.join(root, 'public', 'images', 'share');
const force = process.argv.includes('--force');
const W = 1200, H = 630;

const src = fs.readFileSync(path.join(root, 'public/assets/js/amaken-data.js'), 'utf8');
const start = src.indexOf('window.AMAKEN_DATA.sessions=[');
const open = src.indexOf('[', start);
let depth = 0, quote = null, esc = false, end = -1;
for (let i = open; i < src.length; i++) {
  const c = src[i];
  if (quote) {
    if (esc) esc = false;
    else if (c === '\\') esc = true;
    else if (c === quote) quote = null;
    continue;
  }
  if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
  if (c === '[') depth++;
  else if (c === ']') { depth--; if (!depth) { end = i; break; } }
}
const sessions = new Function('return ' + src.slice(open, end + 1))();

fs.mkdirSync(OUT, { recursive: true });

function size(file) {
  try {
    const out = execFileSync('magick', ['identify', '-format', '%w %h', file]).toString().trim().split(/\s+/).map(Number);
    return { w: out[0], h: out[1] };
  } catch { return null; }
}

function folderOf(s) {
  const folder = s.imageFolder || s.id;
  const dir = path.join(root, 'public', 'images', 'sessions', folder);
  return fs.existsSync(dir) ? { dir, folder } : null;
}

const made = [];
const skipped = [];
for (const s of sessions) {
  const target = path.join(OUT, s.id + '.jpg');
  if (!force && fs.existsSync(target)) { skipped.push(s.id); continue; }
  const found = folderOf(s);
  if (!found) { skipped.push(s.id + ' (مفيش فولدر)'); continue; }
  const files = fs.readdirSync(found.dir).filter(f => /\.webp$/i.test(f) && !/\.(480|960)\.webp$/i.test(f));
  let best = null;
  for (const f of files) {
    const full = path.join(found.dir, f);
    const dim = size(full);
    if (!dim || !dim.w || !dim.h) continue;
    const ratio = dim.w / dim.h;
    if (dim.w < 900) continue;
    if (!best || ratio > best.ratio) best = { full, ratio, w: dim.w, h: dim.h };
  }
  if (!best) { skipped.push(s.id + ' (مفيش صورة مناسبة)'); continue; }
  execFileSync('magick', [
    best.full,
    '-resize', `${W}x${H}^`,
    '-gravity', 'center',
    '-extent', `${W}x${H}`,
    '-quality', '82',
    '-strip',
    target
  ]);
  made.push({ id: s.id, from: path.basename(best.full), ratio: Number(best.ratio.toFixed(2)), bytes: fs.statSync(target).size });
}

console.log(JSON.stringify({ made: made.length, skipped: skipped.length, details: made, missing: skipped }, null, 1));
