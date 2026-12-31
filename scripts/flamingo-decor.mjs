/* صفحة ديكورات فلامنجو لوكيشن — بتتبني من صور الدرايف الأصلية (١.JPG … ٥١.JPG في /downloads).
   الصور الأصلية كاملة الدقة بتنزل WebP بثلاث مقاسات، والصفحة بتتولد من القايمة اللي تحت.
   تشغيل: node scripts/flamingo-decor.mjs   (بعد ما تكون الصور في /downloads) */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SITE_TAG = (fs.readFileSync('public/index.html', 'utf8').match(/site\d+-\d{8}/) || ['site'])[0];
const OUT_IMG = 'public/images/decor/flamingo';
const OUT_DATA = 'public/assets/js/decor-album.js';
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

const total = SECTIONS.reduce((n, s) => n + s.shots.length, 0);
const cover = SECTIONS[3].shots[1][0]; /* واجهة القصر الأحمر — أقوى صورة تفتح بيها */

/* الألبوم بقى جوه صفحة المكان: بنولّد بياناته بس (مفيش صفحة مستقلة). */
const data = {
  place: 'flamingo-location',
  title: 'ديكورات فلامنجو لوكيشن',
  cover: `/images/decor/flamingo/${cover}-960.webp`,
  line: `${total} صورة للديكورات: الحوش الحجري، الفناء الفيروزي، الزقاق الأزرق، القصر الأحمر، والقاعات.`,
  sections: SECTIONS.map(sec => ({
    id: sec.id,
    title: sec.title,
    photos: sec.shots.map(([n, alt]) => ({
      n,
      alt,
      w: dims[n].w,
      h: dims[n].h,
      src: `/images/decor/flamingo/${n}-1440.webp`,
      thumb: `/images/decor/flamingo/${n}-960.webp`
    }))
  }))
};

fs.mkdirSync(path.dirname(OUT_DATA), { recursive: true });
fs.writeFileSync(OUT_DATA, 'window.AMAKEN_DECOR_ALBUM=' + JSON.stringify(data) + ';\n');
/* الصفحة القديمة اتشالت — الرابط القديم بيتحوّل لصفحة المكان من الـworker. */
const oldPage = 'public/places/flamingo-location/decor/index.html';
if (fs.existsSync(oldPage)) { fs.rmSync(oldPage); try { fs.rmdirSync(path.dirname(oldPage)); } catch {} }
console.log('decor album data written:', total, 'photos,', SECTIONS.length, 'sections');
