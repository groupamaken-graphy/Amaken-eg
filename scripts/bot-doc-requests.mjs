// يجهّز طلبات batchUpdate لتحديث القسم ١ في مستند دستور البوت.
// المدخل: ملف JSON اللي راجع من google-docs get، ومحتوى القسم من bot-doc.mjs.
// المخرج: ملفات جاهزة تتحط في tools google-docs batch-update بالترتيب:
//   delete → insert → style
//   node scripts/bot-doc-requests.mjs <doc.json> <section.md> <outdir>
import fs from 'node:fs';

const [docPath, sectionPath, outDir] = process.argv.slice(2);
if (!docPath || !sectionPath || !outDir) {
  console.error('usage: node scripts/bot-doc-requests.mjs <doc.json> <section.md> <outdir>');
  process.exit(1);
}
const doc = JSON.parse(fs.readFileSync(docPath, 'utf8')).document;
const body = doc.tabs[0].documentTab.body.content;
const paras = [];
for (const el of body) {
  const p = el.paragraph;
  if (!p) continue;
  const text = (p.elements || []).map(r => (r.textRun || {}).content || '').join('').trim();
  paras.push({ start: el.startIndex, end: el.endIndex, text });
}
const from = paras.find(p => p.text.startsWith('١. جدول الحقائق'));
const to = paras.find(p => p.text.startsWith('٢. ترتيب الشغل'));
if (!from || !to) throw new Error('section 1 boundaries not found');

const content = fs.readFileSync(sectionPath, 'utf8').replace(/\n+$/, '');
const lines = content.split('\n');
const text = lines.join('\n') + '\n';
const START = from.start;

const SUB = ['الأماكن اللي على الموقع (', 'وصف سطر واحد', 'مواعيد المكان', 'قواعد الحجز اللي لازم', 'الجلسات اللي على الموقع (', 'الجلسات اللي فيها باقة', 'المصورين اللي على الموقع (', 'حاجات ثابتة'];
const styleReqs = [{ updateParagraphStyle: { range: { startIndex: START, endIndex: to.start }, paragraphStyle: { namedStyleType: 'NORMAL_TEXT' }, fields: 'namedStyleType' } }];
let off = 0;
for (const ln of lines) {
  const at = START + off;
  off += ln.length + 1;
  if (!ln.trim()) continue;
  if (ln.startsWith('١. جدول الحقائق')) styleReqs.push({ updateParagraphStyle: { range: { startIndex: at, endIndex: at + ln.length + 1 }, paragraphStyle: { namedStyleType: 'HEADING_2' }, fields: 'namedStyleType' } });
  else if (SUB.some(s => ln.startsWith(s))) styleReqs.push({ updateParagraphStyle: { range: { startIndex: at, endIndex: at + ln.length + 1 }, paragraphStyle: { namedStyleType: 'HEADING_3' }, fields: 'namedStyleType' } });
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outDir + '/1-delete.json', JSON.stringify({ requests: [{ deleteContentRange: { range: { startIndex: START, endIndex: to.start } } }] }));
fs.writeFileSync(outDir + '/2-insert.json', JSON.stringify({ requests: [{ insertText: { location: { index: START }, text } }] }, null, 0));
fs.writeFileSync(outDir + '/3-style.json', JSON.stringify({ requests: styleReqs }, null, 0));
console.log(JSON.stringify({ from: START, to: to.start, chars: text.length, styleRequests: styleReqs.length }));
