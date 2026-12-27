/* صفحة الجلسة — التصميم الجديد (تجربة على جلسة واحدة).
 *
 * بيشتغل على الجلسات اللي في S2_SESSIONS بس، وأي جلسة تانية بتكمل على التصميم
 * القديم زي ما هو. الكود ده مستقل تمامًا: ملف CSS لوحده، وكل الكلاسات بادئتها
 * s2- عشان مفيش حاجة في الموقع تتأثر. بيستخدم نفس زرار الحجز (data-book-session)
 * ونفس عارض الصور (.gallery + #photoLightbox) ونفس شريط المواعيد (#sessionSlots)
 * اللي app.js بيعرفهم، فمسار الحجز الحقيقي ما اتغيرش.
 */
(function () {
  "use strict";

  var S2_SESSIONS = ["flamingo-adel"];

  var esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  };

  var CHECK = '<svg class="s2-check" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>';
  var PIN = '<svg class="s2-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/></svg>';
  var ARROW = '<svg class="s2-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>';


  /* اسم الجلسة بيتقسم سطرين: المكان بخط كبير، ونوع الجلسة تحته أخف —
     عشان العنوان مايتكسرش عند الشرطة على الموبايل. */
  function titleHtml(name) {
    var parts = String(name || "").split(/\s+[—–-]\s+/);
    if (parts.length < 2) return esc(parts[0] || "");
    return '<span class="s2-title-main">' + esc(parts[0]) + '</span> ' +
      '<span class="s2-title-sub">' + esc(parts.slice(1).join(" — ")) + '</span>';
  }

  function markup(s, h) {
    document.body.classList.add("s2-page");
    var folder = h.folder;
    var esc_ = h.escapePlaceHtml || esc;
    var files = (s.photoFiles && s.photoFiles.length) ? s.photoFiles.slice() : (h.availablePhotos || []).slice();
    if (!files.length) files = ["cover.webp"];

    /* الغلاف: صورة واحدة قوية. لو موجودة في الجلسة بنختارها، وإلا أول صورة. */
    var heroFile = files.indexOf("35.webp") >= 0 ? "35.webp" : files[0];
    var galleryFiles = files.filter(function (file) { return file !== heroFile; });

    var src = function (file) { return "/images/sessions/" + folder + "/" + file; };
    var alt = function (file, index) {
      var written = (s.photoAlts && s.photoAlts[file]) || "";
      if (written) return written;
      return s.name + " — جلسة تصوير " + (h.sessionPhotographer(s) || "") + " — صورة " + (index + 1);
    };

    var who = h.publicCopy(h.sessionPhotographer(s));
    var place = h.getSessionPlace(s) || {};
    var placeName = h.publicCopy(h.placeDisplayName(place.name || s.name));
    var placeId = s.placeId || place.id || "";
    var placeArea = h.publicAddress ? h.publicAddress(place.area || s.area || "") : (place.area || s.area || "");
    var placeIntro = h.placeIntroFor ? h.placeIntroFor(placeId) : "";
    var directions = s.map || place.map || "";
    var photoCount = files.length;
    var pk = (s.packages && s.packages.length) ? s.packages[0] : null;
    var sessionId = esc_(s.id);
    var bookAttrs = pk ? ' data-book-session="' + sessionId + '"' : ' data-book-session="' + sessionId + '" data-book-plan="agree"';

    /* ── الغلاف ───────────────────────────────────────────────────────── */
    var hero = '<section class="s2-hero">' +
      '<img class="s2-hero-img" src="' + src(heroFile) + '"' + h.respAttrs(src(heroFile), 100, 100) + h.fullAttr(src(heroFile)) +
      ' alt="' + esc_(alt(heroFile, 0)) + '" loading="eager" fetchpriority="high" decoding="async">' +
      '<span class="s2-hero-scrim" aria-hidden="true"></span>' +
      '<div class="s2-hero-inner">' +
        '<p class="s2-kicker">أماكن · جلسة تصوير</p>' +
        '<h1 class="s2-title">' + titleHtml(h.publicCopy(s.name)) + '</h1>' +
        '<p class="s2-hero-meta">' +
          '<span class="s2-hero-who">تصوير ' + esc_(who) + '</span>' +
          '<span class="s2-dot" aria-hidden="true"></span>' +
          '<span>' + photoCount + ' صورة</span>' +
        '</p>' +
      '</div>' +
      '<span class="s2-hero-fade" aria-hidden="true"></span>' +
    '</section>';

    /* ── الصور ────────────────────────────────────────────────────────── */
    var figure = function (file, index) {
      var full = src(file);
      return '<figure><img src="' + full + '"' + h.respAttrs(full, 48, 20) + h.fullAttr(full) +
        ' alt="' + esc_(alt(file, index + 1)) + '" loading="' + (index < 4 ? "eager" : "lazy") + '" decoding="async"' +
        (index < 2 ? ' fetchpriority="low"' : "") + '><span class="photo-placeholder">A</span></figure>';
    };
    var gallery = '<div class="s2-gallery gallery">' + galleryFiles.map(figure).join("") + '</div>';

    /* ── المكان والمصور ───────────────────────────────────────────────── */
    var placeBlock = '<section class="s2-block s2-place">' +
      '<p class="s2-eyebrow">المكان</p>' +
      '<h2 class="s2-h2">' + esc_(placeName) + '</h2>' +
      (placeArea ? '<p class="s2-area">' + PIN + '<span>' + esc_(placeArea) + '</span></p>' : "") +
      (placeIntro ? '<p class="s2-text">' + esc_(placeIntro) + '</p>' : "") +
      '<div class="s2-links">' +
        (directions ? '<a class="s2-link" href="' + esc_(directions) + '" target="_blank" rel="noopener">الاتجاهات على خرائط جوجل' + ARROW + '</a>' : "") +
        (placeId ? '<a class="s2-link" href="/places/' + encodeURIComponent(placeId) + '/">صفحة المكان' + ARROW + '</a>' : "") +
      '</div>' +
    '</section>';

    var photographerPage = h.photographerPageFor ? h.photographerPageFor(h.sessionPhotographer(s)) : "";
    var whoBlock = '<section class="s2-block s2-who">' +
      '<p class="s2-eyebrow">المصور</p>' +
      '<h2 class="s2-h2">' + esc_(who) + '</h2>' +
      (photographerPage ? '<div class="s2-links"><a class="s2-link" href="' + esc_(photographerPage) + '">كل جلسات ' + esc_(who) + ARROW + '</a></div>' : "") +
    '</section>';

    /* ── الباقة والحجز ────────────────────────────────────────────────── */
    var features = (pk && pk.features && pk.features.length)
      ? '<ul class="s2-feats">' + pk.features.map(function (line) { return '<li>' + CHECK + '<span>' + esc_(line) + '</span></li>'; }).join("") + '</ul>'
      : "";
    var slots = pk ? '<div class="s2-slots" id="sessionSlots" data-session="' + sessionId + '" hidden>' +
        '<p class="s2-slots-title">أقرب مواعيد فاضية</p>' +
        '<div class="slot-chips" id="sessionSlotChips"><p class="muted">بنجيب المواعيد…</p></div>' +
      '</div>' : "";
    var bookCard = '<aside class="s2-book" id="s2Book">' +
      '<div class="s2-book-head">' +
        '<p class="s2-eyebrow">' + (pk ? "الباقة والسعر" : "الحجز") + '</p>' +
        (pk ? '<p class="s2-price"><b>' + esc_(pk.price) + '</b><span>جنيه</span></p>' : "") +
        (pk && pk.name ? '<p class="s2-pack-name">' + esc_(pk.name) + '</p>' : "") +
        (pk && pk.note ? '<p class="s2-pack-note">' + esc_(pk.note) + '</p>' : "") +
      '</div>' +
      features +
      (pk && s.packagesFoot ? '<p class="s2-addon">' + esc_(s.packagesFoot) + '</p>' : "") +
      slots +
      '<button type="button" class="s2-cta"' + bookAttrs + '>' + (pk ? "احجز ميعادك" : "اتفق مع المصور") + '</button>' +
      '<p class="s2-fine">الميعاد بيتحجز باسمك لحد ما يتأكد، والطلب بيوصل على واتساب ' + esc_(who) + '.</p>' +
      '<p class="session-booked" id="sessionBooked" data-session="' + sessionId + '" hidden></p>' +
    '</aside>';

    /* ── شريط الحجز الثابت على الموبايل ───────────────────────────────── */
    var bar = '<div class="s2-bar">' +
      '<div class="s2-bar-price">' +
        (pk ? '<b>' + esc_(pk.price) + '</b><span>جنيه</span>' : '<b>الحجز</b>') +
        (pk && pk.note ? '<i>' + esc_(pk.note) + '</i>' : "") +
      '</div>' +
      '<button type="button" class="s2-cta s2-cta-bar"' + bookAttrs + '>' + (pk ? "احجز ميعادك" : "اتفق مع المصور") + '</button>' +
    '</div>';

    var lightbox = '<div class="lightbox" id="photoLightbox" role="dialog" aria-modal="true" aria-label="عارض صور الألبوم">' +
      '<button class="lightbox-close" type="button" aria-label="إغلاق">×</button>' +
      '<button class="lightbox-nav lightbox-prev" type="button" aria-label="الصورة السابقة">‹</button>' +
      '<img class="lightbox-image" alt="">' +
      '<button class="lightbox-nav lightbox-next" type="button" aria-label="الصورة التالية">›</button>' +
      '<p class="lightbox-hint">اسحب يمينًا أو يسارًا للتنقل بين الصور</p>' +
    '</div>';

    return '<div class="s2">' +
      hero +
      '<div class="s2-body">' +
        '<div class="s2-main">' +
          '<div class="s2-gallery-head">' +
            '<p class="s2-eyebrow">صور من الجلسة</p>' +
            '<span class="s2-count">' + photoCount + ' صورة</span>' +
          '</div>' +
          gallery +
          placeBlock +
          whoBlock +
        '</div>' +
        bookCard +
      '</div>' +
      bar +
      lightbox +
    '</div>';
  }

  function render(s, h) {
    document.body.classList.add("s2-page");
    var main = document.querySelector("main");
    if (!main) return false;
    main.innerHTML = markup(s, h);
    return true;
  }

  window.AmakenSessionV2 = { sessions: S2_SESSIONS, markup: markup, render: render };
})();
