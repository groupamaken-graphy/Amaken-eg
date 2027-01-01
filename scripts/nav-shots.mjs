/* يضيف بند «لقطات» في القائمة العلوية جوه HTML نفسه (مش بالجافاسكريبت)
   في مكانه الخامس بالظبط. بيشتغل أكتر من مرة من غير ما يكرر البند.
   الاستخدام: node scripts/nav-shots.mjs */
import fs from 'node:fs';
import path from 'node:path';

const LINK = '<a href="/shots/">لقطات</a>';
const POSITION = 7; // البند الثامن (zero-based)

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

let touched = 0, already = 0, skipped = [];
for (const file of walk('public')) {
  let html = fs.readFileSync(file, 'utf8');
  const match = html.match(/<nav id="site-nav"[^>]*>([\s\S]*?)<\/nav>/);
  if (!match) { skipped.push(file); continue; }
  const inner = match[1];
  if (inner.includes('href="/shots/"')) { already++; continue; }
  const links = inner.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) || [];
  if (!links.length) { skipped.push(file); continue; }
  const next = links.slice();
  next.splice(Math.min(POSITION, next.length), 0, LINK);
  html = html.replace(match[0], match[0].replace(inner, next.join('')));
  fs.writeFileSync(file, html);
  touched++;
}
console.log('updated:', touched, '| already had it:', already, '| no static nav:', skipped.length);
