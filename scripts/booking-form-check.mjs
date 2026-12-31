/* فحص فورم الحجز بعد أي تعديل يلمسه.
   الشكل المعتمد (site719) بيفتح على تقويم ظاهر، شهر من غير مواعيد مش بيتعرض،
   اختيار واحد بس معلّم، وزرار التأكيد ثابت وبيكتب نفس الميعاد المختار.
   التشغيل: node scripts/booking-form-check.mjs [base] [session]
   بيطبع JSON، وبيخرج بكود 1 لو أي شرط فشل. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.argv[2] || 'https://ph.groupamaken.workers.dev').replace(/\/$/, '');
const SESSION = process.argv[3] || 'rehana';
const SIZES = [[390, 844], [390, 667]];
const problems = [];
const results = [];

/* puppeteer-core متاح في بيئة الشغل؛ لو مش موجود الفحص بيقول كده وبيخرج بفشل. */
let puppeteer;
for (const candidate of ['puppeteer-core', '/tmp/pp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js']) {
  try { puppeteer = (await import(candidate)).default; break; } catch {}
}
if (!puppeteer) {
  console.error('puppeteer-core مش متاح — شغّل الفحص من بيئة فيها المتصفح (NODE_PATH أو /tmp/pp).');
  process.exit(1);
}
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar-EG'] });
for (const [width, height] of SIZES) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error.message || error)));
  await page.goto(`${BASE}/sessions/${SESSION}/?t=${Date.now()}`, { waitUntil: 'networkidle0', timeout: 60000 });
  await new Promise(resolve => setTimeout(resolve, 900));
  await page.evaluate(() => {
    const button = document.querySelector('.s2-cta-bar [data-book-session]') || document.querySelector('[data-book-session]');
    if (button) button.click();
  });
  await new Promise(resolve => setTimeout(resolve, 3000));
  const opened = await page.evaluate(() => {
    const form = document.querySelector('#bookingForm');
    const calendar = document.querySelector('#bookingCalendar');
    const submit = document.querySelector('.booking-submit');
    const box = submit ? submit.getBoundingClientRect() : null;
    const monthKeys = [...new Set([...document.querySelectorAll('#bookingCalendar [data-cal-date]')].map(node => node.dataset.calDate.slice(0, 7)))];
    return {
      calendarVisible: Boolean(calendar) && !calendar.hidden,
      calendarMonths: monthKeys,
      openDays: document.querySelectorAll('#bookingCalendar [data-cal-date]').length,
      stepButtons: document.querySelectorAll('#bkStepNext,#bkStepBack,.bk-steps').length,
      submitVisible: Boolean(box) && box.top >= 0 && box.bottom <= innerHeight,
      submitBottom: box ? Math.round(box.bottom) : null,
      viewportHeight: innerHeight,
      formScrolls: form ? form.scrollHeight > form.clientHeight : null
    };
  });
  await page.evaluate(() => {
    const day = [...document.querySelectorAll('#bookingCalendar [data-cal-date]')][2];
    if (day) day.click();
  });
  await new Promise(resolve => setTimeout(resolve, 1800));
  await page.evaluate(() => {
    const slot = document.querySelector('.booking-slot:not(.selected)') || document.querySelector('.booking-slot');
    if (slot) slot.click();
  });
  await new Promise(resolve => setTimeout(resolve, 400));
  const picked = await page.evaluate(() => {
    const marked = [...document.querySelectorAll('#bookingCalendar .cal-day.is-on')].map(node => node.dataset.calDate);
    const slot = document.querySelector('.booking-slot.selected');
    const submit = document.querySelector('.booking-submit');
    return {
      markedDays: marked,
      slot: slot ? slot.dataset.slot : null,
      submitLabel: submit ? submit.innerText.trim() : '',
      submitVisible: submit ? (submit.getBoundingClientRect().bottom <= innerHeight) : false
    };
  });
  const size = `${width}x${height}`;
  const label = `${picked.submitLabel}`;
  if (!opened.calendarVisible) problems.push({ size, problem: 'التقويم مش ظاهر من أول لحظة' });
  if (opened.calendarMonths.length > 1) problems.push({ size, problem: 'أكتر من شهر ظاهر في نفس الوقت: ' + opened.calendarMonths.join(', ') });
  if (!opened.openDays) problems.push({ size, problem: 'التقويم مفيهوش أي يوم متاح' });
  if (opened.stepButtons) problems.push({ size, problem: 'فيه زرار خطوة (التالي/رجوع) — الشكل المعتمد شاشة واحدة' });
  if (!opened.submitVisible) problems.push({ size, problem: 'زرار التأكيد مش ظاهر من غير سكرول' });
  if (picked.markedDays.length !== 1) problems.push({ size, problem: 'عدد الأيام المعلّمة ' + picked.markedDays.length + ' بدل واحد' });
  if (picked.slot && !label.includes(picked.slot.replace(':', ':'))) {
    /* المقارنة بالوقت نفسه: الزرار بيكتب 3:30 لميعاد 15:30 */
    const [hour, minute] = picked.slot.split(':').map(Number);
    const twelve = String(((hour + 11) % 12) + 1) + ':' + String(minute).padStart(2, '0');
    if (!label.includes(twelve)) problems.push({ size, problem: 'الزرار مكتوب عليه «' + label + '» والميعاد المختار ' + picked.slot });
  }
  if (errors.length) problems.push({ size, problem: 'أخطاء جافاسكريبت: ' + errors.join(' | ') });
  results.push({ size, opened, picked });
  await page.close();
}
await browser.close();
console.log(JSON.stringify({ base: BASE, session: SESSION, checkedAt: new Date().toISOString(), ok: problems.length === 0, problems, results }, null, 1));
process.exit(problems.length ? 1 : 0);
