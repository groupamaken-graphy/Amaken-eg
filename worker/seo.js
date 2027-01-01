// Server-rendered head tags, structured data and sitemap for the Amaken site.
// The site is a single-page app: one index.html serves every route, so crawlers
// and link previews would otherwise see the same title, description and image
// on every page. This module rewrites the head for the route being requested.
// Data comes from worker/seo-data.js, generated from public/assets/js/app.js
// by scripts/gen-seo-data.mjs.
import { SEO } from "./seo-data.js";
import { PRERENDER } from "./prerender-manifest.js";
import { recordView } from "./stats.js";
import { loadPublishedSessions, loadSessionOverrides, overridesScript, sessionsScript, sessionRouteMeta } from "./site-sessions.js";
import { loadPanelPlaces, placesScript } from "./site-places.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ESC[char]);
const jsonLd = blocks => blocks
  .map(block => '<script type="application/ld+json">' + JSON.stringify(block).replace(/</g, "\\u003c") + "</script>")
  .join("");


/* صفحات HTML كاملة موجودة كملفات في public/ ومش محتاجة قشرة. */
const REDIRECTS = new Map([["/places/flamingo-location/decor/", "/places/flamingo-location/"]]);

function normalise(pathname) {
  if (pathname === "/index.html") return "/";
  return pathname.endsWith("/") ? pathname : pathname + "/";
}

function headTags(route, canonical, noindex, ogUrl) {
  const title = esc(route.title);
  const description = esc(route.description);
  const image = esc(route.image || "");
  const parts = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    noindex
      ? '<meta name="robots" content="noindex,follow">'
      : '<meta name="robots" content="index,follow,max-image-preview:large">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Amaken">',
    `<meta property="og:locale" content="${/^\/(photographers\/karem-ahmed|sessions\/desert-rose-|places\/desert-rose-place)/.test(new URL(canonical).pathname) ? 'en_US' : 'ar_EG'}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${esc(ogUrl || canonical)}">`
  ];
  if (image) {
    parts.push(
      `<meta property="og:image" content="${image}">`,
      '<meta property="og:image:alt" content="' + title + '">',
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:image" content="${image}">`
    );
  } else {
    parts.push('<meta name="twitter:card" content="summary">');
  }
  parts.push(
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${description}">`
  );
  if (route.jsonld && route.jsonld.length) parts.push(jsonLd(route.jsonld));
  return parts.join("\n");
}

/* «?day=YYYY-MM-DD» على «كل الجلسات»: الـHTML المسلّم نفسه بيحمل عنوان ووصف اليوم،
   عشان معاينة اللينك على واتساب وفيسبوك تبان صح قبل ما أي جافاسكريبت يشتغل. */
const AR_WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const arDigits = value => String(value).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
function arabicDayLabel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "";
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  if (Number.isNaN(date.getTime())) return "";
  return AR_WEEKDAYS[date.getUTCDay()] + "، " + arDigits(date.getUTCDate()) + " " + AR_MONTHS[date.getUTCMonth()] + " " + arDigits(date.getUTCFullYear());
}
/* تاريخ اليوم بتوقيت القاهرة — نفس تعريف العميل، عشان يوم فات ما ياخدش عنوان. */
function cairoToday() {
  const now = new Date();
  const cairo = new Date(now.getTime() + 2 * 3600 * 1000);
  return cairo.toISOString().slice(0, 10);
}
function dayRoute(route, day) {
  const label = arabicDayLabel(day);
  if (!label) return null;
  if (day < cairoToday()) return null;
  return {
    ...route,
    title: "جلسات التصوير يوم " + label + " | أماكن",
    description: "جلسات تصوير ليها ميعاد فاضي يوم " + label + " — اختار المكان والميعاد واحجز من الموقع. أماكن، دليل أماكن التصوير في مصر."
  };
}

function applyHead(html, head) {
  let out = html
    .replace(/<meta\s+name="description"[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<meta\s+(?:property|name)="(?:og:[^"]+|twitter:[^"]+|robots)"[^>]*>\s*/gi, "")
    .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, "");
  if (/<title>[\s\S]*?<\/title>/i.test(out)) out = out.replace(/<title>[\s\S]*?<\/title>/i, head);
  else out = out.replace(/<head>/i, "<head>\n" + head);
  return out;
}

const FALLBACK_ROUTE = {
  title: "الصفحة غير موجودة | Amaken",
  description: "الصفحة التي تبحث عنها غير متاحة على أماكن. تصفح أماكن التصوير والجلسات من الصفحة الرئيسية.",
  image: "",
  jsonld: []
};

const LEAFLET_CSS = /<link\s+rel="stylesheet"\s+href="https:\/\/unpkg\.com\/leaflet[^>]*>\s*/i;
const LEAFLET_JS = /<script\s+defer\s+src="https:\/\/unpkg\.com\/leaflet[^>]*><\/script>\s*/i;
const MAP_ROUTE = path => path === "/" || /^\/(places|sessions)\/[^/]+\/$/.test(path);

/**
 * Trims the shared shell for the route being served: the homepage hero photos
 * load on demand instead of on every page, and the map library ships only to
 * the pages that actually show a map. The markup itself stays the same.
 */
/* خط DM Sans للإنجليزي بس (صفحات كريم). باقي الموقع عربي بخط Cairo،
   فمش محتاج ينزّل خط تاني معاه. */
const ENGLISH_ROUTE = /^\/(photographers\/karem-ahmed|sessions\/desert-rose-)/;
const FONT_LINK = /<link href="https:\/\/fonts\.googleapis\.com\/css2\?family=Cairo[^"]*" rel="stylesheet">/;
const CAIRO_ONLY = '<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&display=swap" rel="stylesheet">';
function fontsForRoute(html, path) {
  if (ENGLISH_ROUTE.test(path)) return html;
  return html.replace(FONT_LINK, CAIRO_ONLY);
}

function trimForRoute(html, path) {
  let out = html;
  if (path !== "/") {
    out = out.replace(/(<a class="hs-slide[^"]*"[^>]*?)\s+style="background-image:url\('([^']+)'\)"/g, '$1 data-bg="$2"');
  }
  if (!MAP_ROUTE(path)) out = out.replace(LEAFLET_CSS, "").replace(LEAFLET_JS, "");
  return out;
}

/* التصميم الجديد لصفحة الجلسة: ملفاته بتتحمّل على الصفحة اللي بيشتغل عليها بس،
   والسكربت بيتحط قبل app.js عشان يبقى جاهز قبل ما الصفحة ترسم. */
const SESSION_V2_PATH = /^\/sessions\/[^/]+\/$/;
function sessionV2Assets(html, path) {
  if (!SESSION_V2_PATH.test(path)) return html;
  let out = html.replace("</head>", '<link rel="stylesheet" href="/assets/css/session-v2.css?v=s2-202612310a"></head>');
  out = out.replace('<script defer src="/assets/js/app.js', '<script defer src="/assets/js/session-v2.js?v=s2-202612310b"></script><script defer src="/assets/js/session-stories.js?v=ss-20261229a"></script><script defer src="/assets/js/app.js');
  return out;
}

function htmlResponse(html) {
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60, must-revalidate"
    }
  });
}

async function sitemapResponse(origin, env) {
  const base = SEO.base || origin;
  const lastmod = SEO.built;
  const priority = { home: "1.0", session: "0.9", place: "0.8", photographer: "0.7", page: "0.4" };
  /* صفحات ثابتة مالهاش سجل في ملف الـ SEO (بتتقدم كملفات جاهزة)، فبنضيفها هنا
     عشان الزاحف يلاقيها في الخريطة زي باقي الصفحات. */
  const staticPages = [
    { path: "/areas/", pr: "0.7" },
    { path: "/areas/maadi/", pr: "0.7" },
    { path: "/areas/nasr-city/", pr: "0.7" },
    { path: "/areas/giza/", pr: "0.7" },
    { path: "/areas/new-cairo/", pr: "0.7" },
    { path: "/areas/helwan/", pr: "0.7" },
    { path: "/areas/hurghada/", pr: "0.7" },
    { path: "/areas/cairo/", pr: "0.7" },
    { path: "/styles/river/", pr: "0.6" },
    { path: "/styles/green/", pr: "0.6" },
    { path: "/styles/indoor/", pr: "0.6" },
    { path: "/styles/classic/", pr: "0.6" },
    { path: "/guides/wedding-places-cairo/", pr: "0.5" },
    { path: "/about/", pr: "0.4" },
    { path: "/faq/", pr: "0.4" }
  ].concat(Array.isArray(SEO.news) ? SEO.news : []);
  const areaRoutes = staticPages
    .filter(page => !SEO.sitemap.includes(page.path))
    .map(page => "  <url><loc>" + esc(base + page.path) + "</loc><lastmod>" + lastmod + "</lastmod><changefreq>weekly</changefreq><priority>" + page.pr + "</priority></url>");
  const extra = areaRoutes.concat((await loadPublishedSessions(env))
    .filter(session => !SEO.sitemap.includes("/sessions/" + session.id + "/"))
    .map(session => "  <url><loc>" + esc(base + "/sessions/" + session.id + "/") + "</loc><lastmod>" + lastmod + "</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>"));
  const urls = SEO.sitemap.map(path => {
    const route = SEO.routes[path];
    const loc = base + (path === "/" ? "/" : path);
    const pr = priority[route.type] || "0.5";
    return `  <url><loc>${esc(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>${pr}</priority></url>`;
  }).concat(extra).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600"
    }
  });
}

/**
 * Puts the page's own content inside the served HTML. The site renders every
 * page in the browser, so a crawler — or a visitor on a slow connection — would
 * otherwise get an empty page and wait for the script. scripts/prerender.mjs
 * captures the rendered <main> of each session and place page; here it replaces
 * the shell's content. app.js still renders the same markup once it loads, so
 * nothing about the page changes.
 */
async function withPrerendered(html, path, env, url) {
  const entry = PRERENDER[path];
  if (!entry) return html;
  try {
    const response = await env.ASSETS.fetch(new URL(entry.file, url.origin));
    if (!response.ok) return html;
    const origin = SEO.base || url.origin;
    const fragment = (await response.text()).split("{{origin}}").join(origin);
    let out = html.replace(/(<main\b[^>]*>)[\s\S]*?(<\/main>)/, (_match, open, close) => open + fragment + close);
    /* صفحة كل الأماكن: فلتر المنطقة شغال جوه الصفحة، فبلوك «أماكن حسب المنطقة»
       في آخر الشل بيتشال من الـHTML نفسه — مش مخفي بـCSS. */
    if (path === '/places/') out = out.replace(/<div class="ab-areas">[\s\S]*?<\/div>/, '');
    return out;
  } catch {
    return html;
  }
}

/**
 * Returns a Response when the request is an HTML page or the sitemap this module
 * owns, or null when the request should be handled by the assets layer.
 */
/* لينك قصير للمشاركة: /s/<session> و /p/<place>.
   بيحوّل على الصفحة الطويلة (الكانونيكال) بكود ٣٠١، ولو الرقم مش موجود بيرجّع ٤٠٤
   حقيقي بدل ما يوقع على الرئيسية. اللينكات الطويلة القديمة شغالة زي ما هي. */
async function shortLinkResponse(env, url, path) {
  const match = /^\/(s|p)\/([a-z0-9][a-z0-9-]{0,63})\/?$/i.exec(path);
  if (!match) return null;
  const kind = match[1].toLowerCase() === "s" ? "sessions" : "places";
  const id = match[2];
  const target = `/${kind}/${id}/`;
  let exists = Boolean(SEO.routes[target]);
  if (!exists && kind === "sessions") {
    const list = await loadPublishedSessions(env).catch(() => []);
    exists = list.some(item => item.id === id);
  }
  if (exists) {
    const base = SEO.base || url.origin;
    return new Response(null, { status: 301, headers: { location: base + target, "cache-control": "public, max-age=86400" } });
  }
  const page = await env.ASSETS.fetch(new URL("/404.html", url.origin)).catch(() => null);
  const body = page && page.ok ? await page.text() : "<!doctype html><meta charset=utf-8><title>الصفحة غير موجودة</title><h1>الصفحة غير موجودة</h1>";
  return new Response(body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}


/* ── كل ما يخص كريم بالإنجليزية ─────────────────────────────────────────────
   صفحات كريم بس بتتقدم من السيرفر بإطار إنجليزي: اللغة والاتجاه، والقوايم
   والفوتر اللي جايين من الهيكل الثابت. باقي الموقع بيقدم عربي زي ما هو.
   نفس الخريطة اللي في app.js بتحوّل النصوص اللي بترسم بعد التحميل. */
const KAREM_EN_ROUTES = /^\/(sessions\/desert-rose-(pink-dress|couples|mother-and-son|family-sunset|family)|places\/desert-rose-place|photographers\/karem-ahmed)(\/|$)/;
const KAREM_EN_SHELL = [
  ["أماكن وحكايات", "Places & stories"],
  ["أماكن التصوير", "Places"],
  ["كل الأماكن", "All places"],
  ["عن المشروع", "About"],
  ["أسئلة شائعة", "FAQ"],
  ["أماكن حسب المنطقة", "Places by area"],
  ["كل المناطق", "All areas"],
  ["اكتشف", "Discover"],
  ["شارك", "Share"],
  ["إضافة مكان", "Add a place"],
  ["فريق التصوير", "Photographers"],
  ["انضم لفريق التصوير", "Join the team"],
  ["كل الجلسات", "All sessions"],
  ["لقطات", "Shots"],
  ["خطة النشر", "Publishing plan"],
  ["اقتراح تعديل", "Suggest an edit"],
  ["أماكن تستحق أن تُحكى.", "Places worth telling."],
  ["© أماكن", "© Amaken"],
  ["التنقل الرئيسي", "Main navigation"],
  ["قائمة التنقل", "Menu"],
  ["روابط الموقع", "Site links"],
  ["جلسات إبراهيم مطر", "Ibrahim Matar's sessions"],
  ["جلسات محمود عادل", "Mahmoud Adel's sessions"],
  ["مواعيد المكان", "Opening hours"],
  ["من ١٢ الضهر لـ ١٠ بالليل", "12:00 – 22:00"],
  ["شوف الجلسة", "See the photos"],
  ["دليل أماكن الفرح", "Wedding places guide"],
  ["فكّرني قبل المناسبة", "Remind me before the date"],
  ["اكتب إيميلك وتاريخ مناسبك، ونبعتلك تذكير قبلها بأسبوعين.", "Leave your email and the date, and we will remind you two weeks before."],
  ["الإيميل", "Email"],
  ["تاريخ المناسبة", "Event date"],
  ["فكّرني", "Remind me"],
  ["الإيميل للتذكير بس، ومش بنستخدمه في أي حاجة تانية. ولو غيرت رأيك، رد على الرسالة بكلمة «إلغاء».", "We only use the email for this reminder. Changed your mind? Reply with \"stop\"."]
];
/* أسماء المناطق في باند الفوتر على الصفحات الإنجليزية. الترتيب مهم: الأطول الأول
   عشان «الجيزة وأوسيم» ما تتقسمش لـ«الجيزة» + «وأوسيم». */
/* عناصر القايمة الموحّدة على الصفحات الإنجليزية. */
const KAREM_EN_NAV = [["جلسات إبراهيم مطر", "Ibrahim Matar's sessions"], ["جلسات محمود عادل", "Mahmoud Adel's sessions"]];
const KAREM_EN_AREAS = [
  ["الجيزة وأوسيم", "Giza and Ausim"],
  ["مدينة نصر", "Nasr City"],
  ["المعادي", "Maadi"],
  ["القاهرة", "Cairo"],
  ["الغردقة", "Hurghada"],
  ["الجيزة", "Giza"],
  ["كل المناطق", "All areas"]
];
function karemEnglishShell(html, path) {
  if (!KAREM_EN_ROUTES.test(path)) return html;
  let out = html.replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">');
  for (const [ar, en] of KAREM_EN_SHELL) out = out.split(">" + ar + "<").join(">" + en + "<");
  for (const [ar, en] of KAREM_EN_NAV) out = out.split(">" + ar + "<").join(">" + en + "<");
  for (const [ar, en] of KAREM_EN_AREAS) out = out.split(">" + ar + "<").join(">" + en + "<");
  /* الخصائص اللي مش نص ظاهر (aria-label وalt وtitle) بتتنقل بنفس القاموس،
     عشان قارئ الشاشة والمعاينة على صفحة إنجليزية يفضلوا إنجليزي. */
  for (const [ar, en] of KAREM_EN_SHELL) {
    for (const attr of ["aria-label", "aria-description", "alt", "title", "placeholder"]) {
      out = out.split(attr + '="' + ar + '"').join(attr + '="' + en + '"');
    }
  }
  /* نصوص الواجهة اللي جوه الخصائص (قارئ الشاشة) — إنجليزي برضه على الصفحات الإنجليزية. */
  const KAREM_EN_ATTRS = [
    ['aria-label="افتح صور الجلسة"', 'aria-label="Open the session photos"'],
    ['aria-label="ضيف قلب لـ', 'aria-label="Add a heart to '],
    ['aria-label="أيام فيها مواعيد فاضية"', 'aria-label="Days with free times"'],
    ['aria-label="خريطة موقع ', 'aria-label="Map of '],
    ['، اضغط للاتجاهات"', ', click for directions"'],
    ['aria-label="التنقل الرئيسي"', 'aria-label="Main navigation"'],
    ['aria-label="قائمة التنقل"', 'aria-label="Navigation menu"'],
    ['aria-label="روابط الموقع"', 'aria-label="Site links"'],
    ['aria-label="الصورة السابقة"', 'aria-label="Previous photo"'],
    ['aria-label="الصورة التالية"', 'aria-label="Next photo"']
  ];
  for (const [ar, en] of KAREM_EN_ATTRS) out = out.split(ar).join(en);
  const KAREM_TITLES = {
    "/places/desert-rose-place/": "Desert Rose Resort, Hurghada | Amaken",
    "/photographers/karem-ahmed/": "Karem Ahmed | Photographer | Amaken",
    "/photographers/karem-ahmed/showcase/": "The Desert Rose Portfolio | Karem Ahmed | Amaken",
    "/sessions/desert-rose-pink-dress/": "Pink Dress at Desert Rose | Karem Ahmed | Amaken",
    "/sessions/desert-rose-couples/": "Couples on the Lagoon at Desert Rose | Karem Ahmed | Amaken",
    "/sessions/desert-rose-mother-and-son/": "Mother and Son at Desert Rose | Karem Ahmed | Amaken",
    "/sessions/desert-rose-family-sunset/": "Family at Sunset, Desert Rose | Karem Ahmed | Amaken",
    "/sessions/desert-rose-family/": "The Family at Desert Rose | Karem Ahmed | Amaken"
  };
  const own = KAREM_TITLES[path.replace(/\/?$/, "/")];
  if (own) out = out.replace(/<title>[\s\S]*?<\/title>/, "<title>" + own + "</title>");
  out = out.replace(/<title>[\s\S]*?<\/title>/, (tag) => {
    const text = tag
      .replace(" | جلسة تصوير ", " | Photo session by ")
      .replace(" | جلسات التصوير", " | Photographer | Amaken")
      .replace(" | مكان تصوير في البحر الأحمر", ", Hurghada | Amaken")
      .replace(" | مكان تصوير", " | Amaken");
    return text;
  });
  return out;
}

export async function handleSeo(request, env, url, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (url.pathname === "/sitemap.xml") return sitemapResponse(url.origin, env);

  const shortLink = await shortLinkResponse(env, url, url.pathname);
  if (shortLink) return shortLink;


  /* مسارات قديمة بتتحوّل بدل ما ترجع ٤٠٤ أو محتوى مكرر. */
  const redirectTo = REDIRECTS.get(normalise(url.pathname));
  if (redirectTo) return Response.redirect(new URL(redirectTo, url.origin).toString(), 301);
  const path = normalise(url.pathname);
  let route = SEO.routes[path];
  const dynamic = /^\/(sessions|places|photographers)\/[^/]+\/$/.test(path);
  // جلسة مضافة من لوحة الإدارة: مالهاش سجل في ملف الـ SEO، فبنسأل قاعدة البيانات.
  if (!route && dynamic) route = await sessionRouteMeta(path, env).catch(() => null);
  /* صفحة بكود غلط أو مكان اتشال: لازم ترجّع 404 حقيقي، مش نسخة من الرئيسية.
     قبل كده أي slug مش موجود كان بيرجّع الصفحة الرئيسية بكود 200. */
  if (!route && dynamic) {
    const page = await env.ASSETS.fetch(new URL("/404.html", url.origin)).catch(() => null);
    const body = page && page.ok ? await page.text() : "<!doctype html><meta charset=utf-8><title>الصفحة غير موجودة</title>";
    return new Response(body, {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }
    });
  }
  if (!route && !dynamic) return null;

  const canonical = (SEO.base || url.origin) + (path === "/" ? "/" : path);
  /* «كل الجلسات» في يوم محدد: العنوان والوصف في الـHTML المسلّم، والكانونيكال بيفضل
     لينك الصفحة العام (مفيش نسخة تانية لجوجل)، وog:url بيشاور على لينك اليوم. */
  let headRoute = route;
  let ogUrl = "";
  const dayParam = path === "/sessions/" ? String(url.searchParams.get("day") || "").trim() : "";
  if (route && dayParam) {
    const variant = dayRoute(route, dayParam);
    if (variant) {
      headRoute = variant;
      ogUrl = canonical + "?day=" + encodeURIComponent(dayParam);
    }
  }
  const head = headRoute
    ? headTags(headRoute, canonical, false, ogUrl)
    : headTags(FALLBACK_ROUTE, canonical, true);

  const assetResponse = await env.ASSETS.fetch(new URL("/index.html", url.origin));
  if (!assetResponse.ok) return assetResponse;
  const html = await assetResponse.text();
  if (request.method === "GET") recordView(env, request, path, ctx);
  const trimmed = trimForRoute(fontsForRoute(applyHead(html, head), path), path);
  // الجلسات المضافة من اللوحة بتتحقن في الصفحات اللي بتعرض جلسات بس.
  const showsSessions = path === "/" || /^\/(sessions|places|photographers)\/[^/]+\/$/.test(path);
  const added = showsSessions ? await loadPublishedSessions(env).catch(() => []) : [];
  let withData = added.length ? trimmed.replace("</head>", sessionsScript(added) + "</head>") : trimmed;
  /* المناسبة اللي اتعدلت من اللوحة على جلسات الكود بتتحقن في كل الصفحات (صغيرة وبس). */
  const overrides = await loadSessionOverrides(env).catch(() => ({}));
  const overrideTags = overridesScript(overrides);
  if (overrideTags) withData = withData.replace("</head>", overrideTags + "</head>");
  /* الأماكن: اللوحة هي المصدر، وبنحقن نسختها في كل صفحة بتعرض أماكن. */
  const showsPlaces = path === "/" || path === "/places/" || /^\/(places|sessions)\/[^/]+\/$/.test(path);
  if (showsPlaces) {
    const panelPlaces = await loadPanelPlaces(env).catch(() => []);
    if (panelPlaces.length) withData = withData.replace("</head>", placesScript(panelPlaces) + "</head>");
  }
  const served = karemEnglishShell(await withPrerendered(withData, path, env, url), path);
  return htmlResponse(sessionV2Assets(served, path));
}
