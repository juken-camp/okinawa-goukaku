// 日付だけを扱う。日本の「今日」を求めてからはUTCの午前0時で統一し、夏時間によるずれを防ぐ。
const DAY = 86_400_000;
export const today = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
export function parseDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}
export const daysUntil = (from, to) => (parseDay(to) - parseDay(from)) / DAY;
export const addDays = (day, n) => new Date(+parseDay(day) + n * DAY).toISOString().slice(0, 10);
export const formatDate = (iso) => {
  const d = parseDay(iso);
  return d
    ? `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${'日月火水木金土'[d.getUTCDay()]}）`
    : '';
};
export function dateRange(start, end) {
  return (
    formatDate(start) +
    (!end || start === end ? '' : '〜' + formatDate(end).replace(start.slice(0, 4) + '年', ''))
  );
}
const schoolYear = (d) => d.getUTCFullYear() - (d.getUTCMonth() < 3 ? 1 : 0);

// 学力検査の第1日。沖縄県 令和9年度入学者選抜実施要項 p.10
// https://www.pref.okinawa.jp/_res/projects/default_project/_page_/001/041/122/09yoko_h.pdf
const published = { 2027: '2027-03-03' };
export function examDates(grade = 8, now = today()) {
  const year = schoolYear(parseDay(now)) + (8 - grade) + 1;
  let start = published[year];
  if (!start) {
    // 未発表年度は3月2日以降の連続した平日を仮置き。必ず「予測」と表示する。
    start = year + '-03-02';
    const weekday = parseDay(start).getUTCDay();
    if ([5, 6, 0].includes(weekday)) start = addDays(start, weekday === 0 ? 1 : 8 - weekday);
  }
  return { year, start, end: addDays(start, 1), confirmed: !!published[year] };
}

const holidayCache = new Map();
function nthMonday(year, month, n) {
  return 1 + ((8 - new Date(Date.UTC(year, month - 1, 1)).getUTCDay()) % 7) + (n - 1) * 7;
}
// 現行の祝日法と春分・秋分の近似計算。将来の特例や法改正は含めない。
export function holidays(year) {
  if (holidayCache.has(year)) return holidayCache.get(year);
  const dates = new Set();
  const add = (m, d) => dates.add(Date.UTC(year, m - 1, d));
  const equinox = (base) => Math.floor(base + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  add(1, 1);
  add(1, nthMonday(year, 1, 2));
  add(2, 11);
  add(2, 23);
  add(3, equinox(20.8431));
  add(4, 29);
  add(5, 3);
  add(5, 4);
  add(5, 5);
  add(7, nthMonday(year, 7, 3));
  add(8, 11);
  add(9, nthMonday(year, 9, 3));
  add(9, equinox(23.2488));
  add(10, nthMonday(year, 10, 2));
  add(11, 3);
  add(11, 23);
  const national = [...dates];
  for (const day of national) {
    if (dates.has(day + 2 * DAY)) dates.add(day + DAY);
  }
  for (const day of national) {
    if (new Date(day).getUTCDay() !== 0) continue;
    let sub = day + DAY;
    while (dates.has(sub)) sub += DAY;
    dates.add(sub);
  }
  holidayCache.set(year, dates);
  return dates;
}

export const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const defaults = {
  average: 2,
  weekday: 1.5,
  offday: 3,
  mon: 1.5,
  tue: 1.5,
  wed: 1.5,
  thu: 1.5,
  fri: 1.5,
  sat: 3,
  sun: 3,
  holiday: 3,
};
export const fmt = (n) => Number(n).toLocaleString('ja-JP', { maximumFractionDigits: 2 });
// 1日単位の学習計画では、0.25時間などの小数を時・分に直す。
export function studyDuration(hours) {
  if (!Number.isFinite(hours) || hours < 0) return '—';
  const minutes = hours * 60;
  if (minutes > 0 && minutes < 1) return '1分未満';
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60),
    m = rounded % 60;
  const estimate = Math.abs(minutes - rounded) > 1e-6 ? '約' : '';
  return estimate + (h ? h + '時間' : '') + (m || !h ? m + '分' : '');
}
export const safeHours = (v, fallback) =>
  (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(+v)
    ? Math.max(0, Math.min(24, +v))
    : fallback;
export const examGoal = (m) =>
  ['okinawa_exam', 'exam', 'okinawa'].includes(m.type) ||
  (m.type !== 'custom' && (m.examYear != null || /高校入試/.test(m.goalName)));

// 集計を再利用し、スライダー操作で日付を毎回走査しない。今日を除き、目標日を含む。
let lastCalendar;
function calendar(now, target, memorial) {
  const key = [now, target, memorial].join('/');
  if (lastCalendar?.key === key) return lastCalendar;
  const years = {};
  let days = 0,
    offdays = 0;
  const end = +parseDay(target);
  for (let t = +parseDay(now) + DAY; t <= end; t += DAY) {
    const d = new Date(t);
    const special =
      holidays(d.getUTCFullYear()).has(t) || (memorial && d.getUTCMonth() === 5 && d.getUTCDate() === 23);
    const key = special ? 'holiday' : weekdays[d.getUTCDay()];
    const year = (years[schoolYear(d)] ??= {});
    year[key] = (year[key] || 0) + 1;
    if (special || key === 'sun' || key === 'sat') offdays++;
    days++;
  }
  lastCalendar = { key, days, years, offdays };
  return lastCalendar;
}

export function calculateTime(m, now = today()) {
  const start = m.targetDate;
  if (!parseDay(start)) return { error: '目標日を入力してください。' };
  const range = examGoal(m) || m.dateRange;
  const end = range ? m.endDate : start;
  if (!parseDay(end)) return { error: '終了日を入力してください。' };
  if (range && end <= start) return { error: '終了日は開始日の翌日以降にしてください。' };
  if (+end.slice(0, 4) > +now.slice(0, 4) + 120) return { error: '120年以内の日付を設定してください。' };
  const expired = end < now;
  const active = !expired && start <= now;
  const { days, offdays, years } = calendar(now, start, examGoal(m) && m.memorial !== false);
  const all = m.hoursScope === 'all';
  const byDay = m.timeValues || {};
  const extra = Math.min(24, Math.max(0, Number(m.impactMinutes ?? 30) || 0) / 60);
  let total = 0,
    weekGain = 0,
    offGain = 0;
  for (const [year, counts] of Object.entries(years)) {
    for (const [day, count] of Object.entries(counts)) {
      const off = ['sun', 'sat', 'holiday'].includes(day);
      const key = off ? 'offday' : 'weekday';
      const field = m.mode === 'weekday' ? day : m.mode === 'year' || m.mode === 'split' ? key : 'average';
      const v = safeHours(byDay[field], defaults[field]);
      const hours = all ? 24 : m.mode === 'year' ? safeHours(m.yearValues?.[year]?.[key], v) : v;
      total += hours * count;
      const gain = Math.min(extra, 24 - hours) * count;
      if (off) offGain += gain;
      else weekGain += gain;
    }
  }
  return {
    days,
    offdays,
    weekdays: days - offdays,
    years,
    total,
    active,
    expired,
    start,
    end,
    weekGain,
    offGain,
  };
}

export function allocate(allocations, total) {
  const weights = allocations.map((item) => Math.max(0, Number(item.weight) || 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  return allocations.map((item, i) => {
    const ratio = sum ? weights[i] / sum : 1 / weights.length;
    return { ...item, ratio, hours: ratio * total };
  });
}
