(() => {
  const form = document.getElementById('lookupForm');
  const input = document.getElementById('bookingId');
  const message = document.getElementById('message');
  const card = document.getElementById('card');
  const cancelButton = document.getElementById('cancelButton');
  const actions = document.getElementById('cardActions');
  const STATUS = {
    pending: { label: 'مبدئي — مستني تأكيد المصور', note: 'الميعاد محفوظ باسمك لحد ما المصور يأكد الحجز.' },
    confirmed: { label: 'مؤكد', note: 'الحجز مؤكد مع المصور.' },
    cancelled: { label: 'ملغي', note: 'الحجز ده اتلغى، والميعاد رجع متاح للمكان.' },
    expired: { label: 'انتهت مدة الحجز', note: 'الميعاد ده خلص وقته من غير تأكيد. ينفع تحجز ميعاد تاني من الموقع.' }
  };
  const pattern = /^bk-[a-f0-9]{24}$/;
  let current = '';

  function say(text, ok) {
    message.textContent = text || '';
    message.className = 'message' + (ok ? ' ok' : '');
  }
  function setField(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = value || '—';
  }
  const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function prettyDate(iso) {
    const parts = String(iso || '').split('-');
    if (parts.length < 3) return iso || '—';
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
    if (isNaN(date.getTime())) return iso;
    return WEEKDAYS[date.getDay()] + ' ' + date.getDate() + ' ' + MONTHS[date.getMonth()] + ' ' + date.getFullYear();
  }
  function prettyTime(value) {
    const parts = String(value || '').split(':');
    if (parts.length < 2) return String(value || '—');
    const hours = Number(parts[0]), minutes = Number(parts[1]);
    const suffix = hours < 12 ? 'صباحًا' : (hours < 14 ? 'ظهرًا' : (hours < 17 ? 'عصرًا' : 'مساءً'));
    return (hours % 12 || 12) + ':' + String(minutes).padStart(2, '0') + ' ' + suffix;
  }
  function readId() {
    const params = new URLSearchParams(location.search);
    const fromQuery = (params.get('id') || '').trim().toLowerCase();
    if (fromQuery) return fromQuery;
    const seg = (location.pathname.split('/').filter(Boolean)[1] || '').trim().toLowerCase();
    return pattern.test(seg) ? seg : '';
  }
  function remember(id) {
    const url = new URL(location.href);
    url.searchParams.set('id', id);
    history.replaceState(null, '', url.pathname + '?id=' + encodeURIComponent(id));
  }

  function render(booking) {
    const status = STATUS[booking.status] || { label: booking.status, note: '' };
    document.getElementById('cardTitle').textContent = booking.place || 'حجز تصوير';
    const chip = document.getElementById('cardStatus');
    chip.textContent = status.label;
    chip.className = 'chip ' + booking.status;
    setField('factPlace', booking.place);
    setField('factPhotographer', booking.photographer);
    setField('factDate', prettyDate(booking.date));
    setField('factTime', prettyTime(booking.time) + (booking.endTime ? ' — ' + prettyTime(booking.endTime) : ''));
    setField('factName', booking.name);
    const packageRow = document.getElementById('factPackageRow');
    if (booking.package) { packageRow.hidden = false; setField('factPackage', booking.package); }
    else { packageRow.hidden = true; }
    document.getElementById('cardNote').textContent = status.note;
    actions.hidden = !booking.canCancel;
    card.hidden = false;
  }

  async function load(id, quiet) {
    if (!quiet) say('');
    card.hidden = true;
    actions.hidden = true;
    try {
      const response = await fetch('/api/bookings/mine?id=' + encodeURIComponent(id), { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { say(data.error || 'تعذر جلب الحجز. جرّب تاني.'); return; }
      current = id;
      remember(id);
      render(data.booking);
    } catch {
      say('تعذر الاتصال. جرّب تاني.');
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const id = input.value.trim().toLowerCase();
    if (!pattern.test(id)) { say('رقم الحجز شكله مش مظبوط. بيبدأ بـ bk- وبعده ٢٤ حرف.'); return; }
    load(id);
  });

  cancelButton.addEventListener('click', async () => {
    if (!current) return;
    if (!window.confirm('متأكد إنك عايز تلغي الحجز؟ الميعاد هيرجع متاح للمكان.')) return;
    cancelButton.disabled = true;
    try {
      const response = await fetch('/api/bookings/mine/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: current })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { say(data.error || 'تعذر إلغاء الحجز. جرّب تاني.'); return; }
      await load(current, true);
      say('اتلغى الحجز. لو كنت دفعت عربون، كلّم المصور على واتساب.', true);
    } catch {
      say('تعذر الاتصال. جرّب تاني.');
    } finally {
      cancelButton.disabled = false;
    }
  });

  const initial = readId();
  if (initial) { input.value = initial; load(initial); }
})();
