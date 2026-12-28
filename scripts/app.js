import {
  $,
  $$,
  icon,
  escapeText,
  signed,
  initUI,
  askDelete,
  schoolPhoto,
  cancelScan,
  load,
  store,
  TARGET_KEY,
  TIME_KEY,
  toast,
  dismissToast,
} from './ui.js';
import { restoreResult, resultCaution } from './judgement.js';
import {
  today,
  examGoal,
  calculateTime,
  formatDate,
  dateRange,
  daysUntil,
  examDates,
  fmt,
} from './calendar.js';
import {
  initTarget,
  enterTarget,
  startTarget,
  resumeTarget,
  currentAnswer,
  hasSchool,
  clearTarget,
} from './target.js';
import { initTime, enterTime, startTime, timeMissions, deleteTime, validateTimeSetup } from './time.js';

function showCountdown() {
  const now = today();
  let { start, end, confirmed } = examDates(8, now);
  if (now > end) ({ start, end, confirmed } = examDates(7, now));
  const days = daysUntil(now, start);
  $('#countLabel').textContent =
    now >= start ? '学力検査' : confirmed ? '学力検査まで' : '次の学力検査まで（予測）';
  $('#countDate').textContent = formatDate(now > start ? end : start);
  $('#countDate').dateTime = now > start ? end : start;
  $('#countValue').innerHTML =
    days > 0 ? `あと <strong>${days}</strong> 日` : now === start ? '本日 1日目' : '本日 2日目';
}
function savedCard(copy, open, remove, name) {
  const card = document.createElement('article');
  card.className = 'saved-card';
  const button = document.createElement('button');
  button.className = 'mission-open';
  button.innerHTML = copy;
  button.onclick = open;
  const del = document.createElement('button');
  del.className = 'icon-button delete-saved danger';
  del.setAttribute('aria-label', name + 'を削除');
  del.innerHTML = icon('trash');
  del.onclick = () =>
    askDelete(name, () => {
      if (remove()) {
        renderSaved(true);
        toast('保存したデータを削除しました');
        ($('#saved').hidden ? $('#startJudge') : $('#editSaved')).focus();
      }
    });
  card.append(button, del);
  $('#savedMissionList').append(card);
  return card;
}
function savedMetric(label, grade, gap, unit = '') {
  const summary = grade ? grade + ' ' + signed(gap) + unit : '未入力';
  return `<span>${label} ${summary}</span>`;
}
function renderSaved(managing = false) {
  const target = restoreResult(load(TARGET_KEY));
  const now = today();
  const missions = timeMissions().sort((a, b) => {
    // 当日・開催中→直近の予定→終了した目標の順。削除や保存データの書き換えはしない。
    if (a.endDate < now && b.endDate < now) return b.endDate.localeCompare(a.endDate);
    return Number(a.endDate < now) - Number(b.endDate < now) || a.targetDate.localeCompare(b.targetDate);
  });
  const list = $('#savedMissionList');
  list.replaceChildren();
  if (target) {
    const { school, overall, pct, naiGrade, devGrade } = target;
    const title = school.name + '高校 ' + school.dept;
    const display = resultCaution(target) ? '参考判定' : `目安 ${pct}%`;
    const card = savedCard(
      `<span class="result-badge" data-grade="${overall}">${overall}</span>
      <span class="saved-name"><small>${school.past ? '旧区分の参考判定' : '志望校'} ・ ${display}</small><b>${title}</b>
      <span class="saved-metrics"><span class="sr-only">合格基準との差</span>
        ${savedMetric('内申', naiGrade, target.naiGap, '点')}
        ${savedMetric('学力', devGrade, target.devGap)}
      </span></span>${icon('next')}`,
      () => resumeTarget(),
      () => store(TARGET_KEY, null),
      title + 'の判定'
    );
    const img = schoolPhoto(school.name);
    if (img) card.prepend(img);
    const update = document.createElement('button');
    update.className = 'text-action update-target';
    update.innerHTML = icon('edit') + '再判定';
    update.onclick = () => resumeTarget(true);
    card.append(update);
  }
  for (const mission of missions) {
    const calc = calculateTime(mission);
    const exam = examGoal(mission);
    if (calc.error) continue;
    const tag = calc.expired
      ? '終了'
      : calc.active
        ? mission.dateRange
          ? '開催中'
          : '本日'
        : `あと ${fmt(calc.days)} 日`;
    const status = mission.manualDate ? '手動設定' : exam && mission.examYear !== 2027 ? '予測日' : '';
    const copy = `<span class="time-mark">${icon(exam ? 'calendar' : 'flag')}</span>
      <span class="saved-name"><small>${tag}${calc.days ? ' ・ ' + fmt(calc.total) + '時間' : ''}${status ? ' ・ ' + status : ''}</small>
      <b>${escapeText(mission.goalName)}</b><span>${dateRange(calc.start, calc.end)}</span></span>${icon('next')}`;
    const card = savedCard(
      copy,
      () => startTime({ mission }),
      () => deleteTime(mission.id),
      mission.goalName
    );
    card.classList.add('time-accent');
    card.classList.toggle('active-day', calc.active);
  }
  $('#saved').hidden = !list.children.length;
  $('#sceneTitle').classList.toggle('has-saved', !$('#saved').hidden);
  $('#moreSaved').setAttribute('aria-expanded', 'false');
  setManaging(managing && !$('#saved').hidden);
}
function showSavedList(expanded) {
  const button = $('#moreSaved');
  const rest = $$('#savedMissionList .saved-card').slice(2);
  const managing = $('#saved').classList.contains('managing');
  for (const item of rest) item.hidden = !(expanded || managing);
  button.hidden = managing || !rest.length;
  button.setAttribute('aria-expanded', String(expanded));
  button.innerHTML = (expanded ? '閉じる' : `ほかの目標（${rest.length}件）`) + icon('down');
}
$('#moreSaved').onclick = (e) => {
  const expanding = $('#moreSaved').getAttribute('aria-expanded') !== 'true';
  showSavedList(expanding);
  if (expanding && e.detail === 0) $('#savedMissionList .saved-card:nth-child(3) button').focus();
};
function setManaging(value) {
  $('#editSaved').setAttribute('aria-pressed', String(value));
  $('#editSaved').textContent = value ? '完了' : '管理';
  $('#saved').classList.toggle('managing', value);
  showSavedList($('#moreSaved').getAttribute('aria-expanded') === 'true');
}
$('#editSaved').onclick = () => setManaging(!$('#saved').classList.contains('managing'));

// 戻る・進むには画面番号だけを使う。入力・結果はURLにもhistory.stateにも残さない。
const boot = Date.now();
let depth = 0;
const views = [{ name: 'home' }];
const stepList = ['school', 'nai', 'dev'];
let active = 'home';
history.scrollRestoration = 'manual';
history.replaceState({ boot, depth }, '');
function show({ name, answer }) {
  const prev = active;
  cancelScan();
  if (name !== 'home' && !prev.startsWith('time')) dismissToast();
  $$('dialog[open]').forEach((d) => d.close());
  active = name;
  document.body.dataset.view = name;
  $('#workspace').hidden = name === 'home';
  const scene = $('[data-scene="' + name + '"]');
  for (const section of $$('[data-scene]')) section.hidden = section !== scene;
  window.scrollTo(0, 0);
  if (name === 'home') {
    clearTarget();
    showCountdown();
    renderSaved();
  } else {
    const step = stepList.indexOf(name);
    $('#steps').hidden = step < 0;
    $('#flowName').hidden = step >= 0;
    $('#flowName').textContent =
      name === 'result'
        ? 'TARGET SCAN ／ 判定結果'
        : name === 'timeResult'
          ? 'TIME SCAN ／ 計算結果'
          : 'TIME SCAN';
    for (const [i, b] of $$('#steps button').entries()) {
      b.disabled = i > 0 && !hasSchool();
      b.classList.toggle('done', i < step);
      b.querySelector('span').innerHTML = i < step ? icon('check') : String(i + 1);
      if (step === i) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    }
  }
  const fromResult = name.startsWith('time') && views.slice(0, depth).some((v) => v.name === 'result');
  const undo = name === 'result' && views[depth - 1]?.name === 'result';
  $('#undoResult').hidden = !undo;
  $('.flow-home[data-home]').hidden = fromResult || undo;
  $('#backResult').hidden = !fromResult;
  $('#customGoal').hidden = name !== 'home';
  if (name.startsWith('time')) enterTime(name, fromResult);
  else if (name !== 'home') enterTarget(name, prev, answer);
  if (active === name && !scene.contains(document.activeElement))
    scene.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
}

function navigate(name, options = {}) {
  if (name === 'backToResult') {
    let target = depth;
    while (target > 0 && views[target].name !== 'result') target--;
    if (target < depth) history.go(target - depth);
    return;
  }
  if (name === 'home' && depth > 0) {
    history.go(-depth);
    return;
  }
  if (active === name && !options.newResult) return;
  if (!options.newResult && depth > 0 && views[depth - 1].name === name) {
    history.back();
    return;
  }
  views.length = ++depth;
  const page = { name, answer: name === 'result' ? currentAnswer() : undefined };
  views.push(page);
  history.pushState({ boot, depth }, '');
  show(page);
}
window.addEventListener('popstate', (e) => {
  const i = e.state?.boot === boot ? e.state.depth : 0;
  depth = views[i] ? i : 0;
  if (!depth) views.length = 1;
  // 範囲外の入力に対して古い結果を描画しない。履歴も入力画面へ戻す。
  if (views[depth].name === 'timeResult' && !validateTimeSetup()) {
    history.back();
    return;
  }
  show(views[depth]);
});

initUI();
initTarget(navigate);
initTime(navigate);
for (const button of $$('[data-home]')) {
  button.onclick = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (active === 'home') window.scrollTo(0, 0);
    else navigate('home');
  };
}
for (const button of $$('#startJudge,[data-start]')) button.onclick = startTarget;
$('#startTime').onclick = $('#planTime').onclick = () => startTime();
$('#backResult').onclick = () => navigate('backToResult');
$('#undoResult').onclick = () => history.back();
$('#customGoal').onclick = () => {
  $('#guide').close();
  startTime({ customGoal: true });
};
showCountdown();
renderSaved();

let day = today();
function refresh() {
  if (day === today()) return;
  day = today();
  showCountdown();
  if (active === 'home') renderSaved();
  if (active.startsWith('time')) enterTime(active);
}
function scheduleRefresh() {
  const next = 86_400_000 - ((Date.now() + 9 * 3_600_000) % 86_400_000);
  setTimeout(() => {
    refresh();
    scheduleRefresh();
  }, next + 500);
}
scheduleRefresh();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
window.addEventListener('pageshow', refresh);
window.addEventListener('storage', (e) => {
  if (active === 'home' && [null, TIME_KEY, TARGET_KEY].includes(e.key)) renderSaved();
});

let installPrompt;
const standalone = matchMedia('(display-mode: standalone)');
function installGuide() {
  $('#homeInstall').hidden =
    standalone.matches ||
    navigator.standalone ||
    (!installPrompt && !matchMedia('(pointer:coarse)').matches);
  $('#homeInstallBtn').textContent = installPrompt ? '追加する' : '追加方法';
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  installGuide();
});
window.addEventListener('appinstalled', () => {
  $('#homeInstall').hidden = true;
});
standalone.addEventListener?.('change', installGuide);
$('#homeInstallBtn').onclick = async () => {
  if (installPrompt) {
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      installPrompt = null;
      installGuide();
    }
  } else {
    const help = $('#homeInstallHelp');
    help.textContent =
      /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel'
        ? 'Safariの共有メニューで「ホーム画面に追加」を選びます。'
        : 'ブラウザのメニューで「ホーム画面に追加」または「アプリをインストール」を選びます。';
    help.hidden = !help.hidden;
  }
};
installGuide();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // 入力途中の利用者を強制的にリロードせず、更新操作はホームにだけ表示。
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      $('#versionNotice').hidden = false;
    });
    $('#applyVersion').onclick = () => location.reload();
  }
  navigator.serviceWorker.register('/service-worker.js', { updateViaCache: 'none' }).catch(() => {
    // 閲覧モードやブラウザ設定で利用できない場合も、オンラインでの判定は継続。
  });
}
