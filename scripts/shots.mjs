/* يبني صفحة /shots/ من public/assets/js/shots-data.js — عدّل البيانات وبس ثم شغّل: node scripts/shots.mjs */
import fs from 'node:fs';

const raw = fs.readFileSync('public/assets/js/shots-data.js', 'utf8');
const data = new Function('return (' + raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1) + ')')();

/* المكان والمصور من بيانات الموقع نفسها — مفيش اسم مكتوب بإيد هنا */
const siteWindow = {};
new Function('window', fs.readFileSync('public/assets/js/amaken-data.js', 'utf8'))(siteWindow);
const SITE = siteWindow.AMAKEN_DATA;
const sessionsById = new Map(SITE.sessions.map(s => [s.id, s]));
const placeName = id => (SITE.placeDirectory.find(p => p.id === id) || {}).name || '';

function resolve(s) {
  const sess = sessionsById.get(s.session);
  if (!sess) throw new Error('جلسة مش موجودة في بيانات الموقع: ' + s.session);
  const place = placeName(sess.placeId) || sess.name;
  const photographer = sess.photographer || '';
  const alt = (sess.photoAlts && sess.photoAlts[s.file]) || s.alt;
  if (!place || !photographer) throw new Error('اسم المكان أو المصور ناقص للجلسة: ' + s.session);
  /* اسم الجلسة نفسه: بيفرّق اللقطات اللي في نفس المكان (٤ جلسات المشير كلها كانت «مسجد المشير»). */
  const sessionName = sess.name && sess.name !== place ? sess.name : '';
  return Object.assign({}, s, { place, photographer, alt, sessionName });
}

/* ── حماية: الجلسة اللي مش ظاهرة على الموقع متدخلش الصفحة ──
   نفس شرط الموقع: مش في hiddenPlaceIds، والجلسة مش published:false، والمكان مش published:false. */
const appSrc = fs.readFileSync('public/assets/js/app.js', 'utf8');
const hiddenMatch = appSrc.match(/hiddenPlaceIds\s*=\s*(\[[^\]]*\])/);
if (!hiddenMatch) throw new Error('مش لاقي hiddenPlaceIds في app.js — وقفت عشان أضمن إن مفيش جلسة مخفية هتتنشر.');
const hiddenPlaceIds = JSON.parse(hiddenMatch[1]);
const placeById = new Map(SITE.placeDirectory.map(p => [p.id, p]));

function isLive(sessionId) {
  const sess = sessionsById.get(sessionId);
  if (!sess) return false;
  if (hiddenPlaceIds.includes(String(sess.placeId || ''))) return false;
  if (sess.published === false) return false;
  const place = placeById.get(sess.placeId);
  if (!place) return false;
  if (place.published === false || place.hidden === true) return false;
  return true;
}

data.featured = resolve(data.featured);
if (!isLive(data.featured.session)) throw new Error('لقطة الأسبوع لجلسة مش ظاهرة على الموقع: ' + data.featured.session);

const dropped = [];
data.shots = data.shots.filter(s => {
  if (isLive(s.session)) return true;
  dropped.push(s.session);
  return false;
}).map(resolve);

if (dropped.length) console.warn('تحذير: جلسات اتشالت من الصفحة لأنها مش ظاهرة على الموقع: ' + dropped.join(', '));

/* قسم كارم: إنجليزي، ونفس شرط الظهور */
const karem = data.karem || { shots: [] };
const karemDropped = [];
karem.shots = (karem.shots || []).filter(s => {
  if (isLive(s.session)) return true;
  karemDropped.push(s.session);
  return false;
});
if (karemDropped.length) console.warn('تحذير: لقطات اتشالت من قسم كارم لأن جلستها مش ظاهرة على الموقع: ' + karemDropped.join(', '));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sizes = s => `${s.img}-480.webp 480w, ${s.img}-960.webp 960w`;

function figure(s, i) {
  const eager = i < 6;
  return `<figure class="shot" style="--ar:${(s.w / s.h).toFixed(4)};--bg:${s.bg}">
<button class="shot-btn" type="button" data-i="${i}" aria-label="كبّر الصورة: ${esc(s.place)}">
<img src="${s.img}-960.webp" srcset="${sizes(s)}" sizes="(max-width:700px) 100vw, 33vw" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" ${eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"'}>
</button>
<figcaption><span class="shot-place">${esc(s.sessionName || s.place)}</span><span class="shot-ph">${esc(s.place)} · ${esc(s.photographer)}</span></figcaption>
</figure>`;
}

const f = data.featured;
const hero = `<figure class="week" style="--ar:${(f.w / f.h).toFixed(4)};--bg:${f.bg}">
<button class="shot-btn" type="button" data-i="week" aria-label="كبّر لقطة الأسبوع: ${esc(f.place)}">
<img src="${f.img}-960.webp" srcset="${sizes(f)}" sizes="(max-width:1180px) 100vw, 1180px" width="${f.w}" height="${f.h}" alt="${esc(f.alt)}" loading="eager" fetchpriority="high">
</button>
<figcaption><span class="shot-place">${esc(f.sessionName || f.place)}</span><span class="shot-ph">${esc(f.place)} · ${esc(f.photographer)}</span></figcaption>
</figure>`;

function karemFigure(s, i) {
  return `<figure class="shot" style="--ar:${(s.w / s.h).toFixed(4)};--bg:${s.bg}">
<button class="shot-btn" type="button" data-k="${i}" aria-label="Open larger: ${esc(s.label)}">
<img src="${s.img}-960.webp" srcset="${sizes(s)}" sizes="(max-width:700px) 100vw, 50vw" width="${s.w}" height="${s.h}" alt="${esc(s.alt)}" loading="lazy" decoding="async">
</button>
<figcaption><span class="shot-place">${esc(s.label)}</span><span class="shot-ph">Karem Ahmed</span></figcaption>
</figure>`;
}

const karemBlock = karem.shots.length ? `<section class="karem" dir="ltr" lang="en">
<h2>${esc(karem.heading)}</h2>
<p class="karem-sub">${esc(karem.sub)}</p>
<div class="karem-grid">
<div class="karem-col">${karem.shots.filter((_, i) => i % 2 === 0).map((s, i) => karemFigure(s, i * 2)).join('\n')}</div>
<div class="karem-col">${karem.shots.filter((_, i) => i % 2 === 1).map((s, i) => karemFigure(s, i * 2 + 1)).join('\n')}</div>
</div>
</section>` : '';

const all = [f, ...data.shots];
const lb = JSON.stringify(all.map(s => ({ img: s.img, alt: s.alt, place: s.place, photographer: s.photographer, session: s.session, lang: 'ar' }))
  .concat(karem.shots.map(s => ({ img: s.img, alt: s.alt, place: s.label, photographer: 'Karem Ahmed', session: s.session, lang: 'en' }))));

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<title>لقطات | Amaken</title>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f7f5f0">
<meta name="robots" content="index,follow">
<meta name="description" content="لقطات من جلسات التصوير على أماكن: صورة واحدة مختارة من كل جلسة، بالمكان والمصور، وتقدر تفتح الجلسة كاملة منها.">
<meta name="google-site-verification" content="my5CPFa1SNoXQKQ1reWh46X53AlidgaqvrpeLDj0aes">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/style.css?v=site740-20261226">
<link rel="canonical" href="https://ph.groupamaken.workers.dev/shots/">
<style>
*{box-sizing:border-box}
body{margin:0;background:#f7f5f0;color:#141210;font-family:Cairo,system-ui,sans-serif}
.shots-wrap{max-width:1180px;margin:0 auto;padding:34px 18px 64px}
.shots-head{max-width:720px;margin:0 auto 26px;text-align:center}
.shots-head .eyebrow{font-size:12px;letter-spacing:.14em;color:#8a6a2f;margin:0 0 8px}
.shots-head h1{font-size:clamp(23px,4.4vw,34px);margin:0 0 10px;line-height:1.35}
.shots-head p{margin:0;color:#4a453c;font-size:15px;line-height:1.9}
.week-label{font-size:12px;letter-spacing:.1em;color:#8a6a2f;margin:0 0 8px;text-align:center}
.week{margin:0 0 34px}
.shot,.week{margin-inline:0}
.shot-btn{display:block;width:100%;padding:0;border:0;background:var(--bg,#e6e0d4);cursor:zoom-in;line-height:0}
.shot-btn img{display:block;width:100%;height:auto}
figure{margin:0}
figcaption{display:flex;flex-wrap:wrap;gap:6px;align-items:baseline;padding:7px 2px 12px;font-size:13px;line-height:1.5;color:#4a453c}
.shot-place{font-weight:600;color:#141210}
.shot-ph:before{content:"·";margin-inline-end:6px;color:#8a6a2f}
.grid{column-count:3;column-gap:0;margin:0}
.grid .shot{break-inside:avoid;page-break-inside:avoid}
@media(max-width:900px){.grid{column-count:2}}
.shots-cta{max-width:640px;margin:44px auto 0;padding:26px 20px;text-align:center;background:#fffdf9;border:1px solid #e6e0d3;border-radius:18px}
.shots-cta h2{margin:0 0 10px;font-size:20px;line-height:1.4}
.shots-cta p{margin:0 0 18px;font-size:13.5px;line-height:1.9;color:#4a453c}
.shots-cta-btn{display:inline-block;background:#141210;color:#f7f3ea;text-decoration:none;font-weight:600;font-size:14px;padding:12px 26px;border-radius:999px}
.shots-cta-btn:hover{background:#2c2822}
@media(min-width:900px){.shots-cta{margin-top:56px;padding:32px 28px}.shots-cta h2{font-size:23px}}
.shots-form{display:grid;gap:10px;max-width:420px;margin:0 auto;text-align:right}
.shots-form label{display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:#4a453c}
.shots-form input[type="text"],.shots-form input[type="tel"],.shots-form input:not([type]){border:1px solid #e2dccd;background:#fff;border-radius:12px;padding:11px 13px;font:inherit;font-size:14px;color:#141210}
.shots-file{position:relative;align-items:center;justify-content:center;border:1px dashed #cdc3ae;border-radius:12px;padding:16px;background:#fbf8f1;cursor:pointer;font-size:13.5px;color:#6b6250}
.shots-file input{position:absolute;inset:0;opacity:0;cursor:pointer}
.shots-form-note{margin:2px 0 0;font-size:12.5px;line-height:1.7;color:#6b6250}
.shots-form-note.is-error{color:#9c3b2e}
.shots-form-note.is-ok{color:#2f6b3f}
.shots-form-fine{margin:10px 0 0;font-size:11.5px;color:#8a7c63}
.shots-guest{max-width:1180px;margin:38px auto 0}
.shots-guest h2{font-size:19px;margin:0 0 14px;text-align:center}
.guest-shots-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.guest-shot{margin:0;background:#fffdf9;border:1px solid #e6e0d3;border-radius:14px;overflow:hidden}
.guest-shot img{width:100%;aspect-ratio:1/1;object-fit:cover;display:block}
.guest-shot figcaption{padding:8px 10px;font-size:11.5px;line-height:1.6;color:#4a453c;display:flex;flex-direction:column;gap:2px}
.guest-shot figcaption b{font-weight:600}
.guest-shot figcaption span{color:#8a7c63}
@media(max-width:560px){.grid{column-count:1}.shots-wrap{padding:24px 14px 48px}}
.karem{margin-top:56px;padding-top:34px;border-top:1px solid #e2dbcc;text-align:left}
.karem h2{font-family:'DM Sans',Cairo,system-ui,sans-serif;font-size:clamp(20px,3.4vw,28px);margin:0 0 6px;color:#141210;letter-spacing:-.01em}
.karem-sub{margin:0 0 18px;color:#4a453c;font-size:14px;line-height:1.7}
.karem-grid{display:flex;gap:0;align-items:flex-start}
.karem-col{flex:1 1 0;min-width:0}
@media(max-width:560px){.karem-grid{flex-direction:column}}
.karem figcaption{justify-content:flex-start}
.karem .shot-ph:before{margin-inline-end:6px}
.lightbox{position:fixed;inset:0;background:rgba(12,11,10,.94);display:none;align-items:center;justify-content:center;z-index:60;padding:16px}
.lightbox.open{display:flex}
.lb-inner{max-width:min(94vw,1080px);max-height:92vh;display:flex;flex-direction:column;align-items:center;gap:14px}
.lb-img{max-width:100%;max-height:76vh;width:auto;height:auto;display:block;background:#1b1917}
.lb-cap{margin:0;color:#f0ece2;font-size:14px;text-align:center;line-height:1.6}
.lb-actions{display:flex;gap:10px;align-items:center}
.lb-go{display:inline-block;padding:11px 22px;border-radius:999px;background:#f7f5f0;color:#141210;text-decoration:none;font-size:14px;font-weight:600}
.lb-close{background:transparent;border:1px solid rgba(247,245,240,.45);color:#f7f5f0;border-radius:999px;padding:10px 18px;font-size:14px;cursor:pointer;font-family:inherit}
</style>
</head>
<body>
<header class="site-header">
<a class="brand" href="/"><span class="brand-mark">A</span><span>AMAKEN<small>أماكن وحكايات</small></span></a>
<nav id="site-nav" aria-label="التنقل الرئيسي"><a href="/#places">أماكن التصوير</a><a href="/places/">كل الأماكن</a><a href="/about/">عن المشروع</a><a href="/faq/">أسئلة شائعة</a><a href="/shots/">لقطات</a></nav>
<button class="menu-toggle" aria-label="قائمة التنقل" aria-expanded="false" aria-controls="site-nav">☰</button>
</header>
<main class="shots-wrap">
<div class="shots-head"><p class="eyebrow">لقطات</p><h1>لقطة واحدة من كل جلسة، مختارة بالعين</h1><p>من كل جلسة على أماكن بنختار صورة واحدة تستاهل تتشاف لوحدها. دوس على أي صورة تكبّرها، ومن هناك تفتح الجلسة كاملة.</p></div>
${hero}
<div class="grid">
${data.shots.map(figure).join('\n')}
</div>
${karemBlock}
<section class="shots-cta" id="shotsUpload">
<h2>صورتك على أماكن؟</h2>
<p>لو صورت لقطة في مكان من أماكن وحابب تظهر على الموقع، ارفعها من موبايلك. بنبص على كل صورة قبل النشر، واسمك بيظهر معاها.</p>
<form class="shots-form" id="shotsForm" novalidate>
<label class="shots-file" for="shotFile"><input type="file" id="shotFile" accept="image/*" required><span id="shotFileName">اختار صورة من موبايلك</span></label>
<label>اسمك<input id="shotName" name="name" required maxlength="60" placeholder="اسمك بالكامل" autocomplete="name"></label>
<label>المكان أو الجلسة<input id="shotPlace" name="place" required maxlength="80" placeholder="مثال: مسجد المشير"></label>
<label>رقم الموبايل<input id="shotPhone" name="phone" type="tel" inputmode="tel" required maxlength="20" dir="ltr" placeholder="01xxxxxxxxx" autocomplete="tel"></label>
<p class="shots-form-note" id="shotsFormNote" hidden></p>
<button class="shots-cta-btn" type="submit">ارفع لقطتك</button>
</form>
<p class="shots-form-fine">صورة واحدة بس لكل زائر، وبنراجعها قبل النشر.</p>
</section>
<section class="shots-guest" id="guestShots" hidden>
<h2>لقطات من زوار أماكن</h2>
<div class="guest-shots-grid" id="guestShotsList"></div>
</section>
</main>
<div class="lightbox" id="shotsLightbox" role="dialog" aria-modal="true" aria-label="عارض اللقطات">
<div class="lb-inner">
<img class="lb-img" alt="">
<p class="lb-cap"></p>
<div class="lb-actions"><a class="lb-go" href="#">شوف الجلسة</a><button class="lb-close" type="button">إغلاق</button></div>
</div>
</div>
<footer><a class="brand" href="/"><span class="brand-mark">A</span><span>AMAKEN<small>أماكن وحكايات</small></span></a><p>أماكن تستحق أن تُحكى.</p><a class="footer-guide" href="/guides/wedding-places-cairo/">دليل أماكن الفرح</a><span class="footer-legal">© AMAKEN</span></footer>
<script>window.__SHOTS=${lb};window.__KAREM_COUNT=${karem.shots.length};</script>
<script src="/assets/js/shots-page.js?v=site740-20261226" defer></script>
<script src="/assets/js/guest-shot-upload.js?v=site740-20261226" defer></script>
</body>
</html>`;
fs.writeFileSync('public/shots/index.html', html);
console.log('shots page written', html.length, 'bytes,', all.length, 'shots');
