/* صفحة صور الجلسة: /sessions/<id>/photos/
 * صور بس على شاشة كاملة، شريط حجز تحت، ورجوع لصفحة الجلسة.
 * بتقرا من نفس بيانات الموقع (AMAKEN_DATA) ونفس قايمة الصور (photo-folders.json)،
 * وبتستخدم نفس زرار الحجز (data-book-session) اللي app.js بيعرفه. */
(function () {
  "use strict";
  var match = /^\/sessions\/([^/]+)\/photos\/?$/.exec(location.pathname);
  if (!match) return;
  var id = decodeURIComponent(match[1]);
  var main = document.querySelector("main");
  if (!main) return;

  var esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  var data = window.AMAKEN_DATA || {};
  var sessions = data.sessions || [];
  var session = null;
  for (var i = 0; i < sessions.length; i++) if (String(sessions[i].id) === id) session = sessions[i];
  if (!session) {
    main.innerHTML = '<div class="ph-empty"><a class="ph-back" href="/sessions/">كل الجلسات</a><p>الجلسة مش موجودة.</p></div>';
    return;
  }
  var folder = session.imageFolder || session.folder || id;
  var packages = session.packages || [];
  var price = packages.length ? String(packages[0].price || "") : "";
  var back = "/sessions/" + encodeURIComponent(id) + "/";

  function render(files) {
    document.body.classList.add("ph-page");
    var list = files.filter(function (f) { return /\.webp$/i.test(f) && !/\.(480|960)\.webp$/i.test(f); });
    if (!list.length) list = files.slice();
    var slides = list.map(function (file, index) {
      var src = "/images/sessions/" + folder + "/" + file;
      return '<figure class="ph-slide"><img src="' + esc(src) + '" alt="' + esc(session.name || "") + ' — صورة ' + (index + 1) + '" loading="' + (index < 2 ? "eager" : "lazy") + '" decoding="async"></figure>';
    }).join("");
    main.innerHTML =
      '<div class="ph-shell">' +
        '<header class="ph-top">' +
          '<a class="ph-back" href="' + esc(back) + '" aria-label="رجوع لصفحة الجلسة">' +
            '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>' +
            '<span>رجوع للجلسة</span>' +
          '</a>' +
          '<p class="ph-count"><b id="phIndex">1</b> / ' + list.length + '</p>' +
        '</header>' +
        '<div class="ph-track" id="phTrack" tabindex="0" aria-label="صور الجلسة">' + slides + '</div>' +
        '<button type="button" class="ph-nav ph-prev" id="phPrev" aria-label="الصورة السابقة">‹</button>' +
        '<button type="button" class="ph-nav ph-next" id="phNext" aria-label="الصورة التالية">›</button>' +
        '<div class="ph-bar">' +
          '<div class="s2-bar-price">' + (price ? '<b>' + esc(price) + '</b><span>جنيه</span><i>حسب الباقة</i>' : '<b>الحجز</b><span>بالاتفاق</span>') + '</div>' +
          '<button type="button" class="s2-cta s2-cta-bar" data-book-session="' + esc(id) + '">احجز ميعادك</button>' +
        '</div>' +
      '</div>';

    var track = document.getElementById("phTrack");
    var counter = document.getElementById("phIndex");
    var slidesEls = [].slice.call(track.querySelectorAll(".ph-slide"));
    var current = 0;
    var paint = function () {
      var index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      index = Math.max(0, Math.min(slidesEls.length - 1, index));
      if (index !== current) {
        current = index;
        if (counter) counter.textContent = String(index + 1);
      }
      var prev = document.getElementById("phPrev");
      var next = document.getElementById("phNext");
      if (prev) prev.disabled = index <= 0;
      if (next) next.disabled = index >= slidesEls.length - 1;
    };
    var go = function (delta) {
      var target = Math.max(0, Math.min(slidesEls.length - 1, current + delta));
      track.scrollTo({ left: target * track.clientWidth, behavior: "smooth" });
      current = target;
      if (counter) counter.textContent = String(target + 1);
    };
    track.addEventListener("scroll", function () { window.requestAnimationFrame(paint); }, { passive: true });
    document.getElementById("phPrev").addEventListener("click", function () { go(-1); });
    document.getElementById("phNext").addEventListener("click", function () { go(1); });
    track.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") { event.preventDefault(); go(1); }
      if (event.key === "ArrowRight") { event.preventDefault(); go(-1); }
    });
    paint();
  }

  fetch("/assets/js/photo-folders.json", { cache: "force-cache" })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (folders) {
      var files = (folders && folders[folder]) || (session.photoFiles || []);
      render(files);
    })
    .catch(function () { render(session.photoFiles || []); });
})();
