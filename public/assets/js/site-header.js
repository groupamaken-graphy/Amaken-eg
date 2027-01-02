/* هيدر الموقع: قايمة تحت ☰ + بحث فوري في البار على كل الصفحات.
   بيستخدم نفس محرّك البحث العربي (amaken-search.js) ونفس بيانات الموقع (amaken-data.js). */
(function () {
  "use strict";

  var EN = String(document.documentElement.lang || "").slice(0, 2).toLowerCase() === "en";
  var T = EN ? {
    placeholder: "Search a place, area or governorate",
    search: "Search", clear: "Clear search", menu: "Menu",
    one: "1 result", many: function (n) { return n + " results"; },
    emptyTitle: "This place isn't on Amaken yet.",
    emptyBody: "If the place exists and you want it listed, send us its details and photos and we'll review them before publishing.",
    emptyCta: "Add a place", emptyClear: "Clear search", more: "More results - keep typing."
  } : {
    placeholder: "ابحث باسم المكان أو المنطقة أو المحافظة",
    search: "ابحث", clear: "امسح البحث", menu: "قائمة التنقل",
    one: "نتيجة واحدة", many: function (n) { return toAr(n) + " نتايج"; },
    emptyTitle: "المكان ده مش عندنا لسه.",
    emptyBody: "لو المكان موجود وعايزه يظهر على أماكن، ابعتلنا بياناته ونصوره ونراجعها قبل النشر.",
    emptyCta: "أضف مكان", emptyClear: "امسح البحث", more: "فيه نتايج أكتر — كمّل كلمة البحث."
  };

  var ARD = "٠١٢٣٤٥٦٧٨٩";
  function toAr(v) { return String(v == null ? "" : v).replace(/\d/g, function (d) { return ARD[+d]; }); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(u) { try { return encodeURI(u); } catch (e) { return u; } }
  function $(id) { return document.getElementById(id); }

  var PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"></path><circle cx="12" cy="10" r="2.4"></circle></svg>';

  var D = window.AMAKEN_DATA || {}, SR = window.AMAKEN_SEARCH;
  var HIDDEN = { "panorama-place": 1, "el-makan": 1, "hawa-palace": 1, "salahdin-citadel": 1, "al-azhar-park-place": 1 };
  var V2 = D.V2 || {}, geo = D.placeGeo || {}, aliases = D.placeSearchAliases || {}, occasions = D.placeOccasions || {};

  var places = (D.placeDirectory || []).filter(function (p) { return p && p.published !== false && !HIDDEN[p.id]; });
  var placeById = {};
  places.forEach(function (p) { placeById[p.id] = p; });
  var sessions = (D.sessions || []).filter(function (s) {
    return s && s.published !== false && !HIDDEN[s.placeId] && placeById[s.placeId];
  });

  function folderOf(s) { return s.imageFolder || s.id; }
  function coverOf(s) {
    var a = V2[s.id] || {}, b = V2[s.placeId] || {};
    var list = [a.card, a.cover, b.card, b.cover];
    var first = (s.photoFiles || [])[0];
    if (first) list.push("/images/sessions/" + folderOf(s) + "/" + first);
    list.push("/images/sessions/" + folderOf(s) + "/01.webp");
    for (var i = 0; i < list.length; i++) if (list[i]) return list[i];
    return "";
  }
  function shortArea(area) {
    var s = String(area || "").replace(/\p{Nd}+/gu, "").replace(/\s{2,}/g, " ").trim();
    var parts = s.split(/[،,]/).map(function (x) { return x.trim(); }).filter(Boolean);
    var out = parts.slice(0, 2).join("، ") || s;
    if (out.length > 44) out = out.slice(0, 42).replace(/[\s،.\-–]+$/, "") + "…";
    return out;
  }
  function placeValues(id) {
    var p = placeById[id] || {}, g = geo[id] || {};
    return [p.name, p.area, p.description, p.category, p.kind, g.city, g.gov]
      .concat(aliases[id] || [], occasions[id] || []).filter(Boolean);
  }

  var index = sessions.map(function (s) {
    var p = placeById[s.placeId] || {};
    return { s: s, p: p, values: placeValues(s.placeId).concat([s.name, s.photographer, s.area, s.category, s.kind]).filter(Boolean) };
  });

  function search(q) {
    if (!SR || !q) return [];
    var scored = [], nq = SR.normalize(q);
    index.forEach(function (item) {
      if (!SR.matchesSearch(q, item.values)) return;
      var name = SR.normalize(item.p.name || "");
      var score = name.indexOf(nq) === 0 ? 0 : (name.indexOf(nq) > -1 ? 1 : 2);
      scored.push({ item: item, score: score, len: name.length });
    });
    scored.sort(function (a, b) { return a.score - b.score || a.len - b.len; });
    return scored;
  }

  function countLabel(n) { return n === 1 ? T.one : T.many(n); }

  function row(r, i) {
    var s = r.item.s, p = r.item.p;
    var title = (s.name && s.name !== p.name) ? s.name : p.name;
    var area = shortArea(p.area);
    var same = title === p.name;
    var line2 = same ? area : (p.name || "");
    var line3 = same ? (s.photographer || "") : [s.photographer || "", area].filter(Boolean).join(" · ");
    var img = coverOf(s);
    return '<a class="sh-res" id="shRes' + i + '" role="option" aria-selected="false" href="/sessions/' + esc(enc(s.id)) + '/">' +
      (img ? '<span class="sh-res-thumb"><img src="' + esc(enc(img)) + '" alt="" loading="lazy" decoding="async"></span>' : "") +
      '<span class="sh-res-body"><span class="sh-res-title">' + esc(title) + '</span>' +
      (line2 ? '<span class="sh-res-place">' + PIN + esc(line2) + '</span>' : "") +
      (line3 ? '<span class="sh-res-sub">' + esc(line3) + '</span>' : "") +
      '</span></a>';
  }

  var header = $("shHeader"), form = $("shForm"), input = $("shInput"),
    clearBtn = $("shClear"), panel = $("shPanel"), menuBtn = $("shMenuBtn"), menu = $("shMenu");
  if (!input || !panel) return;

  var results = [], active = -1;

  function open() {
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
    /* اللوحة بتقعد تحت خانة البحث بالظبط، وبعرضها على الديسكتوب. */
    if (form && window.innerWidth > 820) {
      var r = form.getBoundingClientRect();
      var w = Math.min(420, Math.round(r.width));
      panel.style.width = w + "px";
      panel.style.left = Math.round(r.right - w) + "px";
      panel.style.right = "auto";
      panel.style.transform = "none";
    } else {
      panel.style.width = ""; panel.style.left = ""; panel.style.right = ""; panel.style.transform = "";
    }
  }
  function close() { panel.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; }

  function render() {
    var q = input.value.trim();
    if (clearBtn) clearBtn.hidden = !q;
    if (!q) { close(); results = []; return; }
    results = search(q);
    panel.classList.toggle("is-empty", !results.length);
    if (!results.length) {
      panel.style.width = "min(360px,92vw)";
      panel.innerHTML = '<div class="sh-empty"><b>' + esc(T.emptyTitle) + '</b><p>' + esc(T.emptyBody) + '</p>' +
        '<div class="sh-empty-actions"><a href="/add-place/">' + esc(T.emptyCta) + '</a>' +
        '<button type="button" data-shclear>' + esc(T.emptyClear) + '</button></div></div>';
    } else {
      if (form && window.innerWidth > 820) {
        var fr = form.getBoundingClientRect();
        panel.style.width = Math.min(420, Math.round(fr.width)) + "px";
      } else { panel.style.width = ""; }
      var shown = results.slice(0, 12);
      panel.innerHTML = '<div class="sh-head"><b>' + esc(countLabel(results.length)) + '</b><span>«' + esc(q) + '»</span></div>' +
        shown.map(row).join("") +
        (results.length > shown.length ? '<p class="sh-more">' + esc(T.more) + '</p>' : "");
    }
    open();
    active = -1;
  }

  function goFirst() {
    var pick = (active > -1 && results[active]) ? results[active] : results[0];
    if (pick) { location.href = "/sessions/" + enc(pick.item.s.id) + "/"; return; }
    if (input.value.trim()) location.href = "/places/";
  }

  function highlight(next) {
    var rows = panel.querySelectorAll(".sh-res");
    if (!rows.length) return;
    if (active > -1 && rows[active]) { rows[active].classList.remove("is-active"); rows[active].setAttribute("aria-selected", "false"); }
    active = (next + rows.length) % rows.length;
    rows[active].classList.add("is-active");
    rows[active].setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", rows[active].id);
    rows[active].scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("input", render);
  input.addEventListener("focus", function () { if (input.value.trim()) render(); });
  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") { e.preventDefault(); highlight(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); highlight(active - 1); }
    else if (e.key === "Enter") { e.preventDefault(); goFirst(); }
    else if (e.key === "Escape") { close(); input.blur(); }
  });
  if (form) form.addEventListener("submit", function (e) { e.preventDefault(); goFirst(); });
  if (clearBtn) clearBtn.addEventListener("click", function () { input.value = ""; render(); input.focus(); });
  panel.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-shclear]") : null;
    if (b) { input.value = ""; render(); input.focus(); }
  });

  function setMenu(openIt) {
    if (!menu || !menuBtn) return;
    menu.hidden = !openIt;
    menuBtn.setAttribute("aria-expanded", openIt ? "true" : "false");
    if (openIt) close();
  }
  if (menuBtn && menu) menuBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    setMenu(menuBtn.getAttribute("aria-expanded") !== "true");
  });

  document.addEventListener("click", function (e) {
    if (header && !header.contains(e.target)) { close(); setMenu(false); }
    else if (panel && !panel.contains(e.target) && e.target !== input) { /* القايمة بتتقفل لوحدها */ }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { close(); setMenu(false); } });

  window.addEventListener("scroll", function () {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }, { passive: true });
})();
