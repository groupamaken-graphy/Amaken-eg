/**
 * جسر حجوزات Amaken — Google Apps Script
 * ------------------------------------------------------------------
 * الموقع بيبعت الحجز هنا، والسكربت بيكتبه في تقويم «حجوزات Amaken»
 * على نفس الحساب (groupamaken@gmail.com). مجاني بالكامل.
 *
 * التركيب مرة واحدة بس: الخطوات في apps-script/README.md
 * المطلوب تعدّله هنا: السر (SECRET) بس.
 */

var SECRET = 'غيّر-السر-ده';           // نفس السر اللي هيتكتب في لوحة التحكم
var CALENDAR_NAME = 'حجوزات Amaken';   // التقويم بيتعمل أول مرة لوحده
var TIME_ZONE = 'Africa/Cairo';        // لازم تكون نفس منطقة المشروع في إعدادات السكربت

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var body = {};
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (err) {
      return reply({ ok: false, error: 'البيانات مش مقروءة' });
    }
    if (String(body.secret || '') !== SECRET) {
      return reply({ ok: false, error: 'السر غير صحيح' });
    }

    var action = String(body.action || 'create');
    var calendar = amakenCalendar();

    if (action === 'ping') {
      return reply({ ok: true, calendar: calendar.getName() });
    }

    var booking = body.booking || {};
    if (!booking.id) return reply({ ok: false, error: 'مفيش رقم حجز' });

    if (action === 'create') {
      var existing = findEvent(calendar, booking.id);
      if (existing) {
        return reply({ ok: true, eventId: existing.getId(), calendar: calendar.getName() });
      }
      var event = calendar.createEvent(titleFor(booking), startFor(booking), endFor(booking), {
        description: descriptionFor(booking),
        location: String(booking.place || '')
      });
      return reply({ ok: true, eventId: event.getId(), calendar: calendar.getName() });
    }

    if (action === 'update') {
      var target = eventFor(calendar, body.eventId, booking.id);
      if (!target) return reply({ ok: false, error: 'الحجز مش موجود في التقويم' });
      target.setTitle(titleFor(booking));
      target.setDescription(descriptionFor(booking));
      target.setLocation(String(booking.place || ''));
      target.setTime(startFor(booking), endFor(booking));
      return reply({ ok: true, eventId: target.getId(), calendar: calendar.getName() });
    }

    if (action === 'cancel') {
      var doomed = eventFor(calendar, body.eventId, booking.id);
      if (!doomed) return reply({ ok: true, eventId: '', calendar: calendar.getName() });
      doomed.deleteEvent();
      return reply({ ok: true, eventId: '', calendar: calendar.getName() });
    }

    return reply({ ok: false, error: 'عملية غير معروفة: ' + action });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// فتح الرابط في المتصفح بيقول إن الجسر شغال، من غير ما ينفّذ أي حاجة.
function doGet() {
  return reply({ ok: true, service: 'Amaken booking bridge', calendar: amakenCalendar().getName() });
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function amakenCalendar() {
  var list = CalendarApp.getCalendarsByName(CALENDAR_NAME);
  if (list && list.length) return list[0];
  return CalendarApp.createCalendar(CALENDAR_NAME, { timeZone: TIME_ZONE });
}

function eventFor(calendar, eventId, bookingId) {
  if (eventId) {
    var byId = CalendarApp.getEventById(String(eventId));
    if (byId) return byId;
  }
  return findEvent(calendar, bookingId);
}

// لو الشبكة قطعت بعد الحجز وقبل الرد، السكربت بيتنادى تاني: بنلاقي الحدث برقم الحجز بدل ما نكرره.
function findEvent(calendar, bookingId) {
  var tag = 'رقم الحجز: ' + String(bookingId);
  var from = new Date(Date.now() - 1000 * 60 * 60 * 24 * 400);
  var to = new Date(Date.now() + 1000 * 60 * 60 * 24 * 400);
  var events = calendar.getEvents(from, to, { search: String(bookingId) });
  for (var i = 0; i < events.length; i++) {
    if (String(events[i].getDescription() || '').indexOf(tag) !== -1) return events[i];
  }
  return null;
}

function parts(booking) {
  var date = String(booking.date || '');        // 2026-12-27
  var start = String(booking.startTime || '');  // 2026-12-27T12:00:00
  var end = String(booking.endTime || '');
  var s = start.indexOf('T') !== -1 ? start.split('T')[1] : '12:00:00';
  var e = end.indexOf('T') !== -1 ? end.split('T')[1] : '13:30:00';
  var d = date.split('-').map(Number);
  var sm = s.split(':').map(Number);
  var em = e.split(':').map(Number);
  if (d.length !== 3 || isNaN(d[0])) throw new Error('التاريخ غير صحيح');
  // new Date(year, month, day, h, m) في Apps Script بيتقرأ بتوقيت المشروع (Africa/Cairo)،
  // فالتوقيت الصيفي والشتوي بيتظبط لوحده.
  return {
    start: new Date(d[0], d[1] - 1, d[2], sm[0] || 0, sm[1] || 0, 0),
    end: new Date(d[0], d[1] - 1, d[2], em[0] || 0, em[1] || 0, 0)
  };
}

function startFor(booking) { return parts(booking).start; }
function endFor(booking) { return parts(booking).end; }

function titleFor(booking) {
  var bits = ['جلسة تصوير'];
  if (booking.place) bits.push(String(booking.place));
  if (booking.clientName) bits.push(String(booking.clientName));
  var title = bits.join(' — ');
  if (String(booking.status || '') === 'confirmed') title = '✔ ' + title;
  return title;
}

function descriptionFor(booking) {
  var lines = [];
  lines.push('رقم الحجز: ' + String(booking.id || ''));
  if (booking.place) lines.push('المكان: ' + String(booking.place));
  if (booking.session) lines.push('الجلسة: ' + String(booking.session));
  if (booking.photographer) lines.push('المصور: ' + String(booking.photographer));
  if (booking.clientName) lines.push('العميل: ' + String(booking.clientName));
  if (booking.clientPhone) lines.push('الموبايل: ' + String(booking.clientPhone));
  if (booking.package) lines.push('الباقة: ' + String(booking.package));
  if (booking.notes) lines.push('ملاحظات: ' + String(booking.notes));
  lines.push('الحالة: ' + (String(booking.status || 'pending') === 'confirmed' ? 'مؤكد (العربون اتدفع)' : 'مبدئي — مستني تأكيد العربون'));
  if (booking.site) lines.push(String(booking.site));
  return lines.join('\n');
}
