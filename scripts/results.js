import {
  areas,
  schools,
  searchSchools,
  fields,
  labels,
  judge,
  restoreResult,
  snapshot,
  distance,
  scoreAtLine,
  nearby,
  score2dev,
  resultCaution,
} from './judgement.js';
import { $, $$, icon, signed, load, store, TARGET_KEY, track, openDialog, toast } from './ui.js';
import { areaTabs } from './regions.js';
import { schoolWebsite } from '../data/courses.js';
import { FX } from './sound.js';
import { today, formatDate } from './calendar.js';

const prefecture =
  'https://www.pref.okinawa.jp/_res/projects/default_project/_page_/001/041/122/09hijyu4.pdf';
let current, trial, comparisonArea;
let navigate, rerun;

export function courseFacts(s) {
  if (s.past)
    return `<h3>旧区分の判定</h3><p>2026年度の区分で表示しています。現在の募集区分で再度ご確認ください。</p>`;
  const history =
    s.line &&
    s.line.verified !== false &&
    !s.line.trackingReviewRequired &&
    Number.isFinite(s.line.rT) &&
    Number.isFinite(s.line.rI)
      ? `<details class="ratios">
         <summary>2026年度の倍率を見る</summary>
         <dl><div><dt>特色選抜</dt><dd>${s.line.rT.toFixed(2)}倍</dd></div>
         <div><dt>一般選抜</dt><dd>${s.line.rI.toFixed(2)}倍</dd></div></dl>
         <p>${s.line.dataScopeNote ? '学科全体の共通値です。' : ''}前年度の倍率です。今回の判定には使いません。</p>
       </details>`
      : '';
  return `<h3>${icon('school')}2027年度の募集情報</h3>
    <dl>
      <div><dt>募集定員</dt><dd>${s.capacity}人</dd></div>
      <div><dt>調査書と学力検査等の比重</dt><dd>${s.weight}：${10 - s.weight}</dd></div>
    </dl>
    <p>比重は一般選抜のものです。この判定には反映していません。</p>
    <div class="fact-links">
      <a class="text-action" href="${prefecture}" rel="noopener noreferrer" target="_blank">県の比重表（PDF）${icon('out')}</a>
      <button class="text-action" data-school-page="${s.id}" aria-label="高校公式サイトを別のタブで開く">高校公式サイト${icon('out')}</button>
    </div>${history}`;
}

function differenceText(n, unit = '') {
  if (n === null) return '未入力';
  if (n === 0) return '基準に到達';
  if (n > 0) return `基準 ＋${n}${unit}`;
  return `あと${-n}${unit}`;
}

function metric(key) {
  const isNai = key === 'nai';
  const { school, rawScore, projected } = current;
  const base = school.line[key],
    value = current[key];
  const { name, max, unit } = fields[key];
  const gap = current[key + 'Gap'];
  const grade = current[key + 'Grade'];
  const pct = (v) => (100 * v) / max + '%';
  const title = isNai && projected ? '内申点（見込み）' : !isNai && rawScore !== null ? '簡易偏差値' : name;
  const row = document.createElement('button');
  row.className = 'metric';
  row.setAttribute('aria-description', title + 'を変更するにはこの項目を押します。');
  if (grade) row.dataset.grade = grade;
  row.innerHTML = `<span class="metric-top"><b>${title}</b>
    ${grade ? `<span class="grade-tag">${grade}判定</span>` : ''}
    <strong>${differenceText(gap, unit)}</strong>${icon('edit')}</span>
    <span class="bar" style="--bar:${pct(value ?? 0)};--line-position:${pct(base)}"></span>
    <span class="metric-values"><span>${value === null ? 'タップして入力' : `現在 <b>${value}${unit}</b>`}</span>
    <span>基準 <b>${base}${unit}</b></span></span>`;
  if (!isNai && rawScore !== null) {
    row.innerHTML += `<small>5教科 ${rawScore}点 → 簡易偏差値 ${value}（本サービスの換算）</small>`;
  }
  row.onclick = () => navigate(isNai ? 'nai' : 'dev');
  return row;
}

function renderAdvice(r) {
  const { naiGap: n, devGap: d, nai, dev, school, rawScore } = r;
  const tips = [];
  const isScore = rawScore !== null;
  const tasks = [];
  if (n < 0) tasks.push(`内申点をあと${-n}点`);
  if (d < 0)
    tasks.push(isScore ? `5教科をあと${scoreAtLine(school.line.dev) - rawScore}点` : `偏差値をあと${-d}`);
  if (nai === null || dev === null)
    tips.push(`${nai === null ? '内申点' : '学力'}も入力すると、両方の基準と比べられます。`);
  let title;
  if (tasks.length) {
    title = tasks.join('、') + '。';
    if (isScore && d < 0) {
      tips.push(
        `この換算では合計${scoreAtLine(school.line.dev)}点で偏差値${school.line.dev}に届きます。実際の入試の合格最低点とは異なります。`
      );
    }
    if (n < 0 && (d === null || n / 2.4 <= d)) {
      tips.push(
        '実技4教科の評定が1つ上がると、計算上は1.5点分です。次の課題で何を改善できるか、教科の先生に聞いてみましょう。'
      );
    } else if (d < 0) {
      tips.push(
        '直近の模試で「分かっていたのに落とした問題」を1つ選び、時間を測って解き直してみましょう。'
      );
    }
  } else {
    title =
      nai === null
        ? '学力は基準に到達しています。'
        : dev === null
          ? '内申点は基準に到達しています。'
          : 'どちらも基準に届いています。';
    if (nai !== null && dev !== null)
      tips.push(
        '次は本番と同じ時間で過去問を1回分。時間が足りなかった問題を記録して、次の演習で解く順番を調整しましょう。'
      );
  }
  const next = $('#nextGoal');
  next.replaceChildren();
  if (tasks.length > 1) {
    tasks.forEach((part, i) => {
      const text = document.createElement('span');
      text.textContent = part + (i === tasks.length - 1 ? '。' : '、');
      next.append(text);
    });
  } else next.textContent = title;
  $('#adviceText').textContent = tips.join('');
}

export function qualityNote(s) {
  if (s.past) return '旧区分の参考判定です。2027年度の新しい募集区分の判定ではありません。';
  if (s.line.trackingReviewRequired || s.line.verified === false)
    return 'この学科の追跡データは原資料の再確認が必要です。判定は参考値としてご覧ください。';
  if (s.line.dataScopeNote) return 'この基準は学科全体の共通値です。コース別の数値ではありません。';
  return '';
}
function sameValues(a, b) {
  return (
    a.school.id === b.school.id &&
    a.nai === b.nai &&
    a.dev === b.dev &&
    a.rawScore === b.rawScore &&
    a.projected === b.projected
  );
}
function renderSavedComparison(r) {
  const saved = restoreResult(load(TARGET_KEY));
  const note = $('#vsLast');
  note.hidden = true;
  const same = saved && sameValues(r, saved);
  if (!same && saved?.school.id === r.school.id) {
    const diff = [];
    if (saved.nai != null && r.nai != null) diff.push(`内申 ${signed(distance(r.nai, saved.nai))}点`);
    if (saved.rawScore != null && r.rawScore != null)
      diff.push(`5教科 ${signed(distance(r.rawScore, saved.rawScore))}点`);
    else if (saved.dev != null && r.dev != null && r.inputMode === saved.inputMode)
      diff.push(`偏差値 ${signed(distance(r.dev, saved.dev))}`);
    if (diff.length) {
      const date = saved.savedAt
        ? new Date(saved.savedAt).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })
        : '';
      note.textContent = `前回の保存${date ? '（' + date + '）' : ''}と比較　${diff.join(' ／ ')}`;
      note.hidden = false;
    }
  }
  $('#targetSavePrimary span').textContent = same
    ? '保存済み・ホームへ'
    : saved
      ? '判定を更新してホームへ'
      : '判定を保存してホームへ';
  $('#targetSaveText').textContent = same
    ? 'このブラウザに保存されています。'
    : saved
      ? `このブラウザに保存した「${saved.school.name}高校 ${saved.school.dept}」の判定を上書きします。`
      : 'このブラウザに1件保存します。共用端末では保存を控えてください。';
  $('#targetSaveSkip').textContent = saved ? '更新せずホームへ' : '保存せずホームへ';
  $('#targetSaveSkip').hidden = Boolean(same);
}
export function renderResult(r) {
  current = r;
  const { school: s, overall, pct } = r;
  const card = $('#verdictCard');
  card.dataset.grade = overall;
  $('#rSchoolTag').textContent = s.name + '高校';
  $('#rCourse').textContent = s.dept;
  $('#rLetter').textContent = overall;
  $('#seal').dataset.size = String(overall.length);
  $('#rSub').textContent = overall === 'A' ? '基準に到達' : labels[overall];
  $('#rScope').textContent =
    r.dev == null ? '内申点だけの目安' : r.nai == null ? '学力だけの目安' : '合格可能性の目安';
  $('#rPctNum').textContent = pct;
  $('#pctFill').style.strokeDashoffset = String(100 - pct);
  const caution = resultCaution(r);
  const mixed = caution === 'mixed';
  card.classList.toggle('limited', !!caution);
  $('.finding .pct').hidden = !!caution;
  $('#rPriority').hidden = !caution;
  const reference = $('#referencePct');
  reference.open = false;
  reference.hidden = !caution;
  if (caution) {
    $('#rScope').textContent = mixed ? '先に確認したい項目' : '追跡データの確認が必要';
    const naiLower = r.naiGrade > r.devGrade;
    $('#rPriority').textContent = mixed
      ? naiLower
        ? `内申 あと${-r.naiGap}点`
        : `偏差値 あと${-r.devGap}`
      : '参考判定';
    reference.querySelector('p').textContent =
      `独自の換算式では${pct}%です。` +
      (mixed
        ? '内申点と学力の基準との差を平均すると、片方の高い成績がもう一方の不足を補うためです。'
        : '追跡データに確認が必要なため参考値です。') +
      '実際の合格率とは異なります。';
  }
  const notes = [qualityNote(s)];
  if (r.nai === null || r.dev === null)
    notes.push(`${r.dev === null ? '学力' : '内申点'}は未入力です。片方の成績だけを使った参考判定です。`);
  else if (mixed)
    notes.push(`内申は${r.naiGrade}、学力は${r.devGrade}判定です。総合判定は低い方に合わせています。`);
  if (r.projected) notes.push('未入力の評定は、入力済みの平均で補っています。');
  $('#scopeNote').textContent = notes.join('');
  $('#scopeNote').hidden = !$('#scopeNote').textContent;
  $('#breakdown').replaceChildren(metric('nai'), metric('dev'));
  $('#courseFacts').innerHTML = courseFacts(s);
  $('#tryPanel').open = false;
  renderSavedComparison(r);
  renderAdvice(r);
  setupTrial(r);
  card.classList.remove('reveal');
  void card.offsetWidth;
  card.classList.add('reveal');
}

// 試算は明示的に「再判定」を選ぶまで、入力欄・共有・保存と分けて扱う。
function setupTrial(r) {
  const box = $('#trialFields');
  box.replaceChildren();
  const keys = [];
  if (r.nai !== null) keys.push('nai');
  if (r.dev !== null) keys.push(r.rawScore === null ? 'dev' : 'score');
  for (const key of keys) {
    const { min, max, step, name, unit } = fields[key];
    const v = key === 'score' ? r.rawScore : r[key];
    const base = key === 'score' ? scoreAtLine(r.school.line.dev) : r.school.line[key];
    const row = document.createElement('div');
    row.className = 'trial-field';
    row.innerHTML = `<div class="section-row">
      <label for="trial-${key}">${name} <b></b>${unit}</label>
      <button class="text-action"><span class="sr-only">試算の${name}を</span>${key === 'score' ? '換算' : ''}基準の${base}${unit}にする</button>
      </div>
      <input id="trial-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${v}">
      <div class="metric-values"><span>元の値 ${v}${unit}</span><span class="difference"></span></div>`;
    const slider = row.querySelector('input');
    const update = () => {
      const value = Number(slider.value);
      row.querySelector('b').textContent = value;
      row.querySelector('.difference').textContent = signed(distance(value, v)) + unit;
      slider.style.setProperty('--progress', ((value - min) / (max - min)) * 100 + '%');
    };
    slider.oninput = () => {
      update();
      reflectTrial(keys);
    };
    row.querySelector('button').onclick = () => {
      slider.value = base;
      slider.oninput();
    };
    update();
    box.append(row);
  }
  reflectTrial(keys);
}
function reflectTrial(keys) {
  const values = {};
  for (const k of keys) values[k === 'score' ? 'rawScore' : k] = Number($('#trial-' + k).value);
  values.projected = current.projected && values.nai === current.nai;
  trial = judge(current.school, values);
  const status = $('#trialResult');
  status.dataset.grade = trial.overall;
  const caution = resultCaution(trial);
  const impact =
    caution === 'review'
      ? '参考値'
      : caution === 'mixed'
        ? `内申 ${trial.naiGrade}・学力 ${trial.devGrade}`
        : `${trial.pct}%` + (resultCaution(current) ? '' : `（${signed(trial.pct - current.pct)}pt）`);
  status.innerHTML = `<span>試算 <b>${trial.label}</b></span>
    <span>${trial.rawScore === null ? '' : '簡易偏差値 ' + score2dev(trial.rawScore) + ' ／ '}${impact}</span>`;
  $('#useTrial').disabled = sameValues(trial, current);
}

function compareRow(r) {
  const { school: s } = r;
  const note = qualityNote(s);
  const caution = resultCaution(r);
  return `<span data-grade="${r.overall}" class="result-badge">${r.overall}</span>
    <span class="row-name"><b>${s.name}高校</b><span>${s.dept}</span>
    <small>基準　内申 ${s.line.nai} ／ 偏差値 ${s.line.dev}</small>
    ${note ? `<small class="warn">${note}</small>` : ''}</span>
    ${caution ? `<small>${caution === 'review' ? '参考値' : '判定差あり'}</small>` : `<strong>${r.pct}%</strong>`}`;
}
function renderComparison() {
  const matches = new Set(searchSchools($('#compareSearch').value, comparisonArea).map((s) => s.id));
  const ranked = nearby(current).filter((r) => matches.has(r.school.id));
  $('#compareHint').textContent = ranked.length
    ? `成績と基準の差が小さい順（${ranked.length}件）。選ぶと結果を表示します。`
    : '比較できる別の学科がありません。条件を変えてください。';
  $('#nearbyList').innerHTML = ranked
    .map(
      (r, i) => `<button class="comparison-row" data-index="${i}">${compareRow(r)}${icon('next')}</button>`
    )
    .join('');
  $('#nearbyList').onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    $('#compare').close();
    rerun(ranked[Number(btn.dataset.index)]);
  };
  $('#nearbyList').scrollTop = 0;
}
function compare() {
  track('target_compare');
  comparisonArea = areas[0];
  $('#compareCurrent').innerHTML =
    `<small>いまの志望校</small><div class="comparison-row">${compareRow(current)}</div>`;
  $('#compareSearch').value = '';
  areaTabs($('#compareAreas'), comparisonArea, (a) => {
    comparisonArea = a;
    renderComparison();
  });
  renderComparison();
  openDialog('compare');
}

const siteUrl = 'https://okinawa-goukaku.jp/';
const shareTitle = '沖縄県立高校入試 合格判定シミュレーター';
function shareText() {
  const name = $('#includeSchool').checked
    ? current.school.name + '高校 ' + current.school.dept + '\n'
    : '';
  const scope = current.nai === null ? '学力のみ・' : current.dev === null ? '内申点のみ・' : '';
  const estimate = resultCaution(current) ? '参考判定' : `合格可能性の目安 ${current.pct}%`;
  return `${shareTitle}\n${name}${current.label}（${scope}${estimate}）\n${siteUrl}`;
}

async function shareOrCopy(text, native, isApp) {
  const feedback = (msg) => {
    if (isApp) toast(msg);
    else $('#shareStatus').textContent = msg;
  };
  try {
    if (native && navigator.share) {
      await navigator.share({ title: shareTitle, text });
      track('share');
      return;
    }
    await navigator.clipboard.writeText(text);
    feedback('コピーしました');
    track('share');
  } catch (error) {
    if (error.name !== 'AbortError') window.prompt('テキストをコピーしてください', text);
  }
}

function setupSharing() {
  $('#shareApp').onclick = () => shareOrCopy(shareTitle + '\n' + siteUrl, true, true);
  const update = () => {
    $('#shareText').textContent = shareText();
    $('#shareStatus').textContent = '';
  };
  $('[data-dialog="share"]').onclick = () => {
    $('#nativeShare').hidden = !navigator.share;
    $('#includeSchool').checked = false;
    update();
  };
  $('#includeSchool').onchange = update;
  for (const btn of $$('[data-share]')) {
    btn.onclick = () => {
      const method = btn.dataset.share;
      const text = shareText();
      if (method === 'copy' || method === 'native') return shareOrCopy(text, method === 'native', false);
      const destination =
        method === 'line' ? 'https://line.me/R/share?text=' : 'https://twitter.com/intent/tweet?text=';
      window.open(destination + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
      track('share');
    };
  }
}

export function initResults(actions) {
  ({ navigate, rerun } = actions);
  $('#compareButton').onclick = compare;
  $('#compareSearch').oninput = renderComparison;
  $('#tryPanel').ontoggle = () => {
    if ($('#tryPanel').open) track('target_try');
  };
  $('#resetTrial').onclick = () => setupTrial(current);
  $('#useTrial').onclick = () => rerun(trial);
  $('#targetSavePrimary').onclick = () => {
    const old = restoreResult(load(TARGET_KEY));
    if (old && sameValues(old, current)) return navigate('home');
    if (!store(TARGET_KEY, snapshot(current))) return;
    track('target_save');
    FX.play('lock');
    navigate('home');
    toast(old ? 'ホームの判定を更新しました' : '判定をホームに保存しました');
  };
  window.addEventListener('beforeprint', () => {
    $('#printDate').textContent = '出力日　' + formatDate(today());
  });
  $('#printResult').onclick = () => window.print();
  // 自動の外部リンク計測に志望校のURLを含めない。明示的な操作のときだけ開く。
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-school-page]');
    if (!link) return;
    const school = schools.find((s) => s.id === link.dataset.schoolPage);
    if (school) window.open(schoolWebsite(school), '_blank', 'noopener,noreferrer');
  });
  setupSharing();
}
