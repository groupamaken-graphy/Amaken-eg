// صفحة «أخبار أماكن التصوير» على /news/ + صفحة لكل خبر.
// كل المحتوى متولّد من بيانات الموقع نفسها (أماكن، جلسات، مصورين)، والتواريخ من أول كوميت
// ظهر فيه العنصر في بيانات الموقع — مفيش رقم ولا تاريخ متألف.
//   node scripts/news-pages.mjs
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
    if (quote) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '[') depth++; else if (c === ']') { depth--; if (!depth) { end = k; break; } }
  }
  return new Function('return ' + src.slice(open, end + 1))();
}
const snapshotPath = path.join(here, 'places-published.json');
async function publishedIds() {
  try {
    const r = await fetch('https://ph.groupamaken.workers.dev/api/places', { headers: { 'user-agent': 'amaken-news' } });
    if (r.ok) { const d = await r.json(); const ids = (d.places || []).map(p => p.id).filter(Boolean); if (ids.length) { fs.writeFileSync(snapshotPath, JSON.stringify(ids, null, 2) + '\n'); return new Set(ids); } }
  } catch {}
  if (fs.existsSync(snapshotPath)) return new Set(JSON.parse(fs.readFileSync(snapshotPath, 'utf8')));
  throw new Error('مفيش بيانات أماكن');
}
const published = await publishedIds();
const places = literal('window.AMAKEN_DATA.placeDirectory=[').filter(p => p.published && published.has(p.id));
/* المدينة والمحافظة لكل مكان: نفس اللي في amaken-data.js، بتدخل في فهرس البحث
   عشان البحث بالمحافظة أو المدينة يلاقي المكان. */
const placeGeo = (() => {
  const i = src.indexOf('window.AMAKEN_DATA.placeGeo=');
  if (i < 0) return {};
  const open = src.indexOf('{', i);
  let depth = 0, quote = null, esc = false, end = -1;
  for (let k = open; k < src.length; k++) {
    const c = src[k];
    if (quote) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) { end = k; break; } }
  }
  return new Function('return ' + src.slice(open, end + 1))();
})();
const allSessions = literal('window.AMAKEN_DATA.sessions=[').filter(s => !s.hidden);
/* الجلسات المنشورة بس — نفس قاعدة /sessions/ وخريطة الموقع (D1: status=published).
   مصدرها خريطة الموقع نفسها؛ لو الخريطة رجعت فاضية بنوقف بدل ما نولّد أخبار لصفحات ٤٠٤. */
async function publishedSessionIds() {
  const r = await fetch('https://ph.groupamaken.workers.dev/sitemap.xml', { headers: { 'user-agent': 'amaken-news' } });
  if (!r.ok) throw new Error('sitemap رجع ' + r.status);
  const xml = await r.text();
  const ids = new Set();
  for (const m of xml.matchAll(/<loc>[^<]*\/sessions\/([^/<]+)\/<\/loc>/g)) ids.add(decodeURIComponent(m[1]));
  if (!ids.size) throw new Error('مفيش جلسات منشورة في خريطة الموقع');
  return ids;
}
const publishedSessionSet = await publishedSessionIds();
const sessions = allSessions.filter(s => publishedSessionSet.has(s.id));
const droppedSessions = allSessions.filter(s => !publishedSessionSet.has(s.id)).map(s => s.id);
const appSrc = fs.readFileSync(path.join(root, 'public/assets/js/app.js'), 'utf8');
const newSessionIds = (appSrc.match(/const newSessionIds=\[([^\]]*)\]/) || [])[1] || '';
const NEW_SESSIONS = (new Function('return [' + newSessionIds + ']'))();
const exists = rel => rel && fs.existsSync(path.join(root, 'public', rel));
const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- التواريخ الحقيقية: أول كوميت ظهر فيه العنصر في بيانات الموقع ---------- */
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const arNum = n => String(n).replace(/\d/g, d => AR_DIGITS[Number(d)]);
const arDate = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  return arNum(Number(m[3])) + ' ' + AR_MONTHS[Number(m[2]) - 1] + ' ' + arNum(m[1]);
};
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const enDate = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  return Number(m[3]) + ' ' + EN_MONTHS[Number(m[2]) - 1] + ' ' + m[1];
};
const dateCache = new Map();
function firstPublish(needle) {
  if (!needle) return '';
  if (dateCache.has(needle)) return dateCache.get(needle);
  let out = '';
  try {
    const log = execFileSync('git', ['log', '-S' + needle, '--reverse', '--format=%cs', '--', 'public/assets/js/amaken-data.js'], { cwd: root, encoding: 'utf8' })
      .split('\n').map(s => s.trim()).filter(Boolean);
    out = log[0] || '';
  } catch { out = ''; }
  dateCache.set(needle, out);
  return out;
}

const TODAY = '2027-01-01';
const sessionsOf = id => sessions.filter(s => s.placeId === id);
const prices = list => list.flatMap(x => (x.packages || []).map(p => Number(String(p.price || '').replace(/[^\d.]/g, '')))).filter(n => n > 0);
const isEnglish = t => /^[\x20-\x7E]+$/.test(String(t || '').trim());
const shortArea = p => String((p && p.area) || '').split('،').slice(0, 2).join('،').trim();
const sentence = (t, n = 1) => String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!؟])\s+/).slice(0, n).join(' ').trim();
const photoCount = s => {
  const list = Array.isArray(s.photoFiles) ? s.photoFiles.length : 0;
  if (list) return list;
  const folder = s.imageFolder || s.id;
  try { return fs.readdirSync(path.join(root, 'public/images/sessions', folder)).filter(f => /^\d+\.webp$/.test(f)).length; } catch { return 0; }
};
const coverOf = place => {
  const own = sessionsOf(place.id);
  const folders = own.map(s => s.imageFolder || s.id);
  if (place.folder) folders.push(place.folder);
  for (const folder of folders) {
    for (const rel of ['/images/sessions/' + folder + '/cover.webp', '/images/sessions/' + folder + '/01.webp']) if (exists(rel)) return rel;
    const s = own.find(x => (x.imageFolder || x.id) === folder);
    if (s && Array.isArray(s.photoFiles)) for (const f of s.photoFiles) { const rel = '/images/sessions/' + folder + '/' + f; if (exists(rel)) return rel; }
  }
  return '';
};
const galleryOf = place => {
  const own = sessionsOf(place.id);
  const out = [];
  for (const s of own) {
    const folder = s.imageFolder || s.id;
    for (const f of (s.photoFiles || []).slice(0, 2)) { const rel = '/images/sessions/' + folder + '/' + f; if (exists(rel)) out.push(rel); }
    if (out.length >= 3) break;
  }
  return out.slice(0, 3);
};

/* صورة الغلاف: قاعدة مسعد — أصل حاد بعرض ١٢٠٠px على الأقل، مش مكبّر، ومفيش صورة وحشة.
   ڤيلا ريحانة كانت بتاخد cover.webp بعرض ٣٦٠px وطلعت مبكسلة على الموبايل، فبقت من صورة الجلسة الأصلية. */
const COVER_OVERRIDES = {
  'rehana-place': '/images/sessions/rehana/21.webp'
};

/* ---------- الأخبار من بيانات حقيقية ---------- */
const items = [];
const push = it => items.push(it);

/* ١) بيانات المكان: رسوم الدخول وتليفون الحجز — بس للأماكن اللي بياناتها مكتوبة عندنا.
   المصدر المكتوب: مستند «تفاصيل الأماكن من مسعد» — رسالة مسعد في الشات، ١ يناير ٢٠٢٧.
   أي مكان مش في القايمة دي: مفيش خبر بيانات مكان، ومفيش سطر فاضي. */
const PLACE_DATA = {
  'qasr-place': {
    fees: '٨٠٠ جنيه طول أيام الأسبوع، و١٠٠٠ جنيه الخميس والجمعة',
    phones: ['01029112998', '01127909700'],
    body: [
      'سيشن فيو (القصر) في شبرا، والدخول شامل العروسين والمصور والمساعد وفردين فري.',
      'المعلومات دي بتنزل بتاريخها، ولو الرسوم اتغيرت الخبر الجديد بيكمّل والقديم بيفضل بتاريخه.'
    ],
    source: 'بيانات فريق أماكن',
    date: '2027-01-01'
  },
  'laura-place': {
    excerpt: 'قاعة أوبن إير جوه حديقة روكيت في ألماظة: مفيش سعر معلن للسيشن وبيتحدد مع الإدارة وقت الحجز، وباقات مناسبات (ميني ويدينج وكتب كتاب نهاري) من حوالي ٥٠٠٠ جنيه لـ١٠٠ فرد.',
    fees: '',
    phones: ['01095803694', '01003257071', '01279695381', '01555062513'],
    extraFacts: [
      { label: 'رسوم السيشن', value: 'مفيش سعر معلن للسيشن — بيتحدد مع الإدارة وقت الحجز' },
      { label: 'باقات المناسبات', value: 'ميني ويدينج وكتب كتاب نهاري من حوالي ٥٠٠٠ جنيه لـ١٠٠ فرد — دي باقات مناسبات مش سيشن تصوير' },
      { label: 'تفاصيل الباقة', value: 'ساعتين، فترات ٣–٥ أو ٤–٦ أو ٥–٧ مساءً، وشاملة الكوشة والديكور والدي جي وتصوير الفيديو' },
      { label: 'مكتب الحجز', value: 'يوميًا من ١ الضهر لحد ١١ بالليل' },
      { label: 'السعة', value: 'لحد ٤٠٠ فرد' },
      { label: 'تجهيز', value: 'غرف مجهزة للميكب وتجهيز العروسة' },
      { label: 'باركنج', value: 'ساحة انتظار سيارات' },
      { label: 'تقييم الزوار', value: '٤٫٣ من ٥ من أكثر من ٢٧٠ تقييم' }
    ],
    body: [
      'قاعة لورا أوبن إير جوه حديقة روكيت في ألماظة (شيراتون المطار)، تابعة لمجموعة الرامي جروب، وبتستقبل أفراح ومناسبات وجلسات تصوير.',
      'مفيش سعر معلن للسيشن على النت: رسوم دخول التصوير بتتحدد مع الإدارة وقت الحجز، سواء جيت بمصورك أو بمصور القاعة، وفيه غرف مجهزة للميكب وتجهيز العروسة.',
      'غير كده فيه باقات مناسبات (ميني ويدينج وكتب كتاب نهاري) بتبدأ من حوالي ٥٠٠٠ جنيه لـ١٠٠ فرد، مدة ساعتين، في فترات ٣–٥ أو ٤–٦ أو ٥–٧ مساءً، وشاملة الكوشة والديكور والدي جي وتصوير الفيديو. دي باقات مناسبات مش باقات تصوير — وباقة أماكن شاملة المكان والمصور حاجة تانية.',
      'مكتب الحجز والاستعلامات بيفتح يوميًا من ١ الضهر لحد ١١ بالليل. القاعة بتاخد لحد ٤٠٠ فرد، وفيها مساحات خضراء وسلم مخصص للزفة وممرات مضيئة وديكورات زفاف كلاسيكية وساحة انتظار.',
      'أحسن وقت للتصوير الفترة النهارية قبل الغروب، لأن المساء بيكون فيه حفلات زفاف.',
      'الأسعار والمعلومات دي مكتوبة بتاريخها ومصدرها وبتتغير — السعر النهائي بيتأكد مع إدارة القاعة وقت الحجز.'
    ],
    source: 'بيانات فريق أماكن + نص بحث أرسله مسعد ١ يناير ٢٠٢٧',
    date: '2027-01-01'
  },
  'rehana-place': {
    title: 'ڤيلا ريحانة: الحديقة والقاعة والبيانو — في جلسة واحدة',
    excerpt: 'ڤيلا على طريق سقارة بالحرانية: حدائق مفتوحة وبوابات حجرية وسلم حجري وقاعة كلاسيكية ببيانو خشبي، لجلسات الزفاف والخطوبة وكتب الكتاب.',
    fees: '',
    phones: ['01127611812', '01208000199'],
    extraFacts: [
      { label: 'رسوم لوكيشن التصوير', value: 'حوالي ٢٥٠٠ جنيه' },
      { label: 'مواعيد المكان نفسه', value: '١٢:٣٠ الضهر – ١٢:٣٠ بالليل' },
      { label: 'تقييم الزوار', value: '٤٫٢ من ٥ (أكثر من ٢٣٠٠ تقييم)' }
    ],
    body: [
      'ڤيلا ريحانة في الحرانية على طريق سقارة، بعد فندق كتراكت بحوالي ٤٠٠ متر. المكان بيستقبل أفراح وخطوبة وكتب كتاب، وتقدر تحجز جلسة تصوير فيه من غير حفل كامل.',
      'للتصوير فيها جاردن بلازا وجاردن رويال بمساحاتهم الخضراء، وبوابات حجرية وسلم حجري، وقاعة ڤينا الكلاسيكية اللي فيها بيانو خشبي. الطابع أندلسي وشامي، والخلفيات بتتغير بين حدائق ومباني في نفس الجلسة.',
      'أحسن وقت للتصوير بعد الضهر في أيام الأسبوع، لأن المساء وويك إند بيكون فيهم حفلات. وغرف التجهيز متاحة بتكلفة إضافية فوق سعر اللوكيشن.',
      'الرسوم اللي فوق من تجارب منشورة على جروبات تصوير، مش قائمة أسعار رسمية من المكان، وبتتغير — السعر النهائي بيتأكد وقت الحجز.'
    ],
    source: 'بحث على النت',
    date: '2027-01-01'
  },
  'flamingo-location': {
    title: 'فلامنجو: مترو وردي وعربية قديمة وقاعات كلاسيكية في لوكيشن واحد',
    excerpt: 'مجمع لوكيشنات تصوير في المظلات بشبرا: مساحات أوبن إير وقاعات داخلية وخلفيات بتحاكي معالم شهيرة، مع عرض على دخول المكان.',
    fees: '',
    phones: ['01158000952'],
    extraFacts: [
      { label: 'رسوم الدخول', value: '١٠٠٠ جنيه بدل ١٥٠٠' },
      { label: 'الفرد الإضافي', value: '٥٠ جنيه' }
    ],
    body: [
      'فلامنجو لوكيشن مجمع لوكيشنات تصوير في المظلات بشبرا، فيه مساحات أوبن إير ومساحات داخلية، وبيتحجز لجلسات الزفاف والخطوبة والموديلز والمنتجات.',
      'الديكورات بتجمع طرازات مختلفة في مكان واحد: أوروبي كلاسيكي وعمارة مصرية وإسلامية، وخلفيات بتحاكي معالم شهيرة، وقاعات داخلية، وقبو مترو وردي، وعربية مكشوفة قديمة.',
      'فيه غرف مخصصة لتجهيز العروسين، والمكان قريب من محطتي مترو المظلات والخلفاوي. أحسن وقت للجلسة الصبح أو بدري في الأيام العادية، لأن المواسم والأعياد وويك إند بيكونوا زحمة.',
      'الحجز مسبق والتنسيق على واتساب أو صفحة المكان. الدخول شامل العروسين والمصور الخاص وفردين مرافقين، والأسعار عرض نشره المكان وبتتغير — السعر النهائي بيتأكد وقت الحجز.'
    ],
    source: 'بحث على النت',
    date: '2027-01-01'
  },
  'mosheer-place': {
    title: 'مسجد المشير: ٧ قاعات كتب كتاب… وخلفية تصوير ما تتكررش',
    excerpt: 'من أشهر مواقع تصوير الزفاف والخطوبة وكتب الكتاب في القاهرة: واجهة إسلامية وسلالم وحدائق وساحات مكشوفة، وسبع قاعات لعقد القران.',
    fees: '',
    phones: ['0223890552', '0223891371', '0222626624', '01157155865'],
    extraFacts: [
      { label: 'رسوم لوكيشن التصوير', value: 'حوالي ٢٨٠٠ جنيه (سيشن ساعتين)' },
      { label: 'قاعات كتب الكتاب', value: '٧ قاعات' },
      { label: 'جلسات أماكن', value: 'الخميس والجمعة، ١ الضهر – ٥ العصر' },
      { label: 'مواعيد المكان نفسه', value: 'يوميًا ٩ الصبح – ٩ بالليل' }
    ],
    body: [
      'مسجد المشير طنطاوي على محور المشير طنطاوي بالقاهرة، وواجهته الإسلامية وحدائقه الواسعة هي السبب في إنه بقى من أكتر مواقع تصوير الزفاف والخطوبة وكتب الكتاب.',
      'للتصوير فيه واجهة المسجد والسلالم والحدائق والساحات المكشوفة، وقاعات عقد القران جوه المسجد. أحسن إضاءة قبل الغروب بشوية، والأفضل تتجنب التصوير قبل ٥ العصر في الأجواء الحارة لأن الساحات مكشوفة.',
      'الحجز والدفع من مكتب الحفلات والمناسبات جوه المسجد، والأفضل تروح المكتب بنفسك لأن الخطوط مش بترد.',
      'قبل ما تتحرك، تابع حالة الطريق على المحور، لأنه بيتزحم أحيانًا مع الفعاليات الكبيرة في مركز المنارة أو المعرض المجاور.'
    ],
    source: 'بحث على النت',
    date: '2027-01-01'
  },
  'villa-wazir-place': {
    title: 'فيلا الوزير: النيل وحمام السباحة والقاعات في مكان واحد',
    excerpt: 'فيلا على كورنيش النيل في سقيل: مساحات خضراء وحمام سباحة ولوكيشن تصوير مخصص، وقاعات لكتب الكتاب والميني ويدنج.',
    fees: '',
    phones: ['01285400193', '01281819090', '01123351208'],
    extraFacts: [
      { label: 'رسوم السيشن', value: 'سيشن في اللوكيشن المخصص: ٥٠٠ جنيه — ولوكيشن + محيط الفيلا: ١٠٠٠–١٥٠٠ جنيه' },
      { label: 'مواعيد المكان نفسه', value: '١ الضهر – ١١ بالليل (التصوير في محيط الفيلا بينتهي ٥ العصر)' }
    ],
    body: [
      'فيلا الوزير مجمع قاعات ومواقع تصوير على كورنيش النيل في سقيل بأوسيم، قريب من نزلة الطريق الدائري بالوراق.',
      'للتصوير فيها مساحات خضراء واسعة وحمام سباحة وخلفيات مطلة على النيل مباشرة، وفيها لوكيشن تصوير مخصص جنب محيط الفيلا. القاعات مكيفة ومفتوحة، وبتستقبل كتب كتاب وميني ويدنج وأفراح كاملة.',
      'الحجز قبل الموعد بـ٥ أيام. والمصور بيتوفر من المكان بباقات شاملة، أو تصور مع مصورك.',
      'نصيحة وصول: الأفضل تروح بعربية خاصة أو ترتب وسيلة عودة، لأن طلب أوبر أو ديدي من المكان بالليل صعب.',
      'الأسعار اللي فوق لحجز المكان لوحده من غير مصور، ومصدرها معلومات منشورة عن المكان — مش قائمة أسعار رسمية، وبتتغير.'
    ],
    source: 'بحث على النت',
    date: '2027-01-01'
  },
  'maadi-island-place': {
    title: 'جزيرة المعادي: ١٨ لوكيشن بين البحيرات والكباري الخشبية',
    excerpt: 'مجموعة جزر صغيرة في قلب النيل متصلة بكباري خشبية: حدائق وبحيرات ومسرح و١٨ لوكيشن للتصوير في مكان واحد.',
    fees: '',
    phones: ['01023513110'],
    extraFacts: [
      { label: 'رسوم لوكيشن التصوير', value: '٢٠٠٠–٢٥٠٠ جنيه حسب الموسم' },
      { label: 'جلسات أماكن', value: '١٠ الصبح – ١١:٣٠ بالليل، الأحد للخميس' },
      { label: 'المرافق الإضافي', value: '٧٥ جنيه' }
    ],
    body: [
      'جزيرة المعادي مجموعة جزر صغيرة متصلة بكباري خشبية في قلب النيل، وفيها ١٨ لوكيشن للتصوير بين حدائق وبحيرات وممرات.',
      'أشهر الخلفيات: الكباري الخشبية فوق المية، والمساحات الخضراء، والقوارب النيلية، والمسرح. المكان مفتوح، فالإضاءة الطبيعية بتتغير طول اليوم.',
      'الوصول بمترو المعادي وبعده ميكروباص قصير، وفيه جراج لو رايح بعربية.',
      'المرافق الإضافي بيتحاسب عليه لوحده، والرسوم بتتغير حسب الموسم — السعر النهائي بيتأكد وقت الحجز.'
    ],
    source: 'نص مسعد',
    date: '2027-01-02'
  }

};
places.filter(p => PLACE_DATA[p.id]).forEach(p => {
  const d = PLACE_DATA[p.id];
  /* ترتيب الشريط موحّد في كل الأخبار: رسوم → الباقة على أماكن → جلسات أماكن → مواعيد المكان نفسه → التليفون → التقييم. */
  const FACT_ORDER = [/^رسوم/, /^عرض/, /^الباقة على أماكن/, /^جلسات أماكن/, /^مواعيد المكان نفسه/, /^تليفون/, /^تقييم/];
  const factRank = label => {
    const at = FACT_ORDER.findIndex(re => re.test(String(label || '')));
    return at < 0 ? 4.5 : at;
  };
  const facts = (d.extraFacts || []).slice();
  if (d.fees) facts.push({ label: 'رسوم الدخول', value: d.fees });
  if (d.phones.length) facts.push({ label: d.phones.length > 1 ? 'تليفونات الحجز' : 'تليفون الحجز', value: d.phones.join(' — '), tels: d.phones });
  /* سطر الباقة لازم يبقى جنب الرسوم نفسها في كل خبر. */
  const feeAt = facts.findIndex(f => /رسوم|عرض/.test(String(f.label || '')));
  if (feeAt >= 0) facts.splice(feeAt + 1, 0, { label: 'الباقة على أماكن', value: 'شاملة حجز المكان + المصور' });
  facts.sort((a, b) => factRank(a.label) - factRank(b.label));
  push({
    type: 'بيانات المكان',
    slug: 'place-data-' + p.id,
    title: d.title || (d.fees ? 'رسوم دخول ' + p.name + ' وتليفون الحجز' : 'تليفون حجز ' + p.name),
    excerpt: d.excerpt || (d.fees
      ? 'الدخول ' + d.fees + ' — شاملة العروسين والمصور والمساعد، ومعاها تليفونات الحجز.'
      : 'تليفون الحجز المباشر لـ' + p.name + ' — والرسوم لسه مش معلنة.'),
    place: p.id, session: '', facts,
    body: d.body.filter(Boolean),
    source: d.source, date: d.date
  });
});

/* ٢) أماكن بقت متاحة للحجز: المكان اللي فيه باقات على الموقع. */
places.filter(p => prices(sessionsOf(p.id)).length).slice(0, 3).forEach(p => {
  const min = Math.min(...prices(sessionsOf(p.id)));
  const n = sessionsOf(p.id).length;
  push({
    type: 'متاح للحجز',
    slug: 'booking-' + p.id,
    title: p.name + ' بقى متاح للحجز على أماكن',
    excerpt: 'تقدر تحجز جلسة تصوير في ' + p.name + ' من الموقع مباشرة، من ' + min + ' جنيه، والميعاد بيتأكد مع المصور.',
    place: p.id, session: '',
    body: [
      p.name + ' من الأماكن اللي عليها حجز على أماكن: ' + n + (n === 1 ? ' جلسة مصورة' : ' جلسات مصورة') + ' في المكان ده.',
      'أقل باقة في المكان بتبدأ من ' + min + ' جنيه، والسعر بيشمل المصور والمكان مع بعض.',
      sentence(p.description, 1),
      'الحجز بيتم من صفحة المكان أو صفحة الجلسة، والطلب بيوصل للمصور أو فريق المكان.'
    ].filter(Boolean),
    date: firstPublish('"' + p.id + '"')
  });
});

/* ٣) أماكن جديدة: كل مكان منشور على الموقع، بتاريخ أول ظهور له في بيانات الموقع. */
places.forEach(p => {
  const own = sessionsOf(p.id);
  const en = isEnglish(p.name);
  push({
    type: 'أماكن جديدة',
    slug: 'place-' + p.id,
    title: en ? p.name + ' on Amaken' : p.name + ' على أماكن',
    excerpt: sentence(p.description, 1) || (en ? p.name + (shortArea(p) ? ', ' + shortArea(p) : '') + '.' : p.name + ' في ' + shortArea(p) + '.'),
    place: p.id, session: '',
    lang: en ? 'en' : undefined,
    body: en ? [
      p.name + (shortArea(p) ? ', ' + shortArea(p) : '') + '.',
      sentence(p.description, 2),
      own.length ? (own.length === 1 ? 'One photo session from this venue is published.' : own.length + ' photo sessions from this venue are published.') : '',
      'The venue page has the photos and the details.'
    ].filter(Boolean) : [
      p.name + (shortArea(p) ? ' في ' + shortArea(p) : '') + '.',
      sentence(p.description, 2),
      own.length ? (own.length === 1 ? 'فيه جلسة مصورة واحدة منشورة من المكان.' : 'فيه ' + arNum(own.length) + ' جلسات مصورة منشورة من المكان.') : '',
      'صفحة المكان فيها الصور والتفاصيل، والحجز من الموقع.'
    ].filter(Boolean),
    date: firstPublish('"' + p.id + '"')
  });
});

/* ٤) جلسات جديدة: كل جلسة منشورة، بتاريخ أول ظهور لها في بيانات الموقع.
   العنوان = اسم الجلسة لوحده، واسم المكان في سطر الميتا — عشان الاسم الإنجليزي ميتلخبطش مع العربي. */
sessions.forEach(s => {
  const place = places.find(p => p.id === s.placeId);
  const own = prices([s]);
  const min = own.length ? Math.min(...own) : 0;
  const photos = photoCount(s);
  const en = isEnglish(s.name) || /Karem/i.test(s.photographer || '');
  const area = shortArea(place);
  push({
    type: 'جلسات جديدة',
    slug: 'session-' + s.id,
    title: s.name || 'جلسة',
    excerpt: en
      ? 'Shot by ' + (s.photographer || 'Amaken') + (photos ? ' — ' + photos + ' photos' : '') + (min ? ', from ' + min + ' EGP' : '') + '.'
      : 'تصوير ' + (s.photographer || 'فريق المكان') + (photos ? ' — ' + arNum(photos) + ' صورة' : '') + (min ? '، ومن ' + min + ' جنيه' : '') + '.',
    place: s.placeId, session: s.id,
    lang: en ? 'en' : undefined,
    body: en ? [
      (s.name || 'Session') + ' — shot by ' + (s.photographer || 'Amaken') + '.',
      (place ? place.name + (area ? ', ' + area : '') + '.' : ''),
      photos ? photos + ' photos from this session are on the site.' : '',
      min ? 'The smallest package for this session is ' + min + ' EGP.' : '',
      'Open the session page to see the full set.'
    ].filter(Boolean) : [
      (s.name || 'جلسة') + ' — تصوير ' + (s.photographer || 'فريق المكان') + '.',
      place ? 'المكان: ' + place.name + (area ? '، ' + area : '') + '.' : '',
      photos ? 'الجلسة فيها ' + arNum(photos) + ' صورة على الموقع.' : '',
      min ? 'أقل باقة في الجلسة ' + min + ' جنيه.' : '',
      'افتح صفحة الجلسة عشان تشوف الصور كلها.'
    ].filter(Boolean),
    date: firstPublish('id:"' + s.id + '"')
  });
});

/* ٥) مصورين: عدد الجلسات والأماكن لكل مصور على الموقع. */
const photographers = {};
sessions.forEach(s => {
  const name = s.photographer;
  if (!name) return;
  photographers[name] = photographers[name] || { n: 0, places: new Set(), sessions: [] };
  photographers[name].n++;
  photographers[name].places.add(s.placeId);
  photographers[name].sessions.push(s.id);
});
Object.entries(photographers).filter(([name]) => !/فريق/.test(name) && !/Karem/i.test(name)).forEach(([name, info], pIndex) => {
  const p = places.find(x => sessionsOf(x.id).some(s => s.photographer === name));
  push({
    type: 'مصورين',
    slug: 'photographer-' + (pIndex + 1),
    title: 'المصور ' + name + ' على أماكن',
    excerpt: info.n + ' جلسة مصورة في ' + info.places.size + ' مكان على الموقع، وكل جلسة بصورها.',
    place: p ? p.id : '', session: '',
    body: [
      'المصور ' + name + ' عنده ' + info.n + ' جلسة منشورة على أماكن.',
      'الجلسات مصورة في ' + info.places.size + ' مكان.',
      'كل جلسة ليها صفحة كاملة بالصور وبيانات المكان.'
    ],
    date: firstPublish(name)
  });
});
/* كريم أحمد (الغردقة) — محتواه إنجليزي بالكامل زي صفحاته وجلساته. */
{
  const name = Object.keys(photographers).find(n => /Karem/i.test(n));
  if (name) {
    const info = photographers[name];
    const p = places.find(x => sessionsOf(x.id).some(s => s.photographer === name));
    push({
      type: 'مصورين',
      slug: 'photographer-karem',
      title: 'Karem Ahmed on Amaken',
      excerpt: info.n + ' photo sessions across ' + info.places.size + ' venue, shot on the Red Sea coast.',
      place: p ? p.id : '', session: '',
      body: [
        name + ' has ' + info.n + ' photo sessions published on Amaken.',
        'All of them are shot in ' + (p ? p.name : 'Hurghada') + '.',
        'Every session has its own page with the full set of photos.'
      ],
      date: firstPublish(name),
      lang: 'en'
    });
  }
}
/* فرق الأماكن: الفرق اللي بتحجز جلسات باسم المكان. */
{
  const teams = Object.entries(photographers).filter(([name]) => /فريق/.test(name));
  if (teams.length) {
    const total = teams.reduce((a, [, i]) => a + i.n, 0);
    push({
      type: 'مصورين',
      slug: 'photographer-teams',
      title: 'فرق الأماكن على أماكن',
      excerpt: teams.map(([n, i]) => n + ' (' + i.n + ')').join(' · ') + ' — ' + total + ' جلسة منشورة.',
      place: '', session: '',
      body: [
        'فيه ' + teams.length + ' فرق تصوير تابعة للأماكن على الموقع: ' + teams.map(([n]) => n).join(' و') + '.',
        'إجمالي جلساتهم على أماكن ' + total + ' جلسة.',
        'كل فريق ليه صفحة عليها جلساته، وكل جلسة ليها صفحتها بالصور.'
      ],
      date: firstPublish('فريق')
    });
  }
}

/* ٦) أرقام الشهر: أعداد حقيقية من الموقع. */
push({
  type: 'أرقام الشهر',
  slug: 'numbers',
  title: 'أرقام أماكن النهاردة: ' + arNum(places.length) + ' مكان و' + arNum(sessions.length) + ' جلسة',
  excerpt: 'الأرقام اللي على الموقع دلوقتي: أماكن، جلسات، ومصورين — من غير أي رقم تقديري.',
  place: '', session: '',
  body: [
    'على أماكن دلوقتي ' + places.length + ' مكان منشور.',
    'و' + sessions.length + ' جلسة مصورة منشورة.',
    'و' + Object.keys(photographers).length + ' مصور وفريق تصوير.',
    'كل رقم هنا محسوب من بيانات الموقع نفسه.'
  ],
  date: TODAY
});

/* ترتيب: الأحدث الأول، وبعد كده أولوية النوع، وبعد كده عدد صور الجلسة. */
const TYPE_ORDER = ['بيانات المكان', 'متاح للحجز', 'أماكن جديدة', 'جلسات جديدة', 'مصورين', 'أرقام الشهر'];
items.forEach(it => { it.dateLabel = it.date ? arDate(it.date) : ''; });
items.sort((a, b) => {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const t = TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type);
  if (t) return t;
  const pa = photoCount(sessions.find(s => s.id === a.session) || {});
  const pb = photoCount(sessions.find(s => s.id === b.session) || {});
  return pb - pa;
});
items.forEach((it, i) => { it.index = i; });

const imageOf = it => {
  if (it.session) { const s = sessions.find(x => x.id === it.session); const folder = s && (s.imageFolder || s.id); if (folder) for (const f of ['cover.webp', '01.webp']) { const rel = '/images/sessions/' + folder + '/' + f; if (exists(rel)) return rel; } }
  /* مكان/جلسة الخبر: صورة الغلاف المحددة بالكود بتغلب cover.webp الصغيرة. */
  if (it.place && COVER_OVERRIDES[it.place] && exists(COVER_OVERRIDES[it.place])) return COVER_OVERRIDES[it.place];
  if (it.session && COVER_OVERRIDES[it.session] && exists(COVER_OVERRIDES[it.session])) return COVER_OVERRIDES[it.session];
  const p = places.find(x => x.id === it.place);
  return p ? coverOf(p) : '';
};

/* ---------- الشل ---------- */
const shell = fs.readFileSync(path.join(root, 'public/about/index.html'), 'utf8');
const head = shell.slice(0, shell.indexOf('<body>') + 6);
const header = shell.slice(shell.indexOf('<header'), shell.indexOf('</header>') + 9);
const footer = shell.slice(shell.indexOf('<footer'), shell.indexOf('</footer>') + 9);
const audienceBand = shell.slice(shell.indexOf('<section class=\"audience-band\"'), shell.indexOf('</section>', shell.indexOf('<section class=\"audience-band\"')) + 10);
const style = (shell.match(/<style>[\s\S]*?<\/style>/) || [''])[0];

const css = `<style>
.nw-wrap{max-width:1080px;margin:0 auto;padding:26px 16px 50px}
.nw-head{display:flex;flex-direction:column;align-items:flex-start;gap:10px;margin:0 0 14px}
@media(min-width:721px){.nw-head{flex-direction:row;align-items:baseline;justify-content:space-between}}
.nw-head h1{margin:0;font-size:clamp(22px,3vw,32px)}
.nw-stats{display:flex;gap:8px;flex-wrap:wrap}
.nw-stats span{padding:5px 11px;border:1px solid #e7e1d5;border-radius:999px;background:#fffdf8;font-size:11.5px;color:#6b6459;white-space:nowrap}
.nw-day{grid-column:1/-1;display:flex;align-items:center;gap:12px;margin:12px 0 2px;font:700 12px/1 "Cairo",sans-serif;color:#8a8275}
.nw-day:before,.nw-day:after{content:"";height:1px;background:#e7e1d5;flex:1}
.nw-day[hidden]{display:none}
.nw-hero[hidden],.nw-chips[hidden],.nw-grid[hidden],.nw-morebtn[hidden],.nw-results[hidden]{display:none !important}
.nw-search{position:relative;margin:0 0 12px}
.nw-search input{width:100%;padding:12px 40px 12px 14px;border:1px solid #ddd2bd;border-radius:12px;background:#fffdf8;font:600 14px/1.4 "Cairo",sans-serif;color:#241f17}
.nw-search input:focus{outline:none;border-color:#8a6a2f;box-shadow:0 0 0 3px rgba(138,106,47,.12)}
.nw-search .nw-sicon{position:absolute;top:50%;left:12px;transform:translateY(-50%);color:#8a8275;font-size:15px;pointer-events:none}
.nw-results{margin:10px 0 0;display:flex;flex-direction:column;gap:6px}
.nw-hit{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border:1px solid #e7e1d5;border-radius:12px;background:#fffdf8;text-decoration:none;color:inherit}
.nw-hit b{font-size:14px;font-weight:700}
.nw-hit span{font-size:12px;color:#6b6459}
.nw-nohit{padding:14px 16px;border:1px solid #e7e1d5;border-radius:12px;background:#fffdf8}
.nw-nohit p{margin:0 0 4px;font-size:14px;color:#3f3a33}
.nw-nohit b{font-size:15px;color:#2f2a23}
.nw-nohit a{display:inline-flex;align-items:center;justify-content:center;margin-top:10px;padding:10px 18px;border-radius:999px;background:#8a6a2f;color:#fffdf8;font:700 14px/1 "Cairo",sans-serif;text-decoration:none}
.nw-chips{display:flex;flex-wrap:wrap;gap:8px;padding:2px 0 10px}
.nw-chip{flex:none;padding:8px 14px;border-radius:999px;border:1px solid #ddd2bd;background:#fffdf8;color:#6b6459;font:600 13px/1 "Cairo",sans-serif;cursor:pointer}
.nw-chip.is-on{background:#8a6a2f;border-color:#8a6a2f;color:#fff}
.nw-hero{display:block;border-radius:16px;overflow:hidden;margin:6px 0 18px;text-decoration:none;color:inherit;background:#fffdf8;border:1px solid #e7e1d5}
.nw-hero-media{display:block;position:relative;aspect-ratio:2/1;overflow:hidden;background:#eee8dc}
.nw-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.nw-hero .nw-hero-chip{position:absolute;top:10px;inset-inline-start:10px;white-space:nowrap}
.nw-hero-body{display:block;padding:12px 16px 16px}
.nw-hero h2{margin:2px 0 6px;font-size:clamp(17px,2.2vw,24px);line-height:1.35;color:#1d1a15;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
.nw-hero p{margin:0;font-size:13.5px;line-height:1.75;color:#6b6459;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
.nw-type{display:inline-block;padding:3px 10px;border-radius:999px;font:700 11.5px/1.6 "Cairo",sans-serif;background:#8a6a2f;color:#fff}
.nw-type.t-sessions{background:#3f6b3c}
.nw-type.t-photographers{background:#2f5a74}
.nw-type.t-numbers{background:#6b4a74}
.nw-type.t-booking{background:#8a6a2f}
.nw-type.t-placedata{background:#5a5445}
.nw-type.t-places{background:#7a4a2f}
.nw-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:stretch}
@media(min-width:721px){.nw-grid{grid-template-columns:repeat(3,1fr);gap:16px}}
.nw-card{display:flex;flex-direction:column;background:#fffdf8;border:1px solid #e7e1d5;border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;height:100%}
.nw-card img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}
.nw-body{padding:9px 11px 11px;display:flex;flex-direction:column;flex:1}
.nw-card h3{margin:6px 0 4px;font-size:13.5px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:break-word;word-break:normal}
.nw-card p{margin:0;font-size:12px;line-height:1.6;color:#6b6459;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.nw-meta{display:flex;gap:8px;align-items:center;margin:7px 0 0;font-size:11.5px;color:#8a8275}
.nw-empty{padding:24px;text-align:center;color:#6b6459;font-size:14px}
.nw-morebtn{display:block;width:100%;margin:16px 0 0;padding:13px;border:1px solid #ddd2bd;border-radius:12px;background:#fffdf8;color:#8a6a2f;font:700 14px/1 "Cairo",sans-serif;cursor:pointer}
/* صفحة الخبر */
.nw-art{max-width:720px;margin:0 auto;padding:26px 16px 56px}
.nw-eyebrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 8px;font-size:12px;color:#8a8275}
.nw-cover{border-radius:16px;overflow:hidden;margin:12px 0 16px}
.nw-cover img{width:100%;display:block;aspect-ratio:16/9;object-fit:cover}
.nw-art h1{font-size:clamp(22px,3vw,30px);margin:8px 0 10px;line-height:1.35}
.nw-art .nw-bodytext{max-width:640px}
.nw-art .nw-bodytext p{font-size:15px;line-height:2;margin:0 0 14px;color:#3f3a33}
.nw-art .nw-bodytext .nw-mapline a{display:inline-flex;align-items:center;gap:6px;font-size:15px;font-weight:700;color:#1f6f4a;text-decoration:none;border-bottom:1px solid rgba(31,111,74,.35);padding-bottom:2px}
.nw-art .nw-bodytext .nw-mapline a:hover{color:#155337}
.nw-art .nw-shots{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}
.nw-art .nw-shots img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;display:block}
.nw-facts{margin:14px 0 16px;border:1px solid #e7e1d5;border-radius:14px;background:#fffdf8;overflow:hidden}
.nw-fact{display:flex;justify-content:space-between;gap:12px;padding:11px 14px;border-bottom:1px solid #efe9dc;font-size:14px}
.nw-fact:last-child{border-bottom:0}
.nw-fact-l{color:#6b6459;font-weight:700;flex:none}
.nw-fact-v{color:#2f2a23;text-align:left}
.nw-fact-v a{color:#8a6a2f;font-weight:700;text-decoration:none}
.nw-src{margin:14px 0 0;font-size:12px;color:#8a8275;line-height:1.8}
.nw-cta{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:18px 0 0;padding:14px 16px;border:1px solid #e7e1d5;border-radius:14px;background:#fffdf8;text-decoration:none;color:inherit}
.nw-cta b{font-size:15px}
.nw-cta span{font-size:12.5px;color:#6b6459}
.nw-more{margin:26px 0 0}
.nw-more h2{font-size:18px;margin:0 0 10px}
/* شريط بحث الرئيسية نفسه على صفحات الأخبار */
.nw-searchband{background:#f7f5f0;padding:14px 0 2px}
.nw-searchwrap{max-width:760px;margin:0 auto;padding:0 16px}
.nw-searchband .place-search{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e7dfd2;border-radius:999px;padding:13px 18px;box-shadow:0 14px 34px rgba(36,31,25,.12);margin:0 auto;max-width:720px}
.nw-searchband .place-search input{border:0;outline:0;background:transparent;font:inherit;font-size:15.5px;width:100%;color:#292820}
.nw-searchband .place-search span{color:#A7834D;font-size:17px}
/* نفس شبكة نتايج البحث اللي على الرئيسية: كارتين على الموبايل وأربعة على الديسكتوب */
.nw-searchband .place-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:16px 0 4px}
@media(min-width:721px){.nw-searchband .place-cards{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}}
.nw-searchband .place-cards:empty{display:none}
/* اسم النتيجة: سطرين بالكتير بدل ما يتقطع في نص الكلمة */
.nw-searchband .search-card-live .sc-line{width:100%}
.nw-searchband .search-card-live .sc-name{font-size:12.5px;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.3}
.nw-searchband .search-card-live .sc-by{font-size:10px}
/* كروت جلساتنا في المكان ده: نفس كارت الجلسة اللي في الموقع */
.nw-sessions{margin:24px 0 0}
.nw-sessions h2{font-size:18px;margin:0 0 10px}
.nw-sessions .session-rail{gap:16px;padding:4px 2px 12px;align-items:flex-start}
@media(min-width:721px){.nw-sessions .session-rail{overflow:visible;flex-wrap:wrap}.nw-sessions .session-card{flex:0 0 calc((100% - 32px)/3)}}
</style>`;

const base = 'https://ph.groupamaken.workers.dev';
const page = (title, description, canonical, bodyHtml, jsonld, lang) => {
  const englishShell = html => [
    ['أخبار أماكن التصوير','Photography news'],['دليل أماكن الفرح','Cairo wedding locations guide'],['انضم لفريق التصوير','Join the team'],
    ['أماكن حسب المنطقة','Places by area'],['كل المناطق','All areas'],['الجيزة وأوسيم','Giza and Osim'],['الجيزة','Giza'],['القاهرة','Cairo'],['المعادي','Maadi'],['مدينة نصر','Nasr City'],['الغردقة','Hurghada'],
    ['كل الأماكن','All places'],['كل الجلسات','All sessions'],['أماكن التصوير','Photography locations'],['جلسات إبراهيم مطر','Ibrahim Matar sessions'],['جلسات محمود عادل','Mahmoud Adel sessions'],['إضافة مكان','Add a place'],['فريق التصوير','Photographers'],['اقتراح تعديل','Suggest an edit'],['التنقل الرئيسي','Main navigation'],['قائمة التنقل','Navigation menu'],['روابط الموقع','Site links'],['اكتشف','Discover'],['شارك','Share'],['عن المشروع','About'],['لقطات','Shots'],['أسئلة شائعة','FAQ'],['أماكن وحكايات','Places & Stories'],['أماكن تستحق أن تُحكى.','Places worth telling stories about.'],['© أماكن','© Amaken']
  ].reduce((out, pair) => out.replaceAll(pair[0], pair[1]), html);
  const pageHeader = lang === 'en' ? englishShell(header) : header;
  const pageBand = lang === 'en' ? englishShell(audienceBand) : audienceBand;
  const pageFooter = lang === 'en' ? englishShell(footer) : footer;
  return head
  .replace(/<html([^>]*)>/, (m, a) => { const attrs = a.replace(/\slang="[^"]*"/, ''); return '<html' + (lang === 'en' ? attrs.replace(/\sdir="[^"]*"/g, '') + ' lang="en" dir="ltr"' : attrs) + '>'; })
  .replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(title) + '</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + esc(description) + '">')
  .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + canonical + '">')
  .replace('</head>', style + css + (jsonld ? '<script type="application/ld+json">' + JSON.stringify(jsonld) + '</script>' : '') + '\n</head>')
  + '\n' + pageHeader + '\n' + bodyHtml + '\n' + pageBand + '\n' + pageFooter + '\n</body>\n</html>\n';
};

/* ---------- شريط بحث الرئيسية على صفحات الأخبار ---------- */
const searchBand = lang => {
  const en = lang === 'en';
  const ph = en ? 'Search by place, address or area…' : 'ابحث باسم المكان أو عنوانه أو المنطقة…';
  const label = en ? 'Search for a photography place' : 'ابحث عن مكان تصوير';
  return '<div class="nw-searchband"><div class="nw-searchwrap">'
    + '<label class="place-search"><span aria-hidden="true">⌕</span><input id="placeSearch" type="search" placeholder="' + esc(ph) + '" aria-label="' + esc(label) + '" autocomplete="off"></label>'
    + '<div class="search-status" id="searchStatus" hidden aria-live="polite"></div>'
    + '<div class="place-cards" id="placePills"></div>'
    + '</div></div>';
};

/* ---------- كروت جلساتنا في المكان ---------- */
const KIND_AR_MAP = { 'ARCHITECTURE & ELEGANCE': 'عمارة وأناقة', 'ARCHITECTURE': 'عمارة', 'CLASSIC LOCATION': 'مكان كلاسيكي', 'EVENT VENUE': 'مكان مناسبات', 'HISTORIC LANDMARK': 'معلم تاريخي', 'HOTEL LOCATION': 'فندق', 'LUXURY VILLA': 'فيلا فاخرة', 'OPEN AIR LOCATION': 'مكان مفتوح', 'OPEN AIR': 'مكان مفتوح', 'PALACE LOCATION': 'قصر', 'PANORAMIC VENUE': 'مكان بانورامي', 'PARK LOCATION': 'حديقة', 'PHOTOGRAPHY LOCATION': 'مكان تصوير', 'PHOTOGRAPHY SESSION': 'جلسة تصوير', 'PRIVATE VILLA': 'فيلا خاصة', 'RESORT LOCATION': 'منتجع', 'RIVERSIDE LOCATION': 'على النيل', 'URBAN LOCATION': 'مكان حضري', 'VILLA LOCATION': 'فيلا', 'VILLA SESSION': 'جلسة فيلا' };
const kindLabelOf = v => KIND_AR_MAP[String(v || '').trim().toUpperCase()] || '';
/* صورة الجلسة نفسها من غير أي كتابة عليها: قاعدة مسعد إن الصورة لوحدها والنص تحتها.
   صور الكروت الجاهزة (/images/cards) فيها اسم المكان والمصور مطبوعين جوه الصورة،
   فبنستخدمها بس لو مفيش صورة جلسة. */
const sessionCardImage = s => {
  const folder = s.imageFolder || s.id;
  const files = Array.isArray(s.photoFiles) ? s.photoFiles : [];
  for (const f of [files[0], 'cover.webp', '01.webp']) {
    if (!f) continue;
    const rel = '/images/sessions/' + folder + '/' + f;
    if (!exists(rel)) continue;
    const base = rel.replace(/\.(webp|jpe?g)$/i, '');
    const parts = [[base + '.480.webp', 480], [base + '.960.webp', 960], [rel, 1600]].filter(x => exists(x[0]));
    return { src: parts.length > 1 ? parts[1][0] : rel, set: parts.map(x => x[0] + ' ' + x[1] + 'w').join(', ') };
  }
  const curated = '/images/cards/' + s.id + '.270.jpg';
  if (exists(curated)) return { src: curated, set: curated + ' 270w, /images/cards/' + s.id + '.jpg 540w' };
  return { src: '', set: '' };
};
const sessionCardOf = (s, en) => {
  const shot = sessionCardImage(s);
  const who = s.photographer || 'إبراهيم مطر';
  const alt = en ? s.name : s.name + ' | جلسة تصوير ' + who;
  /* السطر الصغير تحت الصورة: اسم المصور. هو اللي بيفرّق بين جلستين
     نفس المكان بنفس الاسم، وهو اللي المستخدم بيدوّر عليه. */
  const kind = en ? 'Photography by ' + who : 'تصوير ' + who;
  return '<a class="session-card" href="/sessions/' + encodeURIComponent(s.id) + '/">'
    + '<div class="card-photo">'
    + (shot.src ? '<img src="' + esc(encodeURI(shot.src)) + '"' + (shot.set ? ' srcset="' + esc(shot.set) + '" sizes="(max-width:720px) 250px, 240px"' : '') + ' alt="' + esc(alt) + '" loading="lazy" decoding="async" onerror="this.remove()">' : '')
    + '<span class="photo-placeholder">A</span><span class="card-photo-tag">' + (en ? 'AMAKEN · SESSION' : 'جلسة تصوير') + '</span></div>'
    + '<div class="card-meta"><small>' + esc(kind) + '</small><h3>' + esc(s.name) + '</h3><p>' + esc(shortArea(s)) + '</p>'
    + '<div class="card-open"><span>' + (en ? 'View session' : 'شاهد تفاصيل الجلسة') + '</span><span>' + (en ? '→' : '←') + '</span></div></div></a>';
};
/* جلسات المكان المنشورة بس. جلسة الخبر نفسه مش بتتحط عشان زرار «افتح الجلسة» تحت
   بيعمل نفس الشغل. مكان مخفي أو مش عندنا = مفيش كروت. */
const sessionsOfPlace = (p, skipId) => {
  if (!p) return [];
  return sessions
    .filter(s => s.placeId === p.id && s.id !== skipId)
    .map(s => ({ s, photos: photoCount(s) }))
    .sort((a, b) => b.photos - a.photos || String(a.s.id).localeCompare(String(b.s.id)))
    .slice(0, 3)
    .map(x => x.s);
};
const sessionsSection = (p, skipId, lang) => {
  const list = sessionsOfPlace(p, skipId);
  if (!list.length) return '';
  const en = lang === 'en';
  return '<section class="nw-sessions"><h2>' + (en ? 'Our sessions at this place' : 'جلساتنا في المكان ده') + '</h2>'
    + '<div class="session-rail">' + list.map(s => sessionCardOf(s, en)).join('') + '</div></section>';
};

/* ---------- صفحة الأخبار ---------- */
const typeClass = t => t === 'جلسات جديدة' ? 't-sessions' : t === 'مصورين' ? 't-photographers' : t === 'أرقام الشهر' ? 't-numbers' : t === 'بيانات المكان' ? 't-placedata' : t === 'أماكن جديدة' ? 't-places' : 't-booking';
const VISIBLE = 12;
const heroIndex = Math.max(0, items.findIndex(it => it.type !== 'أرقام الشهر' && imageOf(it)));
const hero = items[heroIndex];
const heroImg = imageOf(hero);
const cardOf = it => {
  const img = imageOf(it);
  const p = places.find(x => x.id === it.place);
  return '<a class="nw-card" href="/news/' + encodeURIComponent(it.slug) + '/" data-type="' + esc(it.type) + '">'
    + (img ? '<img src="' + esc(img) + '" alt="' + esc(it.title) + '" loading="lazy" decoding="async">' : '')
    + '<div class="nw-body"' + (it.lang === 'en' ? ' dir="ltr"' : '') + '>'
    + '<h3>' + esc(clipTitle(it.title)) + '</h3>' + (excerptOf(it) ? '<p>' + esc(excerptOf(it)) + '</p>' : '')
    + (placeMetaOf(it, p) ? '<div class="nw-meta"><span>' + esc(placeMetaOf(it, p)) + '</span></div>' : '')
    + '</div></a>';
};
const rest = items.filter((_, i) => i !== heroIndex);
/* اسم المكان بيتشال من سطر الميتا لو العنوان ذكره أصلًا، عشان ما يتكررش في نفس الكارت. */
const titleNamesPlace = (it, p) => {
  if (!p) return false;
  const norm = v => String(v || '').replace(/\s+/g, ' ').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ڤ/g, 'ف').trim().toLowerCase();
  const n = norm(p.name);
  if (!n) return false;
  return norm(it.title).includes(n);
};
const placeMetaOf = (it, p) => (p && !titleNamesPlace(it, p)) ? p.name : '';
/* عنوان الكارت بيتقص عند آخر كلمة كاملة، مش في نص كلمة، وماينتهيش بحرف ربط. */
const TITLE_MAX = 58;
const TITLE_STOP = new Set(['و', '—', '-', 'في', 'من', 'على', 'مع', 'عن', 'إلى', 'او', 'أو']);
const clipTitle = (t) => {
  const full = String(t || '').trim();
  if (full.length <= TITLE_MAX) return full;
  let cut = full.slice(0, TITLE_MAX);
  const sp = cut.lastIndexOf(' ');
  if (sp > 18) cut = cut.slice(0, sp);
  cut = cut.replace(/[\s—\-،,:]+$/, '');
  const words = cut.split(/\s+/);
  while (words.length > 1 && TITLE_STOP.has(words[words.length - 1])) words.pop();
  return words.join(' ') + '…';
};
/* جملة الوصف اللي بتتكرر حرفيًا في أكتر من كارت بتظهر في أول كارت بس. */
const excerptSeen = new Set();
const excerptOf = (it) => {
  const e = String(it.excerpt || '').trim();
  if (!e) return '';
  const key = e.replace(/\s+/g, ' ');
  if (excerptSeen.has(key)) return '';
  excerptSeen.add(key);
  return e;
};
/* تجميع تحت فاصل تاريخ صغير: التاريخ يبان مرة واحدة لكل يوم بدل مرة في كل كارت. */
/* الفاصل دايمًا عربي بأرقام عربية، حتى للأخبار الإنجليزية، لأن الصفحة عربية. */
const dayLabelOf = it => it.dateLabel || (it.date ? arDate(it.date) : '');
const dayGroups = (() => {
  const out = [];
  for (const it of rest) {
    const key = it.date || 'undated';
    const last = out[out.length - 1];
    if (last && last.key === key) last.items.push(it);
    else out.push({ key, label: dayLabelOf(it), items: [it] });
  }
  return out;
})();
let cardSeen = 0;
const dayGroupsHtml = dayGroups.map(g => (g.label ? '<div class="nw-day">' + esc(g.label) + '</div>' : '')
  + g.items.map(it => {
    const html = cardOf(it);
    const out = cardSeen >= VISIBLE ? html.replace('<a class="nw-card"', '<a class="nw-card is-extra" hidden') : html;
    cardSeen++;
    return out;
  }).join('')).join('');
const types = ['الكل', ...TYPE_ORDER.filter(t => items.some(i => i.type === t))];
const counts = Object.fromEntries(types.map(t => [t, t === 'الكل' ? items.length : items.filter(i => i.type === t).length]));
/* فهرس البحث: كل مكان عندنا — اللي في /places/ واللي له خبر/بيانات — باسمه ومنطقته. */
const searchIndex = (() => {
  const byId = new Map();
  places.forEach(p => byId.set(p.id, { id: p.id, n: p.name, a: shortArea(p), f: String(p.area || ''), c: (placeGeo[p.id] || {}).city || '', g: (placeGeo[p.id] || {}).gov || '', u: '/places/' + p.id + '/' }));
  items.forEach(it => {
    if (!it.place) return;
    if (!byId.has(it.place)) {
      const p = places.find(x => x.id === it.place);
      byId.set(it.place, { id: it.place, n: p ? p.name : it.place, a: p ? shortArea(p) : '', f: p ? String(p.area || '') : '', c: p ? ((placeGeo[p.id] || {}).city || '') : '', g: p ? ((placeGeo[p.id] || {}).gov || '') : '', u: '/news/' + it.slug + '/' });
    }
  });
  return [...byId.values()].sort((x, y) => String(x.n).localeCompare(String(y.n), 'ar'));
})();
const indexBody = '<main class="nw-wrap">'
  + '<div class="nw-head"><h1>أخبار أماكن التصوير</h1><div class="nw-stats">'
  + '<span>' + arNum(items.length) + ' خبر</span>'
  + '<span>' + arNum(places.length) + ' مكان</span>'
  + '<span>' + arNum(new Set(sessions.map(s => s.photographer || 'إبراهيم مطر')).size) + ' مصورين</span>'
  + '</div></div>'
  + '<div class="nw-search"><input id="nwSearch" type="search" placeholder="ابحث باسم المكان أو عنوانه أو المنطقة أو المدينة أو المحافظة…" aria-label="ابحث باسم المكان أو عنوانه أو المنطقة أو المدينة أو المحافظة" autocomplete="off"><div class="nw-results" id="nwResults" hidden></div></div>'
  + '<div class="nw-chips" role="group" aria-label="فلترة الأخبار">' + types.map((t, i) => '<button type="button" class="nw-chip' + (i === 0 ? ' is-on' : '') + '" data-nw="' + esc(t) + '" aria-pressed="' + (i === 0) + '">' + esc(t) + ' (' + arNum(counts[t]) + ')</button>').join('') + '</div>'
  + '<a class="nw-hero" href="/news/' + encodeURIComponent(hero.slug) + '/">'
  + (heroImg ? '<span class="nw-hero-media"><img src="' + esc(heroImg) + '" alt="' + esc(hero.title) + '" loading="eager" fetchpriority="high"><span class="nw-type nw-hero-chip ' + typeClass(hero.type) + '">' + esc(hero.type) + '</span></span>' : '')
  + '<span class="nw-hero-body"><h2>' + esc(hero.title) + '</h2><p>' + esc(hero.excerpt) + '</p></span></a>'
  + '<div class="nw-grid" id="nwGrid">' + dayGroupsHtml + '</div>'
  + '<p class="nw-empty" id="nwEmpty" hidden>مفيش أخبار في الفلتر ده لسه.</p>'
  + (rest.length > VISIBLE ? '<button type="button" class="nw-morebtn" id="nwMore">شوف كل الأخبار (' + arNum(rest.length) + ')</button>' : '')
  + '</main>'
  + `<script>(function(){var chips=[].slice.call(document.querySelectorAll('.nw-chip'));var cards=[].slice.call(document.querySelectorAll('#nwGrid .nw-card'));var empty=document.getElementById('nwEmpty');var more=document.getElementById('nwMore');var open=false;
function apply(){var t=(document.querySelector('.nw-chip.is-on')||{}).getAttribute?document.querySelector('.nw-chip.is-on').getAttribute('data-nw'):'الكل';var shown=0;cards.forEach(function(k){var ok=(t==='الكل'||k.getAttribute('data-type')===t);var capped=k.classList.contains('is-extra')&&!open&&t==='الكل';k.hidden=!ok||capped;if(ok)shown++;});
 var days=[].slice.call(document.querySelectorAll('#nwGrid .nw-day'));days.forEach(function(d){var n=d.nextElementSibling,any=false;while(n&&!n.classList.contains('nw-day')){if(!n.hidden)any=true;n=n.nextElementSibling;}d.hidden=!any;});
 empty.hidden=shown>0;if(more)more.hidden=open||t!=='الكل';}
chips.forEach(function(c){c.addEventListener('click',function(){chips.forEach(function(x){x.classList.remove('is-on');x.setAttribute('aria-pressed','false');});c.classList.add('is-on');c.setAttribute('aria-pressed','true');apply();});});
if(more)more.addEventListener('click',function(){open=true;apply();});})();</script>`
  + `<script>(function(){var IDX=${JSON.stringify(searchIndex)};
var box=document.getElementById('nwSearch'),out=document.getElementById('nwResults'),hero=document.querySelector('.nw-hero'),grid=document.getElementById('nwGrid'),chips=document.querySelector('.nw-chips'),moreBtn=document.getElementById('nwMore');
function norm(t){return String(t||'').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();}
function show(on){if(hero)hero.hidden=on;if(grid)grid.hidden=on;if(chips)chips.hidden=on;if(on&&moreBtn)moreBtn.hidden=true;out.hidden=!on;}
/* البحث بالمكان أو عنوانه أو المنطقة أو المدينة أو المحافظة: بنستخدم بحث الموقع
   نفسه (amaken-search.js) عشان الحروف والمرادفات تبقى زي شريط بحث الرئيسية. */
function match(q){var S=window.AMAKEN_SEARCH;return IDX.filter(function(p){
 return S?S.matchesSearch(q,[p.n,p.f,p.c,p.g]):(norm(p.n+p.f).indexOf(norm(q))>=0);});}
function run(){var q=String(box.value||'').trim();if(!q){show(false);out.innerHTML='';return;}
 var hits=match(q).slice(0,6);
 if(!hits.length){out.innerHTML='<div class="nw-nohit"><p><b>المكان ده مش عندنا لسه.</b></p><p>لو المكان موجود وعايزه يظهر على أماكن، ابعتلنا بياناته ونراجعها قبل النشر.</p><a href="/add-place/">أضف مكان</a></div>';}
 else{out.innerHTML=hits.map(function(p){return '<a class="nw-hit" href="'+p.u+'"><b>'+String(p.n).replace(/[<>&]/g,'')+'</b><span>'+String(p.a||'').replace(/[<>&]/g,'')+'</span></a>';}).join('');}
 show(true);}
box.addEventListener('input',run);box.addEventListener('search',run);})();</script>`;

const indexJsonLd = {
  '@context': 'https://schema.org', '@type': 'CollectionPage',
  name: 'أخبار أماكن التصوير', url: base + '/news/',
  description: 'أخبار أماكن التصوير: أماكن جديدة، جلسات جديدة، مصورين، بيانات الأماكن، وأرقام الموقع.',
  hasPart: items.slice(0, 20).map(it => ({ '@type': 'Article', headline: it.title, url: base + '/news/' + encodeURIComponent(it.slug) + '/', ...(it.date ? { datePublished: it.date } : {}) }))
};
const dir = path.join(root, 'public', 'news');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'index.html'), page('أخبار أماكن التصوير | Amaken', 'أخبار أماكن التصوير: أماكن جديدة، جلسات جديدة، مصورين، بيانات الأماكن، وأرقام الموقع — كل خبر بتاريخه.', base + '/news/', indexBody, indexJsonLd));

/* ---------- صفحة كل خبر ---------- */
for (const it of items) {
  const img = imageOf(it);
  const p = places.find(x => x.id === it.place);
  const shots = p ? galleryOf(p) : [];
  const others = items.filter(x => x.slug !== it.slug).slice(0, 3);
  /* زرار واحد بس: يفتح الجلسة لو الخبر عن جلسة، أو صفحة المكان لو المكان عندنا.
     مكان مش عندنا أو مش منشور = مفيش زرار خالص. */
  const ctaHref = it.session ? '/sessions/' + it.session + '/' : (p ? '/places/' + p.id + '/' : '');
  const ctaLabel = it.session ? 'افتح الجلسة كاملة' : 'افتح صفحة المكان';
  const body = searchBand(it.lang) + '<main class="nw-art"' + (it.lang === 'en' ? ' dir="ltr"' : '') + '>'
    + '<div class="nw-eyebrow"><span class="nw-type ' + typeClass(it.type) + '">' + esc(it.type) + '</span>'
    + (it.date || it.dateLabel ? '<span>' + esc(it.lang === 'en' ? enDate(it.date) : it.dateLabel) + '</span>' : '')
    + (placeMetaOf(it, p) ? '<span>' + esc(placeMetaOf(it, p)) + '</span>' : '')
    + '</div>'
    + '<h1>' + esc(it.title) + '</h1>'
    + (img ? '<div class="nw-cover"><img src="' + esc(img) + '" alt="' + esc(it.title) + '" loading="eager" fetchpriority="high"></div>' : '')
    + (it.facts && it.facts.length ? '<div class="nw-facts">' + it.facts.map(f => '<div class="nw-fact"><span class="nw-fact-l">' + esc(f.label) + '</span>' + (f.tels ? '<span class="nw-fact-v">' + f.tels.map(t => '<a href="tel:+2' + esc(t) + '" dir="ltr">' + esc(t) + '</a>').join('<span class="nw-sep"> — </span>') + '</span>' : '<span class="nw-fact-v">' + esc(f.value) + '</span>') + '</div>').join('') + '</div>' : '')
    + '<div class="nw-bodytext">' + it.body.map(t => {
      /* سطر «الموقع على الخريطة» بيتحوّل لرابط يفتح في تاب جديد — بس لو اللينك جوجل ماب. */
      const mm = String(t || '').match(/^الموقع على الخريطة:\s*(https:\/\/www\.google\.com\/maps\/\S+)$/);
      if (mm) return '<p class="nw-mapline"><a href="' + esc(mm[1]) + '" target="_blank" rel="noopener">الموقع على الخريطة ↗</a></p>';
      return '<p>' + esc(t) + '</p>';
    }).join('') + '</div>'
    + (it.source ? '<p class="nw-src">آخر تحديث للبيانات: ' + esc(arDate(it.date)) + ' · المصدر: ' + esc(it.source) + '</p>' : '')
    + (shots.length ? '<div class="nw-shots">' + shots.map(s => '<img src="' + esc(s) + '" alt="' + esc((p && p.name) || '') + '" loading="lazy" decoding="async">').join('') + '</div>' : '')
    + (ctaHref ? '<a class="nw-cta" href="' + ctaHref + '"><b>' + ctaLabel + '</b><span>' + esc(it.session ? (p && p.name) || 'أماكن' : 'المكان') + ' ←</span></a>' : '')
    + sessionsSection(p, it.session, it.lang)
    + '<section class="nw-more"><h2>أخبار تانية</h2><div class="nw-grid">' + others.map(cardOf).join('') + '</div></section>'
    + '</main>';
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: it.title, description: it.excerpt,
    ...(it.date ? { datePublished: it.date, dateModified: it.date } : {}),
    inLanguage: it.lang === 'en' ? 'en' : 'ar',
    mainEntityOfPage: base + '/news/' + encodeURIComponent(it.slug) + '/',
    image: img ? [base + img] : undefined,
    publisher: { '@type': 'Organization', name: 'Amaken', url: base + '/' },
    articleSection: it.type
  };
  const d = path.join(dir, it.slug);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'index.html'), page(it.title + ' | Amaken', it.excerpt, base + '/news/' + encodeURIComponent(it.slug) + '/', body, jsonld, it.lang));
}
/* أي صفحة خبر قديمة مش في القايمة الحالية بتتشال. */
const keep = new Set(items.map(i => i.slug));
for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  if (!keep.has(entry.name)) fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
}
/* بيانات الأماكن (رسوم/مواعيد/قاعات) بتتصدّر لمستند البوت كمان — مصدر واحد. */
fs.writeFileSync(path.join(here, 'place-data.json'), JSON.stringify(
  Object.fromEntries(places.filter(p => PLACE_DATA[p.id]).map(p => [p.id, {
    name: p.name,
    area: shortArea(p),
    facts: (PLACE_DATA[p.id].extraFacts || []),
    fees: PLACE_DATA[p.id].fees || '',
    body: PLACE_DATA[p.id].body || [],
    source: PLACE_DATA[p.id].source || '',
    date: PLACE_DATA[p.id].date || ''
  }])), null, 1) + '\n');
fs.writeFileSync(path.join(here, 'news-index.json'), JSON.stringify({
  updated: TODAY,
  items: items.map(it => ({ slug: it.slug, type: it.type, date: it.date, title: it.title }))
}, null, 1) + '\n');
console.log(JSON.stringify({
  items: items.length,
  types,
  counts,
  noDate: items.filter(i => !i.date).length,
  sessionsPublished: sessions.length,
  droppedSessions,
  slugs: items.map(i => i.slug)
}, null, 1));
