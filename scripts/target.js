import {
  areas,
  searchSchools,
  subjects,
  fields,
  fieldValue,
  gradeEstimate,
  judge,
  restoreResult,
  score2dev,
  scoreAtLine,
  distance,
} from './judgement.js';
import { $, $$, icon, pressed, track, load, TARGET_KEY, notice, schoolPhoto, scan } from './ui.js';
import { areaTabs } from './regions.js';
import { FX } from './sound.js';
import { initResults, renderResult, courseFacts, qualityNote } from './results.js';

const inputNames = { nai: 'naishin', dev: 'dev', score: 'score' };
const input = (key) => $('#' + inputNames[key] + 'Input');
const slider = (key) => $('#' + inputNames[key] + 'Slider');
const pad = (key) => $('.pad[data-field="' + key + '"]');
const valueOf = (key) => fieldValue(key, input(key).value);
const yearTitles = ['中1', '中2', '中3'];
let go;
let school, result;
// 教科ごとの入力はこのタブ内で戻ったときだけ復元。保存時は合計点だけを渡す。
const gradeDrafts = new WeakMap();
let area = areas[0],
  naiMode = 'direct',
  scoreMode = 'dev',
  year = 0;
let grades = Array(27).fill(0);
let projectedInput = false;
let scrollBeforePicking = 0;
const naishin = () => (naiMode === 'calc' ? { value: gradeEstimate(grades).nai } : valueOf('nai'));

function showMissing(s) {
  const info = document.createElement('div');
  const why = s.id.startsWith('mawashi-')
    ? '2027年度の学科改編により、旧学科の成績を新しい学科の判定には使っていません。'
    : '2026年度の追跡調査に、対応する合格基準値がありません。';
  info.innerHTML = `<p>${s.name}高校 ${s.dept}</p><p>${why} 募集情報は以下から確認できます。</p>
    <div class="facts">${courseFacts(s)}</div>`;
  notice('この学科は判定対象外です', info);
}

function courseOption(s) {
  const button = document.createElement('button');
  button.className = 'school-row';
  button.dataset.id = s.id;
  if (s.id === school?.id) button.setAttribute('aria-current', 'true');
  button.classList.toggle('unavailable', !s.line);
  button.innerHTML = `<span class="sr-only">${s.name}高校 </span><span>${s.dept}</span>
    ${s.line ? (school?.id === s.id ? '<small>選択中</small>' : '') + (s.line.trackingReviewRequired ? '<small>参考値</small>' : '') + icon('next') : '<small>判定対象外</small>' + icon('info')}`;
  button.onclick = () => {
    if (!s.line) return showMissing(s);
    school = s;
    scrollBeforePicking = window.scrollY;
    track('target_school');
    FX.play('lock');
    go('nai');
  };
  return button;
}

function renderSchools() {
  const query = $('#schoolSearch').value;
  const matches = searchSchools(query, area);
  const groups = new Map();
  for (const course of matches) {
    if (!groups.has(course.name)) groups.set(course.name, []);
    groups.get(course.name).push(course);
  }
  $('#clearSearch').hidden = !query;
  $('#schoolCount').textContent = `${groups.size}校・${matches.length}区分`;
  $('#emptySearch').hidden = !!matches.length;
  if (!matches.length) {
    const alternatives = area !== areas[0] ? searchSchools(query) : [];
    $('#resetSearch').dataset.keep = String(!!alternatives.length);
    $('#resetSearch').textContent = alternatives.length
      ? `地域を広げて${alternatives.length}件を表示`
      : 'すべての高校を表示';
  }
  const rows = document.createDocumentFragment();
  for (const [name, courses] of groups) {
    const group = document.createElement('div');
    group.className = 'school-group';
    group.classList.toggle('single', courses.length === 1);
    group.innerHTML = `<span class="campus">${icon('school')}</span>
      <h3>${name}高校</h3><div class="course-options"></div>`;
    const img = schoolPhoto(name);
    if (img) group.querySelector('.campus').append(img);
    group.querySelector('.course-options').append(...courses.map(courseOption));
    rows.append(group);
  }
  $('#schoolList').replaceChildren(rows);
}

function returnToResults() {
  const finder = $('#finder');
  if (window.scrollY > 0 && finder.getBoundingClientRect().top <= 1) {
    const top = $('#schoolList').getBoundingClientRect().top + scrollY - finder.offsetHeight;
    window.scrollTo(0, Math.max(0, top - 12));
  }
  if ((window.visualViewport?.height || innerHeight) < 570) finder.scrollIntoView({ block: 'start' });
}

function setupFinder() {
  const search = $('#schoolSearch');
  areaTabs($('#areaTabs'), area, (a) => {
    area = a;
    renderSchools();
    returnToResults();
  });
  search.oninput = (e) => {
    if (e.isComposing) return;
    renderSchools();
    returnToResults();
  };
  search.addEventListener('compositionend', () => renderSchools());
  search.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const first = $('#schoolList button');
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (first && e.key === 'Enter' && $$('#schoolList button').length === 1) first.click();
      else first?.focus();
    }
    if (e.key === 'Escape') $('#clearSearch').click();
  };
  $('#clearSearch').onclick = () => {
    search.value = '';
    renderSchools();
    returnToResults();
    search.focus();
  };
  $('#resetSearch').onclick = () => {
    area = areas[0];
    pressed($('#areaTabs'), 'area', area);
    if ($('#resetSearch').dataset.keep === 'true') {
      renderSchools();
      returnToResults();
      $('#schoolList button')?.focus();
    } else $('#clearSearch').click();
  };
  $('#schoolList').onkeydown = (e) => {
    const row = e.target.closest('.school-row');
    if (!row || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const buttons = $$('#schoolList button');
    const offset = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1;
    const next = buttons[buttons.indexOf(row) + offset];
    if (next) next.focus();
    else if (offset < 0) search.focus();
  };
}

const padCopy = {
  nai: {
    title: '内申点',
    range: '165点満点',
    marks: [99, 132, 165],
    labels: ['オール3', 'オール4', 'オール5'],
  },
  dev: { title: '模試の偏差値', range: '20〜80', marks: [45, 50, 55, 60], labels: [] },
  score: { title: '5教科合計', range: '300点満点', marks: [100, 150, 200, 250], labels: [] },
};

function buildPad(key) {
  const { min, max, step, unit } = fields[key];
  const { title, range, marks, labels } = padCopy[key];
  const name = inputNames[key];
  const host = pad(key);
  host.innerHTML = `
    <div class="dial-wrap">
      <button class="nudge" aria-label="${title}を減らす" data-add="-1">−</button>
      <div class="pad-dial">
        <svg viewBox="0 0 210 210" aria-hidden="true">
          <circle class="ring-ticks" cx="105" cy="105" r="100"/>
          <circle class="ring-track" cx="105" cy="105" r="88"/>
          <circle class="ring-fill" cx="105" cy="105" r="88" pathLength="100"/>
        </svg>
        <label class="dial-center">
          <span>${title}</span>
          <input id="${name}Input" type="text" inputmode="${key === 'score' ? 'numeric' : 'decimal'}"
            autocomplete="off" enterkeyhint="${key === 'nai' ? 'next' : 'done'}" aria-label="${title}（${range}）"
            aria-describedby="${name}Hint ${name}Error" placeholder="—">
          <small>${range}</small>
        </label>
      </div>
      <button class="nudge" aria-label="${title}を増やす" data-add="1">＋</button>
    </div>
    <div class="pad-control">
      <div id="${name}Hint" class="gauge-value"></div>
      <p id="${name}Error" class="field-error" role="alert" hidden></p>
      <input type="range" id="${name}Slider" min="${min}" max="${max}" step="${step}" value="${min}"
        aria-label="${title}のスライダー">
      <div class="limits"><span>${min}</span><span>${max}</span></div>
      <div class="presets">${marks.map((n, i) => `<button data-preset="${n}">${labels[i] ? '<small>' + labels[i] + '</small>' : ''}${n}${unit}</button>`).join('')}</div>
      <div class="section-row"><span class="input-hint">数字をタップして直接入力できます</span><button class="text-action clear">クリア</button></div>
    </div>`;
  const f = input(key);
  function set(n) {
    const v = n === '' ? '' : Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
    f.value = v;
    if (key === 'nai') projectedInput = false;
    updatePad(key);
    FX.play(n === '' ? 'clear' : 'tick', (v - min) / (max - min));
  }
  host.querySelector('.clear').onclick = () => set('');
  for (const b of host.querySelectorAll('[data-preset]')) b.onclick = () => set(+b.dataset.preset);
  for (const b of host.querySelectorAll('[data-add]')) {
    b.onclick = () => {
      const value = valueOf(key).value;
      set(
        value == null
          ? Number(fields[key].example)
          : value + Number(b.dataset.add) * (key === 'nai' ? 0.5 : 1)
      );
    };
  }
  slider(key).oninput = (e) => set(Number(e.target.value));
  slider(key).addEventListener('click', (e) => {
    if (!f.value) set(Number(e.target.value));
  });
  f.oninput = () => {
    if (key === 'nai') projectedInput = false;
    updatePad(key);
  };
  f.onchange = () => {
    const { value, error } = valueOf(key);
    // iOS では change が次のボタンのタップ途中に届く。ボタンのテキストは置換しない。
    if (!error) {
      f.value = value ?? '';
      f.classList.toggle('wide', f.value.length > 4);
    }
  };
  f.onkeydown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (key === 'nai') nextStep();
      else submit();
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      set((valueOf(key).value ?? min) + (e.key === 'ArrowUp' ? step : -step));
    }
  };
}

function updatePad(key, forcedError) {
  const { value, error } = valueOf(key);
  const { min, max } = fields[key];
  const f = input(key),
    host = pad(key);
  f.classList.toggle('wide', f.value.length > 4);
  const err = forcedError || error;
  const message = host.querySelector('.field-error');
  message.textContent = err || '';
  message.hidden = !err;
  f.setAttribute('aria-invalid', String(!!err));
  slider(key).value = value ?? min;
  slider(key).setAttribute('aria-valuetext', value == null ? '未入力' : String(value) + fields[key].unit);
  const percent = (((value ?? min) - min) / (max - min)) * 100;
  host.style.setProperty('--progress', percent + '%');
  host.querySelector('.ring-fill').style.strokeDashoffset = String(100 - percent);
  host.querySelector('[data-add="-1"]').disabled = value === min;
  host.querySelector('[data-add="1"]').disabled = value === max;
  const hint = host.querySelector('.gauge-value');
  hint.hidden = !!err;
  if (!school) return;
  const target = key === 'score' ? scoreAtLine(school.line.dev) : school.line[key];
  const caption = key === 'nai' ? '内申点' : key === 'dev' ? '偏差値' : '5教科換算';
  const unit = fields[key].unit;
  const delta = value != null ? distance(target, value) : null;
  const text = delta === null ? '' : delta > 0 ? `あと${delta}${unit}` : '基準に到達';
  hint.innerHTML = `<span>80%基準・${caption} <b>${target}${unit}</b></span>${text ? `<strong>${text}</strong>` : ''}`;
  if (key === 'score') {
    hint.innerHTML += `<small>${value != null ? '簡易偏差値 ' + score2dev(value) + ' ／ ' : ''}20 ＋ 合計点 ÷ 5 を四捨五入</small>`;
  }
  if (key === 'nai' && projectedInput && value != null)
    hint.innerHTML += '<small>前回の評定から計算した見込みです</small>';
  host.classList.toggle('hit', delta !== null && delta <= 0);
  const next = $('#nextDev span');
  if (key === 'nai') next.textContent = value == null && !err ? '内申点を省略して次へ' : '学力の入力へ';
  else
    $('#dockBtn span').textContent =
      value == null && !err && naishin().value != null ? '内申点だけで判定する' : '判定する';
}

function toggleMode(type, next) {
  if (type === 'nai') {
    naiMode = next;
    pressed($('#naiModes'), 'mode', next);
    $('#panelCalc').hidden = next !== 'calc';
    $('#panelDirect').hidden = next !== 'direct';
    if (next === 'calc') renderGrades();
    else updatePad('nai');
  } else {
    scoreMode = next;
    pressed($('#devModes'), 'mode', next);
    $('#panelDev').hidden = next !== 'dev';
    $('#panelScore').hidden = next !== 'score';
    updatePad(next);
  }
}

function gradeButtons(name, selected = 0) {
  return [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button aria-label="${name} ${n}" data-grade="${n}" aria-pressed="${selected === n}">${n}</button>`
    )
    .join('');
}
function showEstimate() {
  const { years, count, nai } = gradeEstimate(grades);
  yearTitles.forEach((label, i) => {
    const done = grades.slice(i * 9, i * 9 + 9).filter(Boolean).length;
    $('#years').children[i].querySelector('small').textContent = `${done}/9教科`;
  });
  $('#countGrades').textContent = `入力済み ${count}/27教科`;
  $('#yearPoints').textContent = `${yearTitles[year]}の合計 ${years[year]} / 55点`;
  $('#estimate').innerHTML = `${count < 27 ? '見込み' : ''}内申点 <strong>${nai ?? '—'}</strong> 点`;
  $('#nextDev span').textContent =
    nai == null ? '内申点を省略して次へ' : `${count < 27 ? '見込み' : '内申'}${nai}点で次へ`;
}
function renderGrades() {
  pressed($('#years'), 'year', year);
  const rows = $('#gradeRows');
  rows.innerHTML = subjects
    .map(
      (name, i) => `<div class="grade-row">
    <span>${name}${i >= 5 ? '<small>×1.5</small>' : ''}</span>
    <div class="grade-options" data-subject="${i}" role="group" aria-label="${yearTitles[year]} ${name}">
      ${gradeButtons(name, grades[year * 9 + i])}
    </div></div>`
    )
    .join('');
  const values = grades.slice(year * 9, year * 9 + 9);
  pressed($('#bulkButtons'), 'grade', values.every((v) => v === values[0]) ? values[0] : 0);
  showEstimate();
}

function setupGrades() {
  $('#years').innerHTML = yearTitles
    .map((label, i) => `<button data-year="${i}">${label}<small></small></button>`)
    .join('');
  $('#years').onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    year = +btn.dataset.year;
    renderGrades();
  };
  $('#bulkButtons').innerHTML = gradeButtons('この学年の全教科を');
  $('#bulkButtons').onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const n = +btn.dataset.grade;
    grades.fill(n, year * 9, year * 9 + 9);
    FX.play('tick', n / 5);
    renderGrades();
  };
  $('#clearYear').onclick = () => {
    grades.fill(0, year * 9, year * 9 + 9);
    renderGrades();
    FX.play('clear');
  };
  $('#gradeRows').onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const i = year * 9 + Number(btn.parentElement.dataset.subject);
    grades[i] = grades[i] === +btn.dataset.grade ? 0 : +btn.dataset.grade;
    pressed(btn.parentElement, 'grade', grades[i]);
    const values = grades.slice(year * 9, year * 9 + 9);
    pressed($('#bulkButtons'), 'grade', values.every((v) => v === values[0]) ? values[0] : 0);
    FX.play(grades[i] === 5 ? 'five' : 'tick', grades[i] / 5);
    showEstimate();
  };
}

function validNai() {
  if (!naishin().error) return true;
  go('nai');
  updatePad('nai');
  input('nai').focus();
  return false;
}
function nextStep() {
  if (!validNai()) return;
  track('target_next');
  FX.play('whoosh');
  go('dev');
}
function submit() {
  if (!school) return go('school');
  if (!validNai()) return;
  const { value: nai } = naishin();
  const { value, error } = valueOf(scoreMode);
  if (error || (nai === null && value === null)) {
    updatePad(scoreMode, error || '内申点が未入力です。偏差値か合計点を入力してください。');
    FX.play('err');
    input(scoreMode).focus();
    return;
  }
  const projected = naiMode === 'calc' ? gradeEstimate(grades).count < 27 : projectedInput;
  const answer = judge(school, { nai, projected, [scoreMode === 'dev' ? 'dev' : 'rawScore']: value });
  if (!answer) return;
  scan('target', () => {
    result = answer;
    if (naiMode === 'calc') gradeDrafts.set(answer, { grades: [...grades], year });
    track('target_result');
    go('result', { newResult: true });
  });
}

function restoreInput(r) {
  school = r.school;
  result = r;
  const draft = gradeDrafts.get(r);
  grades = draft ? [...draft.grades] : Array(27).fill(0);
  year = draft?.year ?? 0;
  projectedInput = r.projected;
  input('nai').value = r.nai ?? '';
  input('dev').value = r.rawScore === null ? (r.dev ?? '') : '';
  input('score').value = r.rawScore ?? '';
  toggleMode('nai', draft ? 'calc' : 'direct');
  toggleMode('dev', r.inputMode);
}

function chooseAnother() {
  resetFinder();
  go('school');
}
function resetFinder() {
  area = areas[0];
  pressed($('#areaTabs'), 'area', area);
  $('#schoolSearch').value = '';
  scrollBeforePicking = 0;
}

export function enterTarget(view, prev, restored) {
  if (view === 'school') {
    renderSchools();
    if (prev === 'nai' && scrollBeforePicking > 0) {
      window.scrollTo(0, scrollBeforePicking);
      $('#schoolList [aria-current]')?.focus({ preventScroll: true });
    }
    return;
  }
  if (view === 'result') {
    if (restored) restoreInput(restored);
    if (!result) return go('school');
    renderResult(result);
    return;
  }
  if (!school) return go('school');
  const nai = naishin().value;
  const context = $('[data-scene="' + view + '"] .choice-context');
  context.innerHTML = `<button class="school-context">${icon('school')}<span>${school.name}高校 ${school.dept}</span>${icon('edit')}</button>`;
  context.firstElementChild.onclick = () => go('school');
  if (view === 'nai') {
    const note = qualityNote(school);
    $('#schoolNote').hidden = !note;
    $('#schoolNote').textContent = note;
    toggleMode('nai', naiMode);
  } else {
    const button = document.createElement('button');
    button.innerHTML = `内申 ${nai == null ? '未入力' : nai + '点'}${icon('edit')}`;
    button.onclick = () => go('nai');
    context.append(button);
    $('#devNote').textContent =
      nai == null
        ? '模試の偏差値か、5教科の合計点を入力します。'
        : '空欄のままなら内申点だけで判定します。';
    toggleMode('dev', scoreMode);
  }
}

export function startTarget() {
  clearTarget();
  track('target_start');
  FX.play('launch');
  go('school');
}
export function clearTarget() {
  school = result = null;
  naiMode = 'direct';
  scoreMode = 'dev';
  projectedInput = false;
  year = 0;
  grades.fill(0);
  resetFinder();
  for (const k in fields) input(k).value = '';
}
export function resumeTarget(edit = false) {
  const saved = restoreResult(load(TARGET_KEY));
  if (!saved) return startTarget();
  clearTarget();
  restoreInput(saved);
  track('target_resume');
  go(edit ? 'nai' : 'result');
}

export function initTarget(navigate) {
  go = navigate;
  setupFinder();
  setupGrades();
  for (const key of Object.keys(fields)) buildPad(key);
  for (const button of $$('#naiModes button,#devModes button')) {
    button.onclick = () => toggleMode(button.closest('#naiModes') ? 'nai' : 'dev', button.dataset.mode);
  }
  $('#nextDev').onclick = nextStep;
  $('#backSchool').onclick = () => go('school');
  $('#backNai').onclick = () => go('nai');
  $('#dockBtn').onclick = submit;
  $('#switchSchool').onclick = chooseAnother;
  $('#editInput').onclick = () => go('nai');
  for (const button of $$('[data-step]')) {
    button.onclick = () => {
      const step = button.dataset.step;
      if (button.hasAttribute('aria-current')) return;
      if (step === 'dev') return nextStep();
      go(step);
    };
  }
  initResults({
    navigate: go,
    rerun(answer) {
      const draft = gradeDrafts.get(result);
      if (draft && result.nai === answer.nai) gradeDrafts.set(answer, draft);
      restoreInput(answer);
      go('result', { newResult: true });
    },
  });
}
export const currentAnswer = () => result;
export const hasSchool = () => !!school;
