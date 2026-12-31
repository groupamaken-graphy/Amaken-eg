(function () {
  var list = window.__SHOTS || [];
  var box = document.getElementById('shotsLightbox');
  if (!box) return;
  var img = box.querySelector('.lb-img'), cap = box.querySelector('.lb-cap'), go = box.querySelector('.lb-go');
  var last = null;
  function open(i) {
    var s = list[i]; if (!s) return;
    img.src = s.img + '-960.webp';
    img.alt = s.alt;
    cap.textContent = (s.sessionName ? s.sessionName + ' · ' : '') + s.place + ' · ' + s.photographer;
    go.href = '/sessions/' + s.session + '/';
    var en = s.lang === 'en';
    go.textContent = en ? 'View session' : 'شوف الجلسة';
    box.querySelector('.lb-close').textContent = en ? 'Close' : 'إغلاق';
    box.setAttribute('dir', en ? 'ltr' : 'rtl');
    box.setAttribute('lang', en ? 'en' : 'ar');
    box.classList.add('open');
    last = i;
    box.querySelector('.lb-close').focus();
    document.documentElement.style.overflow = 'hidden';
  }
  function close() {
    box.classList.remove('open'); img.removeAttribute('src');
    document.documentElement.style.overflow = '';
    if (last !== null) { var b = document.querySelector('.shot-btn[data-i="' + last + '"]'); if (b) b.focus(); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.shot-btn');
    if (b) {
      var i = b.getAttribute('data-i'), k = b.getAttribute('data-k');
      if (k !== null) { open(list.length - (window.__KAREM_COUNT || 0) + Number(k)); return; }
      open(i === 'week' ? 0 : Number(i) + 1); return;
    }
    if (e.target.closest && (e.target.closest('.lb-close') || e.target === box)) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('open')) close(); });
})();
