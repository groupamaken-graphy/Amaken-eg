/* صفحة ديكورات فلامنجو لوكيشن — بتتبني من صور الدرايف الأصلية (١.JPG … ٥١.JPG في /downloads).
   الصور الأصلية كاملة الدقة بتنزل WebP بثلاث مقاسات، والصفحة بتتولد من القايمة اللي تحت.
   تشغيل: node scripts/flamingo-decor.mjs   (بعد ما تكون الصور في /downloads) */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SITE_TAG = (fs.readFileSync('public/index.html', 'utf8').match(/site\d+-\d{8}/) || ['site'])[0];
const OUT_IMG = 'public/images/decor/flamingo';
const OUT_PAGE = 'public/places/flamingo-location/decor/index.html';
const SIZES = [480, 960, 1440];

/* الأقسام: كل صورة اتاختارت بالعين من ٥١ صورة، والوصف مكتوب من الصورة نفسها. */
const SECTIONS = [
  {
    id: 'stone', title: 'الحوش الحجري والقاعات', lede: 'أقواس حجرية ومشربيات وأبواب خشبية قديمة.',
    shots: [
      [1, 'مدخل حجري بأقواس ودرج خشبي بيوصل للباب'],
      [2, 'حوش حجري مفتوح فيه مشربية خشبية وقعدة حجرية'],
      [5, 'حوش مفتوح بأقواس حجرية ومشربية عالية وشمس'],
      [9, 'حوش بأقواس ومشربية خشبية على الجنب'],
      [13, 'حيطة حجرية فيها شبابيك خشبية مقفولة'],
      [16, 'مدخل سقفه قش طبيعي وباب أخضر مقوس']
    ]
  },
  {
    id: 'turquoise', title: 'الفناء الفيروزي', lede: 'فناء أبيض وأبواب فيروزية وبلاط ملوّن.',
    shots: [
      [17, 'فناء أبيض بأبواب فيروزية ونافذة دائرية'],
      [21, 'فناء داخلي بحمام سباحة صغير وأبواب فيروزية ونبات'],
      [23, 'باب فيروزي كبير بنقوش بيضا وأصص نبات']
    ]
  },
  {
    id: 'blue', title: 'الزقاق الأزرق', lede: 'حيطان زرقا وجهنمية وأبواب خشبية.',
    shots: [
      [24, 'زقاق أزرق بباب خشبي وجهنمية حمرا'],
      [26, 'باب خشبي في حيطة زرقا والجهنمية مغطية الإطار'],
      [29, 'ممر بأقواس زرقا ونبات على الجانبين']
    ]
  },
  {
    id: 'red', title: 'القصر الأحمر', lede: 'واجهة حمرا وسلالم وعربية كلاسيكية.',
    shots: [
      [31, 'القصر الأحمر بالليل وعربية كلاسيكية قدامه'],
      [36, 'واجهة القصر الأحمر وعربية كلاسيكية بيضا في المقدمة'],
      [37, 'باب خشبي منقوش بإطار حجري أحمر'],
      [40, 'سلالم القصر الأحمر والبرج فوق']
    ]
  },
  {
    id: 'rooms', title: 'القاعات والغرف', lede: 'قاعات استقبال ونجف وأثاث خشبي.',
    shots: [
      [41, 'سلم خشبي منقوش بدرابزين'],
      [42, 'قاعة استقبال طويلة بسجادة حمرا ونجفة كريستال'],
      [45, 'ركنة جوه قاعة بستاير بيضا وكرسي خشبي'],
      [47, 'غرفة نوم خشبية بسرير وستاير بيضا'],
      [51, 'كنبة حمرا ونجفة في قاعة زاوية زرقا']
    ]
  }
];

/* ── الصور: من الأصل في /downloads لمقاسات WebP ── */
fs.mkdirSync(OUT_IMG, { recursive: true });
const dims = {};
for (const section of SECTIONS) {
  for (const [n, alt] of section.shots) {
    const src = `/downloads/${n}.JPG`;
    if (!fs.existsSync(src)) throw new Error('الصورة الأصلية مش موجودة: ' + src);
    for (const w of SIZES) {
      const out = path.join(OUT_IMG, `${n}-${w}.webp`);
      execFileSync('magick', [src, '-resize', String(w) + 'x', '-quality', '80', out]);
    }
    const probe = execFileSync('magick', ['identify', '-format', '%w %h', `/downloads/${n}.JPG`]).toString().trim().split(' ');
    dims[n] = { w: Number(probe[0]), h: Number(probe[1]) };
  }
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const total = SECTIONS.reduce((n, s) => n + s.shots.length, 0);
const cover = SECTIONS[3].shots[1][0]; /* واجهة القصر الأحمر — أقوى صورة تفتح بيها */

const figures = SECTIONS.map(section => `<section class="dc-sec" id="dc-${section.id}">
<h2>${esc(section.title)}</h2>
<p class="dc-lede">${esc(section.lede)}</p>
<div class="dc-grid">
${section.shots.map(([n, alt]) => `<figure class="dc-fig"><button class="dc-btn" type="button" data-src="/images/decor/flamingo/${n}-1440.webp" data-alt="${esc(alt)}" aria-label="كبّر الصورة: ${esc(alt)}"><img src="/images/decor/flamingo/${n}-960.webp" srcset="/images/decor/flamingo/${n}-480.webp 480w, /images/decor/flamingo/${n}-960.webp 960w, /images/decor/flamingo/${n}-1440.webp 1440w" sizes="(max-width:700px) 92vw, 44vw" width="${dims[n].w}" height="${dims[n].h}" alt="${esc(alt)}" loading="lazy" decoding="async"></button></figure>`).join('\n')}
</div>
</section>`).join('\n');

const nav = SECTIONS.map(s => `<a href="#dc-${s.id}">${esc(s.title)}</a>`).join('');

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<title>ديكورات فلامنجو لوكيشن | أماكن</title>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f7f5f0">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="description" content="ديكورات فلامنجو لوكيشن في ${total} صورة: الحوش الحجري والقاعات، الفناء الفيروزي، الزقاق الأزرق، القصر الأحمر، والقاعات والغرف.">
<meta property="og:type" content="article">
<meta property="og:title" content="ديكورات فلامنجو لوكيشن | أماكن">
<meta property="og:description" content="ديكورات المكان نفسه في ${total} صورة، مقسّمة بالأقسام.">
<meta property="og:image" content="https://ph.groupamaken.workers.dev/images/decor/flamingo/${cover}-960.webp">
<link rel="canonical" href="https://ph.groupamaken.workers.dev/places/flamingo-location/decor/">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/style.css?v=${SITE_TAG}">
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'ImageGallery',
  name: 'ديكورات فلامنجو لوكيشن',
  description: 'ديكورات المكان نفسه في ' + total + ' صورة.',
  url: 'https://ph.groupamaken.workers.dev/places/flamingo-location/decor/',
  inLanguage: 'ar',
  about: { '@type': 'Place', name: 'فلامنجو لوكيشن', address: { '@type': 'PostalAddress', addressCountry: 'EG' } },
  image: SECTIONS.flatMap(s => s.shots.map(([n, alt]) => ({
    '@type': 'ImageObject',
    contentUrl: 'https://ph.groupamaken.workers.dev/images/decor/flamingo/' + n + '-960.webp',
    caption: alt
  })))
})}</script>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f7f5f0;color:#141210;font-family:Cairo,system-ui,sans-serif}
.dc-wrap{max-width:1180px;margin:0 auto;padding:30px 14px 60px}
.dc-head{max-width:720px;margin:0 auto 22px;text-align:center}
.dc-head .eyebrow{font-size:12px;letter-spacing:.14em;color:#8a6a2f;margin:0 0 8px}
.dc-head h1{font-size:clamp(23px,5vw,34px);margin:0 0 10px;line-height:1.35}
.dc-head p{margin:0;color:#4a453c;font-size:14.5px;line-height:1.9}
.dc-nav{display:flex;gap:8px;overflow-x:auto;padding:0 2px 14px;margin:0 0 6px;scrollbar-width:none}
.dc-nav::-webkit-scrollbar{display:none}
.dc-nav a{flex:none;font-size:12.5px;padding:8px 14px;border:1px solid #e3dccd;border-radius:999px;background:#fffdf9;color:#3f372c;text-decoration:none}
.dc-nav a:hover{border-color:#c8b48a;color:#141210}
.dc-sec{margin-top:26px}
.dc-sec h2{font-size:19px;margin:0 0 4px}
.dc-lede{margin:0 0 12px;color:#6d6659;font-size:13px;line-height:1.8}
.dc-grid{column-count:1;column-gap:10px}
@media(min-width:620px){.dc-grid{column-count:2;column-gap:12px}}
@media(min-width:1000px){.dc-grid{column-count:3}}
.dc-fig{margin:0 0 10px;break-inside:avoid;display:block}
.dc-btn{display:block;width:100%;padding:0;border:0;background:#e8e2d6;border-radius:12px;overflow:hidden;cursor:zoom-in;line-height:0}
.dc-btn img{display:block;width:100%;height:auto}
.dc-lb{position:fixed;inset:0;background:rgba(12,11,10,.95);display:none;align-items:center;justify-content:center;z-index:80;padding:14px;touch-action:pan-y}
.dc-lb.open{display:flex}
.dc-lb img{max-width:100%;max-height:86vh;width:auto;height:auto;display:block}
.dc-lb-close{position:absolute;top:14px;inset-inline-end:14px;background:transparent;border:1px solid rgba(247,245,240,.5);color:#f7f5f0;border-radius:999px;width:42px;height:42px;font-size:20px;cursor:pointer}
.dc-lb-nav{position:absolute;top:50%;transform:translateY(-50%);background:rgba(20,18,16,.55);border:1px solid rgba(247,245,240,.35);color:#f7f5f0;border-radius:999px;width:46px;height:46px;font-size:22px;cursor:pointer}
.dc-lb-prev{inset-inline-start:10px}
.dc-lb-next{inset-inline-end:10px}
.dc-lb-count{position:absolute;bottom:16px;inset-inline-start:0;inset-inline-end:0;text-align:center;color:#e9e2d2;font-size:12.5px;direction:ltr;unicode-bidi:isolate}
.dc-lb:focus{outline:none}
@media(max-width:620px){.dc-lb-nav{display:none}}
</style>
</head>
<body>
<header class="site-header">
<a class="brand" href="/"><img class="brand-img" src="/images/logo/amaken-mark.png" alt="" width="424" height="240" aria-hidden="true"><span>AMAKEN<small>أماكن وحكايات</small></span></a>
<nav id="site-nav" aria-label="التنقل الرئيسي"><a href="/#places">أماكن التصوير</a><a href="/photographers/ibrahim-matar/">جلسات إبراهيم مطر</a><a href="/photographers/mahmoud-adel/">جلسات محمود عادل</a><a href="/about/">عن المشروع</a><a href="/shots/">لقطات</a><a href="/faq/">أسئلة شائعة</a></nav>
<button class="menu-toggle" aria-label="قائمة التنقل" aria-expanded="false" aria-controls="site-nav">☰</button>
</header>
<main class="dc-wrap">
<div class="dc-head"><p class="eyebrow">فلامنجو لوكيشن · ديكورات</p><h1>ديكورات فلامنجو لوكيشن</h1><p>${total} صورة للديكورات نفسها، من غير جلسات: الحوش الحجري والقاعات، الفناء الفيروزي، الزقاق الأزرق، القصر الأحمر، والقاعات والغرف.</p></div>
<nav class="dc-nav" aria-label="أقسام الديكورات">${nav}</nav>
${figures}
</main>
<div class="dc-lb" id="dcLb" role="dialog" aria-modal="true" aria-label="عارض صور الديكورات" tabindex="-1">
<button class="dc-lb-close" type="button" aria-label="إغلاق">×</button>
<button class="dc-lb-nav dc-lb-prev" type="button" aria-label="الصورة السابقة">‹</button>
<img alt="">
<button class="dc-lb-nav dc-lb-next" type="button" aria-label="الصورة التالية">›</button>
<span class="dc-lb-count" dir="ltr"></span>
</div>
<footer><a class="brand brand-logo" href="/"><img class="brand-logo-img" src="/images/logo/amaken-logo.png" alt="AMAKEN — Photo Session" width="754" height="518"></a><p>أماكن تستحق أن تُحكى.</p><a class="footer-guide" href="/guides/wedding-places-cairo/">دليل أماكن الفرح</a><span class="footer-legal">© أماكن</span></footer>
<script>
(function(){
 var btns=[].slice.call(document.querySelectorAll('.dc-btn'));
 var lb=document.getElementById('dcLb'), img=lb.querySelector('img'), cnt=lb.querySelector('.dc-lb-count');
 var i=0;
 function show(n){ i=(n+btns.length)%btns.length; var b=btns[i]; img.src=b.getAttribute('data-src'); img.alt=b.getAttribute('data-alt'); cnt.textContent=(i+1)+' / '+btns.length; }
 function open(n){ show(n); lb.classList.add('open'); lb.focus(); document.body.style.overflow='hidden'; }
 function close(){ lb.classList.remove('open'); document.body.style.overflow=''; }
 btns.forEach(function(b,n){ b.addEventListener('click',function(){ open(n); }); });
 lb.querySelector('.dc-lb-close').addEventListener('click',close);
 lb.querySelector('.dc-lb-prev').addEventListener('click',function(e){ e.stopPropagation(); show(i-1); });
 lb.querySelector('.dc-lb-next').addEventListener('click',function(e){ e.stopPropagation(); show(i+1); });
 lb.addEventListener('click',function(e){ if(e.target===lb) close(); });
 document.addEventListener('keydown',function(e){
  if(!lb.classList.contains('open'))return;
  if(e.key==='Escape')close();
  else if(e.key==='ArrowLeft')show(i+1);
  else if(e.key==='ArrowRight')show(i-1);
 });
 var x0=null;
 lb.addEventListener('touchstart',function(e){ x0=e.touches[0].clientX; },{passive:true});
 lb.addEventListener('touchend',function(e){ if(x0===null)return; var dx=e.changedTouches[0].clientX-x0; if(Math.abs(dx)>40) show(dx>0?i-1:i+1); x0=null; },{passive:true});
 var h=document.querySelector('.site-header'),t=h&&h.querySelector('.menu-toggle'),n=h&&h.querySelector('nav');
 if(h&&t&&n){ t.addEventListener('click',function(){ var open2=h.classList.toggle('menu-open'); t.setAttribute('aria-expanded',open2?'true':'false'); });
  n.addEventListener('click',function(e){ if(e.target.closest('a')){ h.classList.remove('menu-open'); t.setAttribute('aria-expanded','false'); } }); }
})();
</script>
</body>
</html>`;

fs.mkdirSync(path.dirname(OUT_PAGE), { recursive: true });
fs.writeFileSync(OUT_PAGE, html);
console.log('decor page written', html.length, 'bytes,', total, 'photos,', SECTIONS.length, 'sections');
