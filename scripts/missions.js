import { addDays, defaults, examDates, examGoal, parseDay, safeHours, today } from './calendar.js';

export const modes = { average: '1日平均', split: '平日・土日祝', weekday: '曜日別', year: '学年別' };

function basicAllocations(exam) {
  return (exam ? ['国語', '数学', '英語', '理科', '社会'] : ['項目1', '項目2', '項目3']).map((name) => ({
    name,
    weight: 20,
  }));
}

export function fresh(exam = true, now = today()) {
  let grade = 8,
    info = examDates(grade, now);
  // 中3の入試が終わった3月は、次に受験する中2の学年を初期表示する。
  if (info.end < now) {
    grade = 7;
    info = examDates(grade, now);
  }
  return {
    id: null,
    type: exam ? 'okinawa_exam' : 'custom',
    goalName: exam ? '沖縄県立高校入試' : '',
    grade,
    examYear: exam ? info.year : null,
    manualDate: false,
    memorial: exam,
    targetDate: exam ? info.start : '',
    endDate: exam ? info.end : '',
    dateRange: exam,
    mode: 'average',
    hoursScope: exam ? 'usable' : 'all',
    impactMinutes: 30,
    timeValues: { ...defaults },
    yearValues: {},
    allocations: basicAllocations(exam),
  };
}

function finite(value, fallback = 0) {
  return (typeof value === 'number' || typeof value === 'string') && Number.isFinite(+value)
    ? +value
    : fallback;
}
function text(value, fallback, limit = 50) {
  return typeof value === 'string' && value.trim() ? value.slice(0, limit) : fallback;
}

// 保存済みの初期バージョンの科目別比率と現行の配列データをどちらも読めるようにする。
function normalizeAllocations(item, exam) {
  const list =
    Array.isArray(item.allocations) && item.allocations.length
      ? item.allocations
      : Object.entries(item.subjectWeights || {}).map(([name, weight]) => ({ name, weight }));
  if (!list.length) return basicAllocations(exam);
  return list.slice(0, 12).map((a, i) => ({
    name: text(a?.name, '項目' + (i + 1), 30),
    weight: Math.min(100, Math.max(0, finite(a?.weight))),
  }));
}

function normalizeMission(item, now) {
  if (!item || !['string', 'number'].includes(typeof item.id) || !item.id || !parseDay(item.targetDate))
    return null;
  const targetDate = item.targetDate;
  const exam = examGoal({ type: item.type, examYear: item.examYear, goalName: text(item.goalName, '') });
  const endDate =
    parseDay(item.endDate) && item.endDate > targetDate
      ? item.endDate
      : exam
        ? addDays(targetDate, 1)
        : targetDate;
  const dateRange = exam || endDate !== targetDate;
  const examYear = exam ? finite(item.examYear) || Number(targetDate.slice(0, 4)) : null;
  let grade = Math.max(0, Math.min(8, Math.floor(finite(item.grade, 8))));
  if (exam && !item.manualDate) {
    const nextGrade = 8 - (examYear - examDates(8, now).year);
    if (Number.isInteger(nextGrade) && nextGrade >= 0 && nextGrade <= 8) grade = nextGrade;
  }
  const info = examDates(grade, now);
  const manualDate =
    exam && (item.manualDate === true || info.start !== targetDate || info.end !== endDate);
  const timeValues = Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [key, safeHours(item.timeValues?.[key], fallback)])
  );
  const yearValues = {};
  for (const [key, v] of Object.entries(item.yearValues || {})) {
    if (!/^\d{4}$/.test(key)) continue;
    yearValues[key] = {
      weekday: safeHours(v?.weekday, timeValues.weekday),
      offday: safeHours(v?.offday, timeValues.offday),
    };
  }
  const mode =
    typeof item.mode === 'string' && Object.hasOwn(modes, item.mode) && (exam || item.mode !== 'year')
      ? item.mode
      : 'average';
  return {
    id: item.id,
    type: exam ? 'okinawa_exam' : 'custom',
    goalName: text(item.goalName, exam ? '沖縄県立高校入試' : '目標日'),
    grade,
    examYear,
    targetDate,
    endDate,
    dateRange,
    mode,
    hoursScope: item.hoursScope === 'all' ? 'all' : 'usable',
    memorial: exam && item.memorial !== false,
    manualDate,
    timeValues,
    yearValues,
    impactMinutes: Math.min(1440, Math.max(0, Math.round(finite(item.impactMinutes, 30)))),
    allocations: normalizeAllocations(item, exam),
    updatedAt: finite(item.updatedAt),
  };
}

export function readMissions(raw, now = today()) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeMission(item, now))
    .filter(Boolean)
    .sort(
      (a, b) =>
        Number(examGoal(b)) - Number(examGoal(a)) ||
        (examGoal(a) ? b.updatedAt - a.updatedAt : a.targetDate.localeCompare(b.targetDate))
    );
}
