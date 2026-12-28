import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDay,
  addDays,
  daysUntil,
  formatDate,
  dateRange,
  holidays,
  examDates,
  allocate,
  calculateTime,
} from '../scripts/calendar.js';
import { fresh, readMissions } from '../scripts/missions.js';

const now = '2026-12-28';

test('年月日の厳密な確認、月末・閏年・曜日の計算', () => {
  for (const day of [null, false, '2026-02-29', '2027-04-31', '2027-1-02', '2026-01-00', ['2026-12-31']])
    assert.equal(parseDay(day), null);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(daysUntil('2028-02-28', '2028-03-01'), 2);
  assert.equal(formatDate('2027-03-03'), '2027年3月3日（水）');
  assert.equal(dateRange('2027-03-03', '2027-03-04'), '2027年3月3日（水）〜3月4日（木）');
  assert.ok(dateRange('2026-12-31', '2027-01-03').includes('2027年'));
});

test('沖縄県の公表日と予測日を区別し、学年と4月始まりの年度で切り替える', () => {
  assert.deepEqual(examDates(8, now), {
    year: 2027,
    start: '2027-03-03',
    end: '2027-03-04',
    confirmed: true,
  });
  assert.equal(examDates(7, now).confirmed, false);
  assert.equal(examDates(0, now).year, 2035);
  assert.equal(fresh(true, '2027-03-04').grade, 8);
  assert.equal(fresh(true, '2027-03-05').grade, 7);
  assert.equal(fresh(true, '2027-04-01').grade, 8);
  for (let y = 2027; y <= 2040; y++) {
    const d = examDates(8, y + '-07-01');
    assert.equal(d.year, y + 1);
    assert.equal(d.confirmed, false);
    for (const s of [d.start, d.end]) assert.ok(![0, 6].includes(parseDay(s).getUTCDay()));
  }
});

test('内閣府の祝日・休日一覧（2026・2027年）と振替休日を照合する', () => {
  // https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv
  const days = {
    2026: '01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23',
    2027: '01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23',
  };
  for (const [year, list] of Object.entries(days)) {
    const formatted = [...holidays(+year)].map((v) => new Date(v).toISOString().slice(5, 10)).sort();
    assert.deepEqual(formatted, list.split(' '));
  }
});

test('初日を含むカウント、平日と土日祝・時間・追加分', () => {
  const settings = fresh(true, now);
  const r = calculateTime(settings, now);
  assert.deepEqual([r.days, r.weekdays, r.offdays, r.total], [65, 43, 22, 130]);
  const split = calculateTime({ ...settings, mode: 'split' }, now);
  assert.deepEqual([split.total, split.weekGain, split.offGain], [130.5, 21.5, 11]);
  const full = calculateTime({ ...settings, hoursScope: 'all' }, now);
  assert.equal(full.total, 1560);
  assert.equal(full.weekGain + full.offGain, 0);
  const max = calculateTime({ ...settings, timeValues: { average: 23.75 }, impactMinutes: 60 }, now);
  assert.equal(max.weekGain + max.offGain, 65 * 0.25);
  for (const d of ['2027-03-03', '2027-03-04']) {
    const active = calculateTime(settings, d);
    assert.deepEqual([active.active, active.days, active.total], [true, 0, 0]);
  }
  assert.equal(calculateTime(settings, '2027-03-05').expired, true);
});

test('曜日別の祝日優先、慰霊の日、複数年度をまたぐ学年別計画', () => {
  const m = { ...fresh(true, now), mode: 'weekday', targetDate: '2027-06-23', endDate: '2027-06-24' };
  assert.equal(calculateTime(m, '2027-06-22').total, 3);
  assert.equal(calculateTime({ ...m, memorial: false }, '2027-06-22').total, 1.5);
  const next = {
    ...m,
    targetDate: '2027-04-02',
    endDate: '2027-04-03',
    mode: 'year',
    yearValues: { 2026: { weekday: 1 }, 2027: { weekday: 4 } },
  };
  const r = calculateTime(next, '2027-03-30');
  assert.equal(r.total, 9);
  assert.deepEqual(Object.keys(r.years), ['2026', '2027']);
  const newYear = {
    ...m,
    targetDate: '2027-01-01',
    endDate: '2027-01-02',
    timeValues: { holiday: 6, fri: 1 },
  };
  assert.equal(calculateTime(newYear, '2026-12-31').total, 6);
});

test('目標期間・上限を検証してから日数を走査する', () => {
  const s = fresh(false, now);
  assert.ok(calculateTime(s, now).error);
  assert.ok(calculateTime({ ...s, targetDate: '9999-12-20' }, now).error);
  assert.ok(calculateTime({ ...s, targetDate: now, dateRange: true, endDate: now }, now).error);
  const single = calculateTime({ ...s, targetDate: now }, now);
  assert.ok(single.active && !single.error);
});

test('配分比率は100%に正規化し、全てが0なら均等にする', () => {
  const items = [
    { name: '英語', weight: 20 },
    { name: '数学', weight: 60 },
  ];
  const hours = (v) => allocate(v, 120).map((x) => x.hours);
  assert.deepEqual(hours(items), [30, 90]);
  assert.deepEqual(hours(items.map((x) => ({ ...x, weight: 0 }))), [60, 60]);
  assert.deepEqual(hours([]), []);
});

test('保存内容の学校年度を復元し、学年が変わっても入試日を維持する', () => {
  const saved = {
    ...fresh(true, now),
    id: 'exam',
    grade: 7,
    examYear: 2028,
    targetDate: '2028-03-02',
    endDate: '2028-03-03',
  };
  const list = readMissions(
    [null, {}, saved, { id: 'home', targetDate: '2026-12-31', subjectWeights: { 国語: 35, 数学: 60 } }],
    '2027-04-04'
  );
  assert.equal(list[0].grade, 8);
  assert.equal(list[0].targetDate, saved.targetDate);
  assert.equal(list[1].allocations[0].weight, 35);
  const odd = readMissions(
    [{ id: 1, targetDate: now, timeValues: { average: 333 }, yearValues: 'bad', allocations: [null] }],
    now
  );
  assert.equal(odd[0].timeValues.average, 24);
  assert.deepEqual(odd[0].yearValues, {});
  assert.equal(odd[0].allocations.length, 1);
});

test('1日あたりの勉強時間を時・分に直し、端数を含む場合だけ概数を示す', async () => {
  const { studyDuration } = await import('../scripts/calendar.js');
  assert.equal(studyDuration(0), '0分');
  assert.equal(studyDuration(0.5 / 60), '1分未満');
  assert.equal(studyDuration(1.25), '1時間15分');
  assert.equal(studyDuration(24), '24時間');
  assert.equal(studyDuration(130 / 65 / 5), '24分');
  assert.equal(studyDuration(130.5 / 65 / 5), '約24分');
  assert.equal(studyDuration(2.9999), '約3時間');
});
