import {
  examDates,
  examGoal,
  calculateTime,
  addDays,
  today,
  weekdays,
  fmt,
  allocate,
  dateRange,
  studyDuration,
} from './calendar.js';
import { $, $$, escapeText, pressed, icon, load, store, TIME_KEY, track, toast, scan } from './ui.js';
import { modes, fresh, readMissions } from './missions.js';
import { FX } from './sound.js';

const colors = [
  '#5bc8ff',
  '#ffbe58',
  '#c0a7ff',
  '#76e5bf',
  '#ff88a4',
  '#8e9fff',
  '#d2dd54',
  '#6cdcca',
  '#fc9270',
  '#86bdff',
  '#f590da',
  '#b7d765',
];
const labels = {
  average: '1日平均',
  weekday: '平日',
  offday: '土日祝',
  mon: '月曜日',
  tue: '火曜日',
  wed: '水曜日',
  thu: '木曜日',
  fri: '金曜日',
  sat: '土曜日',
  sun: '日曜日',
  holiday: '祝日',
};
let drafts,
  fromResult = false;
let m, go;
const custom = () => m.type === 'custom';
const allHours = () => m.hoursScope === 'all';
export function timeMissions() {
  return readMissions(load(TIME_KEY));
}
export function deleteTime(id) {
  const items = load(TIME_KEY);
  return (
    Array.isArray(items) &&
    store(
      TIME_KEY,
      items.filter((row) => row?.id !== id)
    )
  );
}

function saveTime() {
  if (!validTime()) return;
  const raw = load(TIME_KEY, []);
  const name = m.goalName.trim() || (custom() ? '目標日' : '沖縄県立高校入試');
  const existing = existingMission();
  const saved = {
    ...m,
    goalName: name,
    id:
      existing?.id ||
      m.id ||
      'mission_' +
        (crypto.randomUUID?.() ?? Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)),
    updatedAt: Date.now(),
    subjectWeights: Object.fromEntries(m.allocations.map((x) => [x.name, x.weight])),
    allocations: m.allocations.map((a, i) => ({ ...a, id: 'allocation_' + i, color: colors[i] })),
  };
  const others = (Array.isArray(raw) ? raw : []).filter(
    (t) => t && t.id !== saved.id && (custom() || !examGoal(t))
  );
  if (store(TIME_KEY, [...others, saved])) {
    track('time_save');
    FX.play('lock');
    m.id = saved.id;
    go(fromResult ? 'backToResult' : 'home');
    toast(existing ? '目標を更新しました' : '目標をホームに保存しました');
  }
}
function existingMission() {
  return timeMissions().find((item) => (custom() ? item.id === m.id : examGoal(item)));
}

function setDates() {
  const info = examDates(m.grade);
  m.examYear = info.year;
  m.manualDate = false;
  m.targetDate = info.start;
  m.endDate = info.end;
}
function syncDates() {
  $('#timeGradeField').hidden = custom();
  $('#timeGoalExamples').hidden = !custom();
  $('#timeDateRangeToggle').hidden = !custom();
  $('#timeMemorialRow').hidden = custom();
  $('#timeUseEndDate').checked = m.dateRange;
  $('#timeEndDateField').hidden = !m.dateRange;
  $('#timeStartDateLabel').textContent = custom() ? (m.dateRange ? '開始日' : '目標日') : '入試1日目';
  $('#timeEndDateLabel').textContent = custom() ? '終了日' : '入試2日目';
  $('#timeTargetDate').value = m.targetDate;
  $('#timeEndDate').value = m.dateRange ? m.endDate : '';
  $('#timeEndDate').min = m.targetDate ? addDays(m.targetDate, 1) : today();
  const status = $('#timeDateStatus');
  const info = examDates(m.grade);
  $('#restoreAutoDate').hidden = custom() || !m.manualDate;
  status.classList.toggle('manual', custom() || m.manualDate || !info.confirmed);
  if (custom()) {
    status.textContent = m.dateRange
      ? '開始日までを計算し、終了日まではホームに「開催中」と表示します。'
      : '検定やテスト、記念日までの日数を数えられます。';
  } else if (m.manualDate) {
    status.textContent = '日付を手動で設定しています。';
  } else if (info.confirmed) {
    status.innerHTML = `${icon('check')}<a target="_blank" rel="noopener noreferrer" href="https://www.pref.okinawa.jp/kyoiku/gakko/1008883/1008887/1041122.html">沖縄県発表の2027年度入試日程</a>`;
  } else {
    status.textContent = '予測日です。正式な日程は沖縄県教育委員会の発表をご確認ください。';
  }
}

function renderSetup() {
  pressed($('#timeGoalType'), 'type', m.type);
  $('#timeGrade').value = m.grade;
  $('#timeGoalName').value = m.goalName;
  $('#okinawaMemorial').checked = m.memorial;
  $('#impactMinutes').value = m.impactMinutes;
  $('#timeAllocationSection').open = false;
  syncDates();
  renderAllocations();
  renderControls();
}

function fillRange(range) {
  if (range.dataset.timeKey) range.setAttribute('aria-valuetext', studyDuration(Number(range.value)));
  range.style.setProperty('--progress', (100 * Number(range.value)) / Number(range.max) + '%');
}
function hourRow(key, values, group = '') {
  const row = document.createElement('div');
  row.className = 'hour-row';
  const label = labels[key];
  const value = Number(values[key]);
  row.innerHTML = `<span>${label}</span>
    <input type="range" min="0" max="24" step="0.25" data-time-key="${key}" aria-label="${group + label}の時間">
    <label><input type="number" min="0" max="24" step="any" inputmode="decimal" aria-label="${group + label}の時間を入力">時間</label>`;
  const [range, number] = row.querySelectorAll('input');
  range.value = number.value = value;
  fillRange(range);
  range.oninput = () => {
    values[key] = +range.value;
    number.value = range.value;
    fillRange(range);
    FX.play('tick', range.value / 24);
    updateLive();
  };
  number.oninput = () => {
    if (number.value !== '' && number.validity.valid) {
      values[key] = +number.value;
      range.value = number.value;
      fillRange(range);
    }
    updateLive();
  };
  return row;
}
function renderControls() {
  pressed($('#scopes'), 'scope', m.hoursScope);
  pressed($('#timeModes'), 'mode', m.mode);
  $('#timeUsableControls').hidden = allHours();
  $('#timeAllocationSection').hidden = allHours();
  $('#timeImpactSection').hidden = allHours();
  $('#allHoursNote').hidden = !allHours();
  $('#yearMode').hidden = custom();
  const box = $('#timeInputs');
  box.replaceChildren();
  if (m.mode === 'year') {
    const { years } = calculateTime(m);
    for (const [y, days] of Object.entries(years || {})) {
      const values = (m.yearValues[y] ??= { weekday: m.timeValues.weekday, offday: m.timeValues.offday });
      const title = document.createElement('h4');
      const grade =
        m.grade + (Number(y) - Number(today().slice(0, 4))) + (Number(today().slice(5, 7)) < 4 ? 1 : 0);
      const gradeText = $('#timeGrade').options[grade]?.textContent || '中学卒業後';
      title.textContent = `${gradeText}（${y}年度）・${Object.values(days).reduce((a, b) => a + b, 0)}日`;
      box.append(title, hourRow('weekday', values, y + '年度 '), hourRow('offday', values, y + '年度 '));
    }
  } else {
    const keys =
      m.mode === 'average'
        ? ['average']
        : m.mode === 'split'
          ? ['weekday', 'offday']
          : [...weekdays.slice(1), 'sun', 'holiday'];
    for (const k of keys) box.append(hourRow(k, m.timeValues));
  }
  $('#timeModeHint').textContent =
    m.mode === 'weekday'
      ? '祝日は曜日より優先します。'
      : 'スライダーは15分刻みです。数字でも入力できます。';
  updateLive();
}

function renderAllocations() {
  const box = $('#subjectControls');
  box.replaceChildren();
  m.allocations.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'allocation-row';
    row.style.setProperty('--subject', colors[index]);
    row.innerHTML = `<input type="text" maxlength="30" autocomplete="off" aria-label="項目${index + 1}の名前">
      <input class="subject-range" type="range" min="0" max="100" step="1" aria-label="項目${index + 1}の配分">
      <span class="allocation-label"></span>
      <button class="icon-button" aria-label="項目${index + 1}を削除">${icon('close')}</button>`;
    const [text, range] = row.querySelectorAll('input');
    text.value = item.name;
    text.oninput = () => {
      item.name = text.value;
    };
    range.value = item.weight;
    fillRange(range);
    range.oninput = () => {
      item.weight = Number(range.value);
      fillRange(range);
      updateLive();
    };
    row.querySelector('button').disabled = m.allocations.length <= 1;
    row.querySelector('button').onclick = () => {
      m.allocations.splice(index, 1);
      renderAllocations();
      updateLive();
      box.querySelectorAll('input[type=text]')[Math.min(index, m.allocations.length - 1)].focus();
    };
    box.append(row);
  });
  $('#addSubject').disabled = m.allocations.length >= 12;
}

function impacts(calc) {
  if (calc.error || calc.expired || !calc.days) return '残り日数があるときに試せます。';
  if (m.mode === 'average') return `合計で <strong>＋${fmt(calc.weekGain + calc.offGain)}時間</strong>`;
  return `平日だけなら <strong>＋${fmt(calc.weekGain)}時間</strong><br>土日祝だけなら <strong>＋${fmt(calc.offGain)}時間</strong>`;
}

function updateLive() {
  const calc = calculateTime(m);
  const invalid = allHours()
    ? null
    : $$('#sceneTimeSetup input[type=number]').find((f) => !f.validity.valid || f.value === '');
  const error =
    calc.error ||
    (calc.expired ? '終了した目標です。日付を変更してください。' : '') ||
    (invalid
      ? invalid.id === 'impactMinutes'
        ? '増やす時間は0〜1,440分の整数で入力してください。'
        : '1日の時間は0〜24で入力してください。'
      : '');
  $('#timeDockLock').textContent = error || (calc.active ? '今日は目標の期間内です。' : '');
  $('#timeDockLock').classList.toggle('field-error', !!error);
  $('#timeDockLock').hidden = !error && !calc.active;
  $('#timeDockBtn').disabled = !!error;
  $('#liveLabel').textContent = allHours() ? '全時間' : '使える時間';
  $('#liveConditions').textContent = error || calc.active ? '' : dayCondition() + 'で計算';
  $('#liveDays').textContent = error ? '—' : fmt(calc.days);
  $('#liveHours').textContent = error ? '—' : fmt(calc.total);
  $('#impactPreview').innerHTML = error ? '' : impacts(calc);
  const shares = allocate(m.allocations, error ? 0 : calc.total);
  $$('.allocation-label').forEach((label, i) => {
    const item = shares[i];
    label.innerHTML = `${fmt(item.ratio * 100)}%<br>${fmt(item.hours)}時間`;
  });
  return !error;
}
// 通常の計算ボタンと、「戻る」で入力を編集した後の「進む」で同じ検証を行う。
export function validateTimeSetup() {
  return Boolean(m) && updateLive();
}
function validTime() {
  return (
    validateTimeSetup() &&
    (allHours() || ($('#resultMinutes').value !== '' && $('#resultMinutes').validity.valid))
  );
}

function dayCondition() {
  if (allHours()) return '1日24時間';
  if (m.mode === 'average') return `1日${studyDuration(m.timeValues.average)}`;
  if (m.mode === 'split')
    return `平日${studyDuration(m.timeValues.weekday)}・土日祝${studyDuration(m.timeValues.offday)}`;
  return modes[m.mode] + 'の設定';
}

function renderTimeResult() {
  const calc = calculateTime(m);
  if (calc.error || calc.expired) return go('timeSetup');
  const existing = existingMission();
  $('#trGoal').textContent = m.goalName.trim() || '目標日';
  const note = custom()
    ? ''
    : m.manualDate
      ? '（手動設定）'
      : examDates(m.grade).confirmed
        ? ''
        : '（予測日）';
  $('#trTargetDate').textContent = dateRange(calc.start, calc.end) + note;
  $('#trTotalHours').textContent = fmt(calc.total);
  $('#trTotalHours').classList.toggle('long', fmt(calc.total).length > 6);
  $('#timeTotalUnit').textContent = allHours() ? '残り時間' : '使える合計時間';
  $('#trDaysLeft').textContent = calc.active
    ? m.dateRange
      ? '開催中'
      : '本日'
    : `あと ${fmt(calc.days)} 日`;
  $('#timeOrbit').style.setProperty('--split', (calc.days ? (100 * calc.weekdays) / calc.days : 100) + '%');
  $('#daySplit').innerHTML = `<span>平日 <strong>${fmt(calc.weekdays)}</strong> 日</span>
    <span>土日祝 <strong>${fmt(calc.offdays)}</strong> 日</span>
    <span>1日平均 <strong>${studyDuration(calc.days ? calc.total / calc.days : 0)}</strong></span>`;
  const condition = dayCondition();
  $('#trMethod').textContent =
    condition +
    'で、今日を除き目標の初日まで計算。' +
    (m.memorial ? '慰霊の日は休日扱いです。' : '') +
    (calc.start > '2027-12-31' ? '2028年以降の祝日は現行制度での予測です。' : '');
  $('#timeImpactResultCard').hidden = allHours() || calc.active;
  $('#resultMinutes').value = m.impactMinutes;
  $('#trImpacts').innerHTML = impacts(calc);
  $('#timeAllocationResultCard').hidden = allHours() || calc.active;
  $('#trSubjects').innerHTML = allocate(m.allocations, calc.total)
    .map(
      (item, i) => `
    <div class="time-subject">
      <div class="section-row"><span>${escapeText(item.name.trim() || '名称未設定')} <small>${fmt(item.ratio * 100)}%</small></span>
        <span class="allocation-time"><small>1日${studyDuration(calc.days ? item.hours / calc.days : 0)}</small><b>${fmt(item.hours)}時間</b></span></div>
      <div class="bar" style="--bar:${item.ratio * 100}%;--rank:${colors[i]}"></div>
    </div>`
    )
    .join('');
  const destination = fromResult ? '判定へ戻る' : 'ホームへ';
  $('#saveTime span').textContent = (existing ? '目標を更新して' : '目標を保存して') + destination;
  $('#timeSaveSkip').textContent = '保存せず' + destination;
  $('#timeSaveText').textContent = existing
    ? `保存した「${existing.goalName}」を上書きします。`
    : 'このブラウザに保存します。共用端末では保存を控えてください。';
  $('#saveTime').disabled = false;
}

function changedDate(updateEnd) {
  if (m.targetDate && updateEnd && (!custom() || !m.endDate || m.endDate <= m.targetDate))
    m.endDate = addDays(m.targetDate, 1);
  if (!m.dateRange) m.endDate = m.targetDate;
  if (!custom()) {
    const info = examDates(m.grade);
    m.manualDate = m.targetDate !== info.start || m.endDate !== info.end;
  }
  syncDates();
  if (m.mode === 'year') renderControls();
  else updateLive();
}

function setMinutes(field, result) {
  const ok = field.validity.valid && field.value !== '';
  if (ok) {
    m.impactMinutes = +field.value;
    $(result ? '#impactMinutes' : '#resultMinutes').value = m.impactMinutes;
  }
  if (result) {
    $('#trImpacts').innerHTML = ok ? impacts(calculateTime(m)) : '0〜1,440分の整数で入力してください。';
    $('#saveTime').disabled = !ok;
  }
  updateLive();
}

export function startTime({ mission, customGoal = false } = {}) {
  m = mission ?? fresh(!customGoal);
  if (mission && !custom()) {
    const info = examDates(m.grade);
    m.manualDate ||= info.start !== m.targetDate || info.end !== m.endDate;
  }
  if (!mission && !customGoal) {
    const existing = timeMissions().find(examGoal);
    if (existing && existing.endDate >= today()) m = existing;
  }
  drafts = { [m.type]: m };
  track(mission ? 'time_resume' : 'time_start');
  FX.play('launch');
  renderSetup();
  go('timeSetup');
}
export function enterTime(view, returnToResult = fromResult) {
  fromResult = returnToResult;
  if (!m) return startTime();
  if (view === 'timeResult') renderTimeResult();
  else updateLive();
}
export function initTime(navigate) {
  go = navigate;
  for (const button of $$('#timeGoalType button'))
    button.onclick = () => {
      if (m.type !== button.dataset.type) {
        m = drafts[button.dataset.type] ??= fresh(button.dataset.type === 'okinawa_exam');
        renderSetup();
      }
    };
  $('#timeGrade').onchange = (e) => {
    m.grade = Number(e.target.value);
    setDates();
    syncDates();
    renderControls();
  };
  $('#timeGoalName').oninput = (e) => {
    m.goalName = e.target.value;
  };
  $('#timeGoalExamples').onclick = (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    m.goalName = $('#timeGoalName').value = e.target.textContent;
    $('#timeGoalName').focus();
  };
  $('#timeTargetDate').onchange = (e) => {
    m.targetDate = e.target.value;
    changedDate(true);
  };
  $('#timeEndDate').onchange = (e) => {
    m.endDate = e.target.value;
    changedDate(false);
  };
  $('#timeUseEndDate').onchange = (e) => {
    m.dateRange = e.target.checked;
    changedDate(true);
  };
  $('#restoreAutoDate').onclick = () => {
    setDates();
    syncDates();
    renderControls();
  };
  $('#okinawaMemorial').onchange = (e) => {
    m.memorial = e.target.checked;
    updateLive();
  };
  for (const b of $$('#timeModes button'))
    b.onclick = () => {
      m.mode = b.dataset.mode;
      renderControls();
    };
  for (const b of $$('#scopes button'))
    b.onclick = () => {
      m.hoursScope = b.dataset.scope;
      renderControls();
    };
  $('#impactMinutes').oninput = (e) => setMinutes(e.target, false);
  $('#resultMinutes').oninput = (e) => setMinutes(e.target, true);
  $('#addSubject').onclick = () => {
    if (m.allocations.length === 12) return;
    m.allocations.push({ name: '項目' + (m.allocations.length + 1), weight: 20 });
    renderAllocations();
    updateLive();
    $('#subjectControls .allocation-row:last-child input').focus();
  };
  $('#equalize').onclick = () => {
    m.allocations.forEach((x) => {
      x.weight = 20;
    });
    renderAllocations();
    updateLive();
  };
  $('#timeDockBtn').onclick = () => {
    if (!validateTimeSetup()) return;
    scan('time', () => {
      track('time_result');
      go('timeResult', { newResult: true });
    });
  };
  $('#editTime').onclick = () => {
    $('#resultMinutes').value = m.impactMinutes;
    go('timeSetup');
  };
  $('#timeSaveSkip').onclick = () => go(fromResult ? 'backToResult' : 'home');
  $('#saveTime').onclick = saveTime;
}
