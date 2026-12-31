/* صفحة الجلسة — التصميم الجديد (معتمد من مسعد ٢٨ ديسمبر ٢٠٢٦).
 *
 * الكود ده مستقل: ملف CSS لوحده، وكل الكلاسات بادئتها s2- عشان مفيش حاجة في
 * الموقع تتأثر. بيستخدم نفس زرار الحجز (data-book-session) ونفس عارض الصور
 * (.gallery + #photoLightbox) ونفس شريط المواعيد (#sessionSlots) اللي app.js
 * بيعرفهم، فمسار الحجز الحقيقي ما اتغيرش.
 *
 * بيشتغل على كل صفحات الجلسات. الجلسة اللي ليها باقات (أو باقات مكانها) بتاخد
 * كارت سعر وزرار حجز، واللي ملهاش باقات بتاخد مسار «اتفق مع المصور» زي الأول.
 */
(function () {
  "use strict";

  /* أي جلسة تتستثنى من التصميم الجديد تتكتب هنا. */
  var EXCLUDED = [];

  var esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  };

  var CHECK = '<svg class="s2-check" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>';
  var PIN = '<svg class="s2-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cy="10" cx="12" r="2.4"/></svg>';
  var ARROW = '<svg class="s2-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>';

  /* اسم الجلسة بيتقسم سطرين: المكان بخط كبير، ونوع الجلسة تحته أخف —
     عشان العنوان مايتكسرش عند الشرطة على الموبايل. */
  function titleHtml(name) {
    var parts = String(name || "").split(/\s+[—–-]\s+/);
    if (parts.length < 2) return esc(parts[0] || "");
    return '<span class="s2-title-main">' + esc(parts[0]) + '</span> ' +
      '<span class="s2-title-sub">' + esc(parts.slice(1).join(" — ")) + '</span>';
  }

  function covers(s) {
    return Boolean(s && s.id) && EXCLUDED.indexOf(String(s.id)) < 0;
  }

  function markup(s, h) {
    document.body.classList.add("s2-page");

    var folder = h.folder;
    var esc_ = h.escapePlaceHtml || esc;
    var files = (s.photoFiles && s.photoFiles.length) ? s.photoFiles.slice() : (h.availablePhotos || []).slice();
    if (!files.length) files = ["cover.webp"];

    /* غلاف مختار بالعين لجلسات معيّنة، وإلا أول صورة في الجلسة (اللي هي غلافها في كل الموقع). */
    var HERO_PICK = { "flamingo-adel": "35.webp", "loaloa-hotel": "IMG_0295.webp", "rehana": "03.webp" };
    /* كادر الغلاف على الشاشات العريضة: الافتراضي 50% 24% بيقص وش العروسة في لورا،
       فبنرفع الكادر شوية للجلسة دي بس. الموبايل زي ما هو. */
    var HERO_POS = { "laura": "50% 42%" };
    var heroPos = HERO_POS[s.id] ? ' style="--s2-hero-pos:' + HERO_POS[s.id] + '"' : '';
    var heroFile = (HERO_PICK[s.id] && files.indexOf(HERO_PICK[s.id]) >= 0) ? HERO_PICK[s.id] : files[0];
    var galleryFiles = files.filter(function (file) { return file !== heroFile; });
    /* بلاسهولدر الغلاف مكتوب في الـHTML نفسه (data URI) مش مستني أي ملف:
       أول صورة بيشوفها الزائر لازم تبان فورًا حتى على شبكة بطيئة. */

    /* AVIF أول (أخف بـ٣٠–٤٠٪ من WebP) وWebP بديل للمتصفحات القديمة.
       بنستخدمه بس للصور اللي ليها نسخة AVIF فعلًا في image-avif.js. */
    var avifSrc = function (u, phoneVw, deskVw) {
      var map = window.IMAGE_AVIF || {};
      var hit = map[u];
      if (!hit) { try { hit = map[decodeURIComponent(u)]; } catch (e) {} }
      if (!hit) { hit = map[encodeURI(u)]; }
      if (!hit || !hit.length) return "";
      var enc = function (x) { var v = x; try { v = decodeURIComponent(x); } catch (e) {} return encodeURI(v).replace(/#/g, "%23"); };
      var base = enc(u).replace(/\.webp$/i, "");
      var set = hit.map(function (w) { return base + "." + w + ".avif " + w + "w"; }).join(", ");
      return '<source type="image/avif" srcset="' + set + '" sizes="(max-width:720px) ' + phoneVw + 'vw, ' + deskVw + 'vw">';
    };
    var lqipBg = function (u) {
      var map = window.IMAGE_LQIP || {};
      var ph = map[u];
      if (ph) return ' style="background-image:url(\'' + ph + '\');background-size:cover;background-position:center" onerror="var p=this.parentNode;p.style.backgroundImage=this.style.backgroundImage;p.style.backgroundSize=this.style.backgroundSize;p.style.backgroundPosition=this.style.backgroundPosition;this.remove()"';
      /* مفيش نسخة مموّهة؟ على الأقل لون الصورة نفسها، عشان المربع ما يبقاش أبيض. */
      var color = (window.IMAGE_COLORS || {})[u];
      return color ? ' style="background-color:' + color + '"' : '';
    };


    var src = function (file) { return "/images/sessions/" + folder + "/" + file; };
    var alt = function (file, index) {
      var written = (s.photoAlts && s.photoAlts[file]) || "";
      if (written) return written;
      return s.name + " — جلسة تصوير " + (h.sessionPhotographer(s) || "") + " — صورة " + (index + 1);
    };

    var who = h.publicCopy(h.sessionPhotographer(s));
    var place = h.place || h.getSessionPlace(s) || {};
    var placeName = h.publicCopy(h.placeDisplayName(place.name || s.name));
    var placeId = s.placeId || place.id || "";
    var placeArea = h.publicAddress ? h.publicAddress(place.area || s.area || "") : (place.area || s.area || "");
    var placeIntro = h.placeIntroFor ? h.placeIntroFor(placeId) : "";
    var directions = s.map || place.map || "";
    /* رقم واحد للصور في المكانين: العدد اللي العارض بيعرضه فعلًا (الغلاف مش بيتكرر جوه المعرض). */
    var photoCount = galleryFiles.length;
    /* الباقات: بيانات الجلسة الأول (مصفوفة كاملة)، وبعدها باقات المكان.
       h.packages ممكن يكون كائن ملخص (اسم -> دقايق) مش مصفوفة، فما ينفعش يتحسب جاهز. */
    var pkgs = (Array.isArray(h.packages) && h.packages.length) ? h.packages
      : ((s.packages && s.packages.length) ? s.packages
      : (Array.isArray(place.packages) ? place.packages : []));
    var bookingOn = pkgs.length > 0;
    var sessionId = esc_(s.id);
    var bookAttrs = bookingOn
      ? ' data-book-session="' + sessionId + '"'
      : ' data-book-session="' + sessionId + '" data-book-plan="agree"';
    var ctaLabel = bookingOn ? "احجز ميعادك" : "اتفق مع المصور";
    /* المناسبة: تعديل اللوحة (s.occasion) بيغلب مناسبات المكان من الكود، ولو مفيش ما يظهرش شيب. */
    var occData = (window.AMAKEN_DATA && window.AMAKEN_DATA.placeOccasions) || {};
    var occList = (s && s.occasion) ? [s.occasion] : (Array.isArray(occData[placeId]) ? occData[placeId] : []);
    var occChip = occList.length
      ? '<span class="s2-dot" aria-hidden="true"></span><span class="s2-occ">مناسب لـ ' + esc_(occList[0]) + '</span>'
      : "";
    var lowest = bookingOn ? String(pkgs.reduce(function (min, pk) {
      var price = Number(String(pk.price || "").replace(/[^\d.]/g, ""));
      return price && (!min || price < min) ? price : min;
    }, 0) || pkgs[0].price) : "";

    /* ── الغلاف ───────────────────────────────────────────────────────── */
    /* «جلسة الشهر»: الشارة بتظهر بس للجلسة المختارة، والقايمة في سطر واحد. */
    var MONTH_PICK = "mosheer-4";
    var monthPick = String(s.id) === MONTH_PICK;
    var hero = '<section class="s2-hero">' +
      '<picture>' + avifSrc(src(heroFile), 100, 100) + '<img class="s2-hero-img" src="' + src(heroFile) + '"' + heroPos + '' + lqipBg(src(heroFile)) + h.respAttrs(src(heroFile), 100, 100) + h.fullAttr(src(heroFile)) +
      ' alt="' + esc_(alt(heroFile, 0)) + '" loading="eager" fetchpriority="high" decoding="async"></picture>' +
      '<span class="s2-hero-scrim" aria-hidden="true"></span>' +
      '<div class="s2-hero-inner">' +
        '<p class="s2-kicker">أماكن · جلسة تصوير</p>' +
        '<h1 class="s2-title">' + titleHtml(h.publicCopy(s.name)) + '</h1>' +
        '<p class="s2-hero-meta">' +
          (monthPick ? '<span class="s2-pick">مختارة</span><span class="s2-dot" aria-hidden="true"></span>' : "") +
          '<span class="s2-hero-who">تصوير ' + esc_(who) + '</span>' +
          '<span class="s2-dot" aria-hidden="true"></span>' +
          '<span>' + photoCount + ' صورة</span>' +
          occChip +
        '</p>' +
        '<button type="button" class="s2-hero-view" data-open-gallery aria-label="افتح صور الجلسة">شوف الجلسة</button>' +
      '</div>' +
    '</section>';

    /* ── الصور ────────────────────────────────────────────────────────── */
    var figure = function (file, index) {
      var full = src(file);
      /* شكل الصورة الحقيقي من ملفها (window.IMAGE_SHAPE)، مش من اسم الملف:
         العرضية بتاخد الصف كله، والطولية بتقف اتنين في الصف. */
      var shape = (window.IMAGE_SHAPE && window.IMAGE_SHAPE[full]) || "portrait";
      return '<figure class="ph-' + shape + '"><picture>' + avifSrc(full, 48, 20) + '<img src="' + full + '"' + lqipBg(full) + h.respAttrs(full, 48, 20) + h.fullAttr(full) +
        ' alt="' + esc_(alt(file, index + 1)) + '" loading="' + (index < 4 ? "eager" : "lazy") + '" decoding="async"' +
        (index < 2 ? ' fetchpriority="low"' : "") + '></picture><span class="photo-placeholder">A</span></figure>';
    };
    /* حكاية الجلسة في سطرين: المناسبة والمكان واللون العام — من بيانات الجلسة
       ومن قياس إضاءة صورها نفسها. مفيش سعر ولا وعد. */
    var storyData = (window.SESSION_STORY || {})[sessionId] || null;
    var storyHtml = storyData && storyData.text
      ? '<p class="s2-story">' + esc_(storyData.text) + '</p>'
      : "";
    var gallery = '<div class="s2-gallery gallery">' + galleryFiles.map(figure).join("") + '</div>';

    /* ── كارت الباقة والحجز ───────────────────────────────────────────── */
    var featuresOf = function (pk) {
      return (pk && pk.features && pk.features.length)
        ? '<ul class="s2-feats">' + pk.features.map(function (line) { return '<li>' + CHECK + '<span>' + esc_(line) + '</span></li>'; }).join("") + '</ul>'
        : "";
    };
    var packagesHtml;
    /* سطر واحد بس (تصحيح مسعد ٢٩ ديسمبر): لو الصفحة كلها — أي باقة أو سطر إضافات — مش بتقول
       رقم واضح للفرد الإضافي، نكتب السطر ده مرة واحدة تحت كل باقة. لو الرقم موجود (بورتو، ريحانة)
       ما بنكتبش أي حاجة. مفيش كلام عن الصور: الباقات أصلاً بتقول عدد صور مفتوح. */
    var pkgPersonText = pkgs.map(function (pk) {
      return [pk.name, pk.note].concat(pk.features || []).join(" ");
    }).join(" ") + " " + (s.packagesFoot || "") + " " + (place.packagesFoot || "");
    var pkgHasPerson = /فرد|أفراد|شخص|أشخاص/.test(pkgPersonText);
    /* سطر واحد جنب الباقة (طلب مسعد ٣١ ديسمبر): الباقة شاملة حجز مكان التصوير مع المصور.
       بيتساب لو الباقة نفسها بتقول إنها شاملة حجز المكان/الدخول، عشان مايتكررش. */
    var pkgMentionsPlace = /يشمل حجز|حجز (دخول )?(المكان|مكان|لوكيشن)|دخول (العروسين|المكان)|لوكيشن الفيلا/.test(pkgPersonText);
    var pkgPlaceLine = pkgMentionsPlace ? "" : '<p class="s2-pkg-place">الباقة شاملة حجز مكان التصوير مع المصور.</p>';
    var pkgFacts = function () {
      /* جلسات اتفق عليها من غير سطر الرسوم: packagesHidePersonNote في بيانات الجلسة. */
      if (s.packagesHidePersonNote) return "";
      return pkgHasPerson ? "" : '<p class="s2-pkg-fact">أي فرد إضافي بيدفع رسوم دخول المكان</p>';
    };

    if (!bookingOn) {
      packagesHtml = '<div class="s2-book-head">' +
        '<p class="s2-eyebrow">الحجز</p>' +
        '<p class="s2-pack-name s2-agree-line">السعر بالاتفاق مع المصور</p>' +
        '<p class="s2-pack-note">اختار اليوم والميعاد وابعت بياناتك، والطلب بيوصل للمصور نفسه.</p>' +
      '</div>';
    } else if (pkgs.length === 1) {
      var one = pkgs[0];
      packagesHtml = '<div class="s2-book-head">' +
        '<p class="s2-eyebrow">الباقة والسعر</p>' +
        '<p class="s2-price"><b>' + esc_(one.price) + '</b><span>جنيه</span></p>' +
        (one.name ? '<p class="s2-pack-name">' + esc_(one.name) + '</p>' : "") +
        (one.note ? '<p class="s2-pack-note">' + esc_(one.note) + '</p>' : "") +
      '</div>' + featuresOf(one) + pkgFacts() + pkgPlaceLine +
      (s.packagesFoot ? '<p class="s2-addon">' + esc_(s.packagesFoot) + '</p>' : "");
    } else {
      packagesHtml = '<div class="s2-book-head">' +
        '<p class="s2-eyebrow">الباقات والسعر</p>' +
      '</div><div class="s2-pkgs">' + pkgs.map(function (pk) {
        return '<article class="s2-pkg' + (pk.highlight ? " is-highlight" : "") + '">' +
          '<div class="s2-pkg-top"><span class="s2-pkg-name">' + esc_(pk.name) + '</span>' +
          '<span class="s2-pkg-price"><b>' + esc_(pk.price) + '</b> جنيه</span></div>' +
          (pk.note ? '<p class="s2-pkg-note">' + esc_(pk.note) + '</p>' : "") +
          featuresOf(pk) +
          pkgFacts() +
        '</article>';
      }).join("") + '</div>' + pkgPlaceLine +
      (s.packagesFoot ? '<p class="s2-addon">' + esc_(s.packagesFoot) + '</p>' : "");
    }

    /* مواعيد «أقرب فرصة» بقت بره الكارت: بتتحط تحت بلوك أحسن وقت للتصوير في app.js،
       عشان الحاجتين اللي بيقولوا «امتى أصوّر» يبقوا في بلوك واحد. */
    var slots = "";

    /* ── شرح خطوات الحجز وأسئلة سريعة (٣ جلسات بس: ريحانة، فلامنجو، بورتو) ──
       رقم واتساب الطلبات نفسه اللي في app.js (SUBMIT_WHATSAPP) — لو اتغير، يتغير هنا كمان. */
    var WA_PHONE = "201065234640";
    /* البلوك بيظهر مع أي جلسة ليها باقة (bookingOn) — مش قايمة أرقام بإيد،
       فأي جلسة جديدة بباقة بتاخده تلقائيًا. */
    var howBlock = "";
    if (bookingOn) {
      /* كل معلومة بتتقال مرة واحدة في الصفحة:
         الـ٢٤ ساعة في فورم الحجز نفسه (وقت ما الزائر بيحجز)، والعربون والدرايف هنا،
         والتأجيل في سطر واحد تحتها. الأسئلة المكررة اتشالت. */
      var steps = [
        ["اختار الميعاد", "المواعيد الفاضية ظاهرة على الصفحة وبتتحدّث أول بأول."],
        ["احجز وأكّد العربون", "الحجز بيوصل للمصور على رقمك، والعربون بيتفق عليه قبل ما الميعاد يتأكد."],
        ["استلم صورك", "بعد الجلسة بيوصلك رابط الصور، والتفاصيل والمدة مكتوبة في الباقة اللي فوق."]
      ];
      var howNote = "التأجيل أو الإلغاء بالاتفاق مع فريق المكان — اكتب طلبك في خانة الملاحظات جوه فورم الحجز.";
      var CHEV = '<svg class="s2-chev" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      howBlock = '<section class="s2-how" aria-labelledby="s2HowTitle">' +
          '<h2 class="s2-how-title" id="s2HowTitle">إزاي الحجز بيمشي؟</h2>' +
          '<ol class="s2-steps">' + steps.map(function (step, i) {
            return '<li><span class="s2-step-n" aria-hidden="true">' + (i + 1) + '</span>' +
              '<div><b>' + esc(step[0]) + '</b><p>' + esc(step[1]) + '</p></div></li>';
          }).join("") + '</ol>' +
          '<p class="s2-how-note">' + esc(howNote) + '</p>' +
        '</section>';
    }

    /* شرح الحجز جوه كارت الحجز نفسه، تحت الزرار مباشرة — عشان يظهر تحته
       في العرض الحقيقي قبل الجاليري، مش آخر الصفحة. */
    var helpSection = howBlock ? '<section class="s2-help" aria-label="إزاي الحجز بيمشي">' +
      '<button type="button" class="s2-help-toggle" id="s2HelpToggle" aria-expanded="false" aria-controls="s2HelpBody">' +
        '<span>إزاي الحجز بيمشي؟</span>' + CHEV +
      '</button>' +
      '<div class="s2-help-body" id="s2HelpBody" hidden>' + howBlock + '</div>' +
    '</section>' : "";

    var bookCard = '<aside class="s2-book" id="s2Book">' +
      packagesHtml + slots +
      '<button type="button" class="s2-cta"' + bookAttrs + '>' + ctaLabel + '</button>' +
      '<p class="s2-fine">من غير دفع على الموقع · الميعاد بيتحجز باسمك · الحجز بيوصل للمصور أو فريق المكان</p>' +
      '<p class="session-booked" id="sessionBooked" data-session="' + sessionId + '" hidden></p>' +
      helpSection +
    '</aside>';


    /* ── المكان والمصور (آخر الصفحة فوق الفوتر) ────────────────────────── */
    /* صورة كارت المكان من فولدر الجلسة نفسها — مش من فولدر مصور تاني،
       عشان مايظهرش شغل حد تحت اسم حد. */
    var placePhoto = files[1] ? src(files[1]) : "";
    var placeBlock = '<article class="s2-endcard s2-endcard-place">' +
      (placePhoto ? '<a class="s2-endcard-photo" href="/places/' + encodeURIComponent(placeId) + '/" tabindex="-1" aria-hidden="true"><picture>' + avifSrc(placePhoto, 22, 18) + '<img src="' + esc_(placePhoto) + '"' + h.respAttrs(placePhoto, 22, 18, true) + ' alt="' + esc_(placeName || '') + '" loading="lazy" decoding="async"></picture></a>' : "") +
      '<div class="s2-endcard-body">' +
        '<p class="s2-eyebrow">المكان</p>' +
        '<h2 class="s2-h2">' + esc_(placeName) + '</h2>' +
        (placeArea ? '<p class="s2-area">' + PIN + '<span>' + esc_(placeArea) + '</span></p>' : "") +
        (placeIntro ? '<p class="s2-text">' + esc_(placeIntro) + '</p>' : "") +
        '<div class="s2-links">' +
          (directions ? '<a class="s2-link" href="' + esc_(directions) + '" target="_blank" rel="noopener">الاتجاهات على خرائط جوجل' + ARROW + '</a>' : "") +
          (placeId ? '<a class="s2-link" href="/places/' + encodeURIComponent(placeId) + '/">صفحة المكان' + ARROW + '</a>' : "") +
        '</div>' +
      '</div>' +
    '</article>';

    var photographerPage = h.photographerPageFor ? h.photographerPageFor(h.sessionPhotographer(s)) : "";
    var count = h.photographerCount || 0;
    var countLine = count > 1 ? (count + " جلسات لـ" + esc_(who) + " على أماكن") : "جلسة واحدة لـ" + esc_(who) + " على أماكن";
    var whoBlock = '<article class="s2-endcard s2-endcard-who">' +
      '<div class="s2-endcard-body">' +
        '<p class="s2-eyebrow">المصور</p>' +
        '<h2 class="s2-h2">' + esc_(who) + '</h2>' +
        '<p class="s2-text s2-who-count">' + countLine + '</p>' +
        /* لينك صفحة المصور بقى في العارض بس (قرار ٣١ ديسمبر): لينك واحد للصفحة، مش اتنين. */
      '</div>' +
    '</article>';

    var endBlock = '<section class="s2-end" aria-label="المكان والمصور">' + placeBlock + whoBlock + '</section>';

    /* ── شريط الحجز الثابت على الموبايل ───────────────────────────────── */
    var barPrice = bookingOn
      ? (pkgs.length === 1
        ? '<b>' + esc_(pkgs[0].price) + '</b><span>جنيه</span>' + (pkgs[0].note ? '<i>' + esc_(pkgs[0].note) + '</i>' : "")
        : '<b>من ' + esc_(lowest) + '</b><span>جنيه</span><i>حسب الباقة</i>')
      : '<b>الحجز</b><span>بالاتفاق</span><i>اختار الميعاد وابعت بياناتك</i>';
    var bar = '<div class="s2-bar">' +
      '<div class="s2-bar-price">' + barPrice + '</div>' +
      '<button type="button" class="s2-cta s2-cta-bar"' + bookAttrs + '>' + ctaLabel + '</button>' +
    '</div>';

    var lightbox = '<div class="lightbox" id="photoLightbox" role="dialog" aria-modal="true" aria-label="عارض صور الألبوم">' +
      '<button class="lightbox-close" type="button" aria-label="إغلاق">×</button>' +
      '<span class="lightbox-counter" aria-live="polite" aria-atomic="true">1 / ' + photoCount + '</span>' +
      '<button class="lightbox-nav lightbox-prev" type="button" aria-label="الصورة السابقة">‹</button>' +
      '<img class="lightbox-image" alt="صورة من الجلسة">' +
      '<button class="lightbox-nav lightbox-next" type="button" aria-label="الصورة التالية">›</button>' +
      '<span class="lightbox-who">تصوير ' + esc_(who) + '</span>' +
      '<p class="lightbox-hint">اسحب يمينًا أو يسارًا للتنقل بين الصور</p>' +
    '</div>';

    /* «فكّرني قبل المناسبة»: حقلين وزرار، تحت كارت الحجز — مش فوق المحتوى.
       مخفي دلوقتي بقرار من الإدارة (٣١ ديسمبر) لحد ما مسعد يوافق على تجميع إيميلات
       الزوار: الكود والجدول زي ما هما، والفlag ده بيرجّعه في دقيقة. */
    var REMINDERS_ON = true;
    var reminderBlock = REMINDERS_ON ? '<section class="s2-remind" aria-label="' + (document.documentElement.lang === "en" ? "Remind me before the occasion" : "فكّرني قبل المناسبة") + '">' +
      '<div class="s2-remind-head">' +
        '<h2>فكّرني قبل المناسبة</h2>' +
        '<p>اكتب إيميلك وتاريخ مناسبك، ونبعتلك تذكير قبلها بأسبوعين.</p>' +
      '</div>' +
      '<form class="s2-remind-form" data-remind-session="' + sessionId + '">' +
        '<label class="s2-remind-field"><span>الإيميل</span><input type="email" name="email" required autocomplete="email" placeholder="name@email.com" dir="ltr"></label>' +
        '<label class="s2-remind-field"><span>' + (document.documentElement.lang === "en" ? "Event date" : "تاريخ المناسبة") + '</span><input type="date" name="date" required dir="ltr" lang="ar-EG" aria-describedby="s2RemindDateHint"><small class="s2-remind-hint" id="s2RemindDateHint">' + (document.documentElement.lang === "en" ? "Date: day / month / year" : "اكتب التاريخ: يوم / شهر / سنة") + '</small></label>' +
        '<button type="submit" class="s2-remind-btn">فكّرني</button>' +
      '</form>' +
      '<p class="s2-remind-note">الإيميل للتذكير بس، ومش بنستخدمه في أي حاجة تانية. ولو غيرت رأيك، رد على الرسالة بكلمة «إلغاء».</p>' +
      '<p class="s2-remind-msg" role="status" aria-live="polite"></p>' +
    '</section>' : "";

    /* من غير بلوك حجز مفيش عمود تاني: المحتوى بياخد العرض كله بدل ما نص الشاشة يفضل فاضي. */
    var hasBook = Boolean(bookCard && String(bookCard).trim());
    return '<div class="s2">' +
      hero +
      '<div class="s2-body' + (hasBook ? '' : ' s2-no-book') + '">' +
        '<div class="s2-main">' +
          storyHtml +
          '<div class="s2-gallery-head">' +
            '<p class="s2-eyebrow">صور من الجلسة</p>' +
            '<span class="s2-count">' + galleryFiles.length + ' صورة</span>' +
            /* سطر واحد بس لاسم المصور فوق الجاليري — الاسم مكتوب على كل صورة في التوقيع نفسه. */
            '<p class="s2-credit">' +
              (document.documentElement.lang === "en"
                ? (photographerPage
                    ? 'Photography by <a href="' + esc_(photographerPage) + '">' + esc_(who) + '</a>'
                    : 'Photography by ' + esc_(who))
                : (photographerPage
                    ? 'تصوير <a href="' + esc_(photographerPage) + '">' + esc_(who) + '</a>'
                    : 'تصوير ' + esc_(who))) +
            '</p>' +
          '</div>' +
          gallery +
          endBlock +
        '</div>' +
        bookCard +
      '</div>' +
      reminderBlock +
      bar +
      lightbox +
    '</div>';
  }

  function render(s, h) {
    var main = document.querySelector("main");
    if (!main) return false;
    main.innerHTML = markup(s, h);
    return true;
  }

  /* الأسئلة بتفتح في مكانها — مستمع واحد على مستوى الصفحة عشان يفضل شغال
     مهما الصفحة اتعاد رسمها. */
  document.addEventListener("click", function (event) {
    var helpBtn = event.target && event.target.closest ? event.target.closest(".s2-help-toggle") : null;
    if (helpBtn) {
      var openNow = helpBtn.getAttribute("aria-expanded") === "true";
      helpBtn.setAttribute("aria-expanded", openNow ? "false" : "true");
      var body = document.getElementById(helpBtn.getAttribute("aria-controls") || "s2HelpBody");
      if (body) body.hidden = openNow;
      return;
    }
    var btn = event.target && event.target.closest ? event.target.closest(".s2-q") : null;
    if (!btn) return;
    var open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", open ? "false" : "true");
    var panel = document.getElementById(btn.getAttribute("aria-controls") || "");
    if (panel) panel.hidden = open;
  });

  window.AmakenSessionV2 = { covers: covers, markup: markup, render: render, excluded: EXCLUDED };
})();
