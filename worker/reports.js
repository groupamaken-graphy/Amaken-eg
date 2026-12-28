// تقرير الحجوزات: كام حجز جاي من الموقع، لكل مكان ولكل مصور، ومؤكد منهم كام.
// القراءة من جدول bookings بس، والشهور بتتحسب بتوقيت القاهرة لأن اليوم عنده بيبدأ هناك.
const CAIRO_OFFSET = "+2 hours";
const STATUSES = ["confirmed", "pending", "expired", "cancelled"];
const MONTH_NAMES = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

const emptyRow = () => ({ all: 0, confirmed: 0, pending: 0, expired: 0, cancelled: 0 });

function monthLabel(ym) {
  const [year, month] = String(ym || "").split("-").map(Number);
  if (!year || !month) return ym || "";
  return MONTH_NAMES[month - 1] + " " + year;
}

function cairoMonth(offset = 0) {
  const now = new Date(Date.now() + 2 * 3600000);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}

function bump(target, status, n) {
  target.all += n;
  if (STATUSES.includes(status)) target[status] += n;
  return target;
}

export async function bookingReport(env, monthParam) {
  const wanted = /^\d{4}-\d{2}$/.test(String(monthParam || "")) ? String(monthParam) : cairoMonth(0);
  const { results } = await env.DB.prepare(
    "SELECT strftime('%Y-%m', created_at, ?) AS ym, " +
    "COALESCE(NULLIF(place, ''), 'من غير مكان') AS place, " +
    "COALESCE(NULLIF(photographer_name, ''), 'من غير مصور') AS who, " +
    "status, COUNT(*) AS n FROM bookings GROUP BY ym, place, who, status"
  ).bind(CAIRO_OFFSET).all();

  const months = {};
  for (const row of results || []) {
    const ym = row.ym || "";
    if (!ym) continue;
    const n = Number(row.n) || 0;
    const bucket = months[ym] || (months[ym] = { totals: emptyRow(), places: {}, photographers: {} });
    bump(bucket.totals, row.status, n);
    bump(bucket.places[row.place] || (bucket.places[row.place] = emptyRow()), row.status, n);
    bump(bucket.photographers[row.who] || (bucket.photographers[row.who] = emptyRow()), row.status, n);
  }

  const month = months[wanted] || { totals: emptyRow(), places: {}, photographers: {} };
  const list = obj => Object.entries(obj)
    .map(([name, counts]) => ({ name, ...counts }))
    .sort((a, b) => b.all - a.all || a.name.localeCompare(b.name, "ar"));

  const current = cairoMonth(0);
  const previous = cairoMonth(-1);
  const available = Object.keys(months).sort().reverse();

  return {
    month: wanted,
    label: monthLabel(wanted),
    totals: month.totals,
    places: list(month.places),
    photographers: list(month.photographers),
    current,
    previous,
    previousLabel: monthLabel(previous),
    available: available.length ? available : [current],
    counted: "كل حجز اتسجل من الموقع في الشهر ده، بأي حالة: مؤكد، مبدئي، انتهى وقته، أو ملغي."
  };
}
