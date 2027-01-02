/* نسخة تجريبية للرئيسية (/home-v2/):
   - بحث فوري في الهيدر على المكان والمنطقة والعنوان والمدينة والمحافظة والمرادفات،
     بيستخدم نفس محرّك البحث العربي بتاع الموقع (amaken-search.js).
   - الصفحة كلها بتتبني من نفس بيانات الموقع (amaken-data.js) — مفيش بيانات مكتوبة بالإيد.
   الملف مستقل: مابيلمسش app.js ولا أي صفحة تانية. */
(function () {
  "use strict";

  var D = window.AMAKEN_DATA || {};
  var SR = window.AMAKEN_SEARCH;
  var HIDDEN = { "panorama-place": 1, "el-makan": 1, "hawa-palace": 1, "salahdin-citadel": 1, "al-azhar-park-place": 1 };

  var AR = "٠١٢٣٤٥٦٧٨٩";
  function toAr(v) { return String(v == null ? "" : v).replace(/\d/g, function (d) { return AR[+d]; }); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(u) { try { return encodeURI(u); } catch (e) { return u; } }
  function $(sel, root) { return (root || document).querySelector(sel); }

  var PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"></path><circle cx="12" cy="10" r="2.4"></circle></svg>';

  /* ─────────── البيانات ─────────── */

  var places = (D.placeDirectory || []).filter(function (p) { return p && p.published !== false && !HIDDEN[p.id]; });
  var placeById = {};
  places.forEach(function (p) { placeById[p.id] = p; });

  var sessions = (D.sessions || []).filter(function (s) {
    return s && s.published !== false && !HIDDEN[s.placeId] && placeById[s.placeId];
  });
  var sessionById = {};
  sessions.forEach(function (s) { sessionById[s.id] = s; });

  var geo = D.placeGeo || {};
  var aliases = D.placeSearchAliases || {};
  var occasions = D.placeOccasions || {};
  var V2 = D.V2 || {};

  function folderOf(s) { return s.imageFolder || s.id; }

  /* غلاف الجلسة: نفس أولويات الموقع (غلاف v2 المختار للجودة، وبعده أول صورة). */
  function covers(s) {
    var a = V2[s.id] || {}, b = V2[s.placeId] || {};
    var list = [a.card, a.cover, b.card, b.cover];
    var first = (s.photoFiles || [])[0];
    if (first) list.push("/images/sessions/" + folderOf(s) + "/" + first);
    list.push("/images/sessions/" + folderOf(s) + "/01.webp");
    var out = [];
    list.forEach(function (u) { if (u && out.indexOf(u) < 0) out.push(u); });
    return out;
  }

  function srcsetFor(u) {
    if (!/\.webp$/i.test(u)) return "";
    var b = u.replace(/\.webp$/i, "");
    return enc(b + ".480.webp") + " 480w, " + enc(b + ".960.webp") + " 960w, " + enc(u) + " 1600w";
  }

  function photoTag(urls, alt, sizes, eager) {
    var first = urls[0] || "";
    if (!first) return "";
    var ss = srcsetFor(first);
    var fb = urls.slice(1).map(enc).join("|");
    return '<img src="' + esc(enc(first)) + '"' + (ss ? ' srcset="' + ss + '" sizes="' + sizes + '"' : "") +
      ' alt="' + esc(alt) + '" loading="' + (eager ? "eager" : "lazy") + '"' + (eager ? ' fetchpriority="high"' : "") +
      ' decoding="async" data-fb="' + esc(fb) + '">';
  }

  /* لو صورة الغلاف مش موجودة، بنجرّب البديل اللي بعدها بدل ما الكارت يبان مكسور. */
  document.addEventListener("error", function (e) {
    var img = e.target;
    if (!img || img.tagName !== "IMG") return;
    var fb = img.getAttribute("data-fb");
    if (fb) {
      var list = fb.split("|").filter(Boolean);
      var next = list.shift();
      img.setAttribute("data-fb", list.join("|"));
      img.removeAttribute("srcset");
      img.setAttribute("sizes", "");
      img.src = next;
      return;
    }
    img.style.visibility = "hidden";
  }, true);

  function shortArea(area) {
    var s = String(area || "").replace(/\p{Nd}+/gu, "").replace(/\s{2,}/g, " ").trim();
    var parts = s.split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean);
    var out = parts.slice(0, 2).join("، ");
    if (!out) out = s;
    if (out.length > 44) out = out.slice(0, 42).replace(/[\s،.\-–]+$/, "") + "…";
    return out;
  }

  function placeValues(id) {
    var p = placeById[id] || {};
    var g = geo[id] || {};
    return [p.name, p.area, p.description, p.category, p.kind, g.city, g.gov]
      .concat(aliases[id] || [], occasions[id] || [])
      .filter(Boolean);
  }

  var index = sessions.map(function (s) {
    var p = placeById[s.placeId] || {};
    return {
      s: s,
      p: p,
      values: placeValues(s.placeId).concat([s.name, s.photographer, s.area, s.category, s.kind]).filter(Boolean)
    };
  });

  /* ─────────── البحث ─────────── */

  function search(q) {
    if (!SR || !q) return [];
    var scored = [];
    index.forEach(function (item) {
      if (!SR.matchesSearch(q, item.values)) return;
      var nq = SR.normalize(q);
      var name = SR.normalize(item.p.name || "");
      var score = name.indexOf(nq) === 0 ? 0 : (name.indexOf(nq) > -1 ? 1 : 2);
      scored.push({ item: item, score: score, len: name.length });
    });
    scored.sort(function (a, b) { return a.score - b.score || a.len - b.len; });
    return scored;
  }

  function countLabel(n) {
    if (n === 1) return "نتيجة واحدة";
    if (n === 2) return "نتيجتين";
    if (n >= 3 && n <= 10) return toAr(n) + " نتايج";
    return toAr(n) + " نتيجة";
  }

  function resultRow(r, i) {
    var s = r.item.s, p = r.item.p;
    var title = (s.name && s.name !== p.name) ? s.name : p.name;
    var area = shortArea(p.area);
    /* لو اسم الجلسة هو نفسه اسم المكان، ما نكررش الاسم: السطر التاني يبقى المنطقة. */
    var sameName = title === p.name;
    var line2 = sameName ? area : (p.name || "");
    var line3 = sameName ? (s.photographer || "") : [s.photographer || "", area].filter(Boolean).join(" · ");
    return '<a class="hv2-res" id="hv2Res' + i + '" role="option" aria-selected="false" href="/sessions/' + esc(enc(s.id)) + '/">' +
      '<span class="hv2-res-thumb">' + photoTag(covers(s), "صورة من جلسة في " + (p.name || ""), "72px") + '</span>' +
      '<span class="hv2-res-body">' +
      '<span class="hv2-res-title">' + esc(title) + '</span>' +
      (line2 ? '<span class="hv2-res-place">' + PIN + esc(line2) + '</span>' : "") +
      (line3 ? '<span class="hv2-res-sub">' + esc(line3) + '</span>' : "") +
      '</span></a>';
  }

  function emptyState() {
    return '<div class="hv2-empty">' +
      '<b>المكان ده مش عندنا لسه.</b>' +
      '<p>لو المكان موجود وعايزه يظهر على أماكن، ابعتلنا بياناته ونراجعها قبل النشر.</p>' +
      '<div class="hv2-empty-actions">' +
      '<a href="/add-place/">أضف مكان</a>' +
      '<button type="button" data-clear>امسح البحث</button>' +
      '</div></div>';
  }

  var bar = $("#hv2Bar"), panel = $("#hv2Panel"), form = $("#hv2SearchForm"),
    input = $("#hv2SearchInput"), clearBtn = $("#hv2SearchClear"),
    menuBtn = $("#hv2MenuBtn"), menu = $("#hv2Menu");

  var results = [], activeIndex = -1;

  function openPanel() { panel.hidden = false; input.setAttribute("aria-expanded", "true"); }
  function closePanel() {
    panel.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
  }

  function render() {
    var q = input.value.trim();
    clearBtn.hidden = !q;
    if (!q) { closePanel(); results = []; return; }
    results = search(q);
    if (!results.length) {
      panel.innerHTML = emptyState();
    } else {
      var shown = results.slice(0, 12);
      panel.innerHTML =
        '<div class="hv2-panel-head"><b>' + countLabel(results.length) + '</b><span>«' + esc(q) + '»</span></div>' +
        shown.map(resultRow).join("") +
        (results.length > shown.length ? '<p class="hv2-more">فيه نتايج أكتر — كمّل كلمة البحث.</p>' : "");
    }
    openPanel();
    activeIndex = -1;
  }

  function highlight(next) {
    var rows = panel.querySelectorAll(".hv2-res");
    if (!rows.length) return;
    if (activeIndex > -1 && rows[activeIndex]) {
      rows[activeIndex].classList.remove("is-active");
      rows[activeIndex].setAttribute("aria-selected", "false");
    }
    activeIndex = (next + rows.length) % rows.length;
    rows[activeIndex].classList.add("is-active");
    rows[activeIndex].setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", rows[activeIndex].id);
    rows[activeIndex].scrollIntoView({ block: "nearest" });
  }

  function goFirst() {
    if (activeIndex > -1 && results[activeIndex]) { location.href = "/sessions/" + enc(results[activeIndex].item.s.id) + "/"; return; }
    if (results[0]) location.href = "/sessions/" + enc(results[0].item.s.id) + "/";
  }

  if (input) {
    input.addEventListener("input", render);
    input.addEventListener("focus", function () { if (input.value.trim()) render(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); highlight(activeIndex + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); highlight(activeIndex - 1); }
      else if (e.key === "Enter") { e.preventDefault(); goFirst(); }
      else if (e.key === "Escape") { closePanel(); input.blur(); }
    });
  }
  if (form) form.addEventListener("submit", function (e) { e.preventDefault(); goFirst(); });
  if (clearBtn) clearBtn.addEventListener("click", function () {
    input.value = "";
    render();
    input.focus();
  });
  if (panel) panel.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-clear]") : null;
    if (t) { input.value = ""; render(); input.focus(); }
  });

  if (menuBtn && menu) {
    menuBtn.addEventListener("click", function () {
      var open = menuBtn.getAttribute("aria-expanded") === "true";
      menuBtn.setAttribute("aria-expanded", open ? "false" : "true");
      menu.hidden = open;
      if (!open) closePanel();
    });
  }

  document.addEventListener("click", function (e) {
    if (bar && !bar.contains(e.target)) { closePanel(); if (menu && menuBtn) { menu.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); } }
  });

  window.addEventListener("scroll", function () {
    if (!bar) return;
    bar.classList.toggle("is-scrolled", window.scrollY > 8);
  }, { passive: true });

  var chips = $("#hv2Chips");
  if (chips) chips.addEventListener("click", function (e) {
    var chip = e.target.closest ? e.target.closest(".hv2-chip") : null;
    if (!chip) return;
    input.value = chip.getAttribute("data-q") || chip.textContent.trim();
    render();
    input.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* ─────────── الأقسام ─────────── */

  function renderBand() {
    var track = $("#hv2Band");
    if (!track) return;
    var picks = [], usedPlace = {};
    sessions.slice().sort(function (a, b) {
      return (V2[b.id] ? 1 : 0) - (V2[a.id] ? 1 : 0);
    }).forEach(function (s) {
      if (picks.length >= 8 || usedPlace[s.placeId]) return;
      usedPlace[s.placeId] = 1;
      picks.push(s);
    });
    track.innerHTML = picks.map(function (s, i) {
      var p = placeById[s.placeId] || {};
      return '<a class="hv2-band-card" href="/sessions/' + esc(enc(s.id)) + '/">' +
        photoTag(covers(s), (p.name || "") + " — " + (s.photographer || ""), "(max-width:820px) 58vw, 24vw", i === 0) +
        '<span class="hv2-band-copy"><span class="hv2-band-place">' + PIN + esc(p.name || "") + '</span>' +
        '<span class="hv2-band-by">' + esc(s.photographer || "") + '</span></span></a>';
    }).join("");
  }

  function renderPlaces() {
    var grid = $("#hv2Places");
    if (!grid) return;
    grid.innerHTML = places.map(function (p) {
      var linked = sessions.filter(function (s) { return s.placeId === p.id; });
      var withCover = linked.filter(function (s) { return covers(s).length; });
      var rep = withCover.find(function (s) { return V2[s.id]; }) || withCover[0] || linked[0];
      if (!rep) return "";
      var n = linked.length;
      return '<a class="hv2-place" href="/places/' + esc(enc(p.id)) + '/">' +
        '<span class="hv2-place-media">' + photoTag(covers(rep), "مكان تصوير " + (p.name || ""), "(max-width:700px) 46vw, (max-width:1080px) 31vw, 23vw") + '</span>' +
        '<span class="hv2-place-body">' +
        '<span class="hv2-place-name">' + esc(p.name || "") + '</span>' +
        '<span class="hv2-place-area">' + PIN + esc(shortArea(p.area)) + '</span>' +
        (n > 1 ? '<span class="hv2-place-count">' + toAr(n) + ' جلسات</span>' : '') +
        '</span></a>';
    }).join("");
  }

  function renderSessions() {
    var rail = $("#hv2Sessions");
    if (!rail) return;
    /* مكان مختلف في كل كارت الأول، والجلسات اللي فيها حجز قبل غيرها، وبعدين نكمّل بالباقي. */
    var ordered = sessions.slice().sort(function (a, b) {
      return ((b.packages || []).length > 0 ? 1 : 0) - ((a.packages || []).length > 0 ? 1 : 0);
    });
    var picks = [], seen = {};
    ordered.forEach(function (s) {
      if (seen[s.placeId]) return;
      seen[s.placeId] = 1;
      picks.push(s);
    });
    ordered.forEach(function (s) { if (picks.length < 16 && picks.indexOf(s) < 0) picks.push(s); });
    rail.innerHTML = picks.slice(0, 16).map(function (s) {
      var p = placeById[s.placeId] || {};
      var title = (s.name && s.name !== p.name) ? s.name : p.name;
      return '<a class="hv2-session" href="/sessions/' + esc(enc(s.id)) + '/">' +
        '<span class="hv2-session-media">' + photoTag(covers(s), "جلسة " + (title || ""), "(max-width:820px) 56vw, 225px") + '</span>' +
        '<span class="hv2-session-name">' + esc(title || "") + '</span>' +
        '<span class="hv2-session-by">' + esc(s.photographer || "") + '</span></a>';
    }).join("");
  }

  function renderStats() {
    var box = $("#hv2Stats");
    if (!box) return;
    var photographers = {};
    sessions.forEach(function (s) { if (s.photographer) photographers[s.photographer] = 1; });
    var rows = [
      [places.length, "مكان تصوير"],
      [sessions.length, "جلسة مصوّرة"],
      [Object.keys(photographers).length, "مصور وفريق"]
    ];
    box.innerHTML = rows.map(function (r) {
      return '<div class="hv2-stat"><b>' + toAr(r[0]) + '</b><span>' + r[1] + '</span></div>';
    }).join("") + '<span class="hv2-stats-line">الصور كلها من جلسات حقيقية على الأماكن، ومصورين بيصوّروا هناك فعلًا.</span>';
  }

  /* ─────────── أقرب مواعيد فاضية ─────────── */

  function clockLabel(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
    if (!m) return String(t || "");
    var h = +m[1], suffix = h < 12 ? "صباحًا" : (h < 14 ? "ظهرًا" : (h < 17 ? "عصرًا" : "مساءً"));
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return toAr(h12) + ":" + toAr(m[2]) + " " + suffix;
  }
  var FMT_WD = null, FMT_DM = null;
  try {
    FMT_WD = new Intl.DateTimeFormat("ar-EG", { weekday: "long", timeZone: "Africa/Cairo" });
    FMT_DM = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", timeZone: "Africa/Cairo" });
  } catch (e) { /* متصفح قديم: بنرجع لتاريخ ISO */ }
  function dateParts(dateStr) {
    var d = new Date(dateStr + "T12:00:00");
    if (!FMT_WD || isNaN(d.getTime())) return { day: "", date: String(dateStr || "") };
    return { day: FMT_WD.format(d), date: FMT_DM.format(d) };
  }

  function renderSlots() {
    var track = $("#hv2Slots");
    if (!track) return;
    var bookable = sessions.filter(function (s) { return (s.packages || []).length > 0; }).map(function (s) { return s.id; });
    if (!bookable.length) { track.innerHTML = '<p class="hv2-note">مفيش مواعيد فاضية معلنة دلوقتي.</p>'; return; }

    var byTime = function (a, b) { return (a.date + " " + String(a.time)).localeCompare(b.date + " " + String(b.time)); };
    var failed = function () { track.innerHTML = '<p class="hv2-note">مفيش مواعيد فاضية معلنة دلوقتي. شوف كل الجلسات.</p>'; };

    fetch("/api/bookings/calendar?sessions=" + encodeURIComponent(bookable.join(",")))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var items = ((data && data.items) || []).filter(function (i) { return i && i.date && i.time; }).sort(byTime);
        if (!items.length) { failed(); return; }
        var seen = {}, picks = [];
        items.forEach(function (i) {
          var s = sessionById[i.id];
          if (!s || seen[s.placeId]) return;
          seen[s.placeId] = 1;
          picks.push(i);
        });
        picks = picks.slice(0, 5);
        return Promise.all(picks.map(function (i) {
          return fetch("/api/bookings/availability?session=" + encodeURIComponent(i.id) + "&date=" + encodeURIComponent(i.date))
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (day) {
              var free = ((day && day.slots) || []).filter(function (x) { return x && x.available && x.time; }).map(function (x) { return x.time; });
              return { id: i.id, date: i.date, free: (free.length ? free : [i.time]).sort() };
            })
            .catch(function () { return { id: i.id, date: i.date, times: [i.time] }; });
        })).then(function (list) {
          /* ميعاد مختلف في كل كارت لو فيه بديل، عشان الشريط ما يبقاش نسخة مكررة. */
          var usedTime = {};
          list.forEach(function (slot) {
            var pick = slot.free.filter(function (t) { return !usedTime[t]; })[0] || slot.free[0];
            usedTime[pick] = 1;
            slot.times = [pick];
          });
          list.sort(function (a, b) { return (a.date + " " + a.times[0]).localeCompare(b.date + " " + b.times[0]); });
          var html = list.map(function (slot) {
            var s = sessionById[slot.id] || {};
            var p = placeById[s.placeId] || {};
            var dp = dateParts(slot.date);
            var ph = String(s.photographer || "").trim();
            if (ph && ph.indexOf("المصور") !== 0) ph = "المصور " + ph;
            var placeName = p.name || s.name || "";
            /* خلفية الكارت: صورة من جلسة المكان نفسه، بتظليل عشان النص يفضل واضح. */
            return '<a class="hv2-slot" href="/sessions/' + esc(enc(slot.id)) + '/#s2Book">' +
              '<span class="hv2-slot-bg" aria-hidden="true">' + photoTag(covers(s), "صورة من جلسة في " + placeName, "230px") + '</span>' +
              '<span class="hv2-slot-in">' +
                '<span class="hv2-slot-top">' +
                  '<span class="hv2-slot-day">' + esc(dp.day) + '</span>' +
                  '<b class="hv2-slot-date">' + esc(dp.date) + '</b>' +
                '</span>' +
                '<span class="hv2-slot-bot">' +
                  '<span class="hv2-slot-time">' + slot.times.map(clockLabel).map(esc).join(" · ") + '</span>' +
                  '<span class="hv2-slot-place">' + PIN + esc(placeName) + '</span>' +
                  (ph ? '<span class="hv2-slot-ph">' + esc(ph) + '</span>' : "") +
                  '<span class="hv2-slot-go">احجز الميعاد &larr;</span>' +
                '</span>' +
              '</span></a>';
          }).join("");
          track.innerHTML = html || '<p class="hv2-note">مفيش مواعيد فاضية معلنة دلوقتي. شوف كل الجلسات.</p>';
        });
      })
      .catch(failed);
  }

  function boot() {
    renderBand();
    renderPlaces();
    renderSessions();
    renderSlots();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
