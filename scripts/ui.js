import { FX } from './sound.js';
import { photos } from '../data/photos.js';

export const $ = (selector) => document.querySelector(selector);
export const $$ = (selector) => [...document.querySelectorAll(selector)];
export const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const signed = (n) => (n > 0 ? '+' + n : n === 0 ? '±0' : '−' + Math.abs(n));
export const escapeText = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c]
  );

export function pressed(parent, key, value) {
  for (const button of parent.querySelectorAll(`[data-${key}]`)) {
    button.setAttribute('aria-pressed', String(button.dataset[key] === String(value)));
  }
}
export const TARGET_KEY = 'targetScanSavedResultV1';
export const TIME_KEY = 'timeScanMissionsV1';
export function load(key, fallback = null) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    toast(
      value === null
        ? '削除できませんでした。ブラウザの設定をご確認ください。'
        : 'この端末では保存できません。結果はこのまま確認できます。'
    );
    return false;
  }
}

// 工程だけを計測する。学校・検索語・数値・目標名・年度・結果をイベントに含めない。
const events = new Set([
  'target_start',
  'target_school',
  'target_next',
  'target_result',
  'target_try',
  'target_compare',
  'target_save',
  'target_resume',
  'time_start',
  'time_result',
  'time_save',
  'time_resume',
  'share',
]);
export function track(name) {
  if (!events.has(name)) return;
  // 解析タグをブロックする端末や拡張機能の影響で、判定を中断させない。
  try {
    window.gtag?.('event', name);
  } catch {}
}

let toastTimer;
export function dismissToast() {
  clearTimeout(toastTimer);
  $('#toast').classList.remove('shown');
}
export function toast(text) {
  clearTimeout(toastTimer);
  const box = $('#toast');
  box.textContent = text;
  box.classList.add('shown');
  toastTimer = setTimeout(() => box.classList.remove('shown'), 2600);
}

export function openDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog.open) return;
  if (id === 'credits') renderCredits();
  dialog.showModal();
  dialog.scrollTop = 0;
}
export function notice(title, message) {
  $('#noticeTitle').textContent = title;
  $('#noticeBody').replaceChildren(message);
  openDialog('notice');
}
export function askDelete(label, onConfirm) {
  const body = document.createElement('div');
  body.innerHTML = `<p>「${escapeText(label)}」をこのブラウザから削除します。元には戻せません。</p>
    <div class="confirm-tools"><button class="secondary" data-close>キャンセル</button>
    <button class="secondary danger">削除する</button></div>`;
  body.querySelector('.danger').onclick = () => {
    $('#notice').close();
    onConfirm();
  };
  notice('保存したデータを削除しますか？', body);
}

// どの学校を選んでも、取得する公開画像の組み合わせは同じにする。
// 画面を開くまで遅延し、通信量節約や画像取得失敗では代替アイコンのまま使える。
const photoIndices = new Map(photos.map((p, i) => [p.name, i]));
export function schoolPhoto(name) {
  if (navigator.connection?.saveData) return null;
  const i = photoIndices.get(name.replace(/（定）/g, ''));
  if (i === undefined) return null;
  const frame = document.createElement('span');
  frame.className = 'school-image';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.setProperty('--tile-x', ((i % 8) * 100) / 7 + '%');
  frame.style.setProperty('--tile-y', (Math.floor(i / 8) * 100) / 7 + '%');
  return frame;
}

const licenses = {
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
};
function renderCredits() {
  const links = $('#creditLinks');
  if (links.children.length) return;
  for (const photo of photos) {
    const item = document.createElement('div');
    const link = document.createElement('a');
    link.textContent = photo.name + '高校';
    link.href = photo.source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const credit = document.createElement('span');
    credit.textContent = photo.author;
    const url = licenses[photo.license];
    const license = document.createElement(url ? 'a' : 'span');
    if (url) {
      license.href = url;
      license.target = '_blank';
      license.rel = 'noopener noreferrer';
    }
    license.textContent = photo.license;
    item.append(link, credit, license);
    links.append(item);
  }
}
let finishTimer;
export function cancelScan() {
  clearTimeout(finishTimer);
  $('#scanStage').hidden = true;
  $('main').inert = false;
  $('.site-head').inert = false;
}
export function scan(kind, done) {
  if (!$('#scanStage').hidden) return;
  const time = kind === 'time';
  const finish = () => {
    cancelScan();
    done();
    FX.play(time ? 'lock' : 'stamp');
  };
  if (reduced()) return finish();
  $('#scanStage').classList.toggle('time-accent', time);
  $('#scanText').textContent = time ? '残り時間を計算しています' : '志望校の基準と照合しています';
  $('#scanStage').hidden = false;
  $('main').inert = true;
  $('.site-head').inert = true;
  FX.play('scanStart');
  finishTimer = setTimeout(finish, 600);
}

export function initUI() {
  const theme = $('#themeToggle');
  function reflectTheme() {
    const light = document.documentElement.dataset.theme === 'light';
    theme.innerHTML = icon(light ? 'moon' : 'sun');
    theme.title = light ? 'ダークモードに切り替える' : 'ライトモードに切り替える';
    theme.setAttribute('aria-label', theme.title);
    $('meta[name="theme-color"]').content = light ? '#f2f7fe' : '#091329';
  }
  reflectTheme();
  theme.onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'light' ? 'night' : 'light';
    try {
      localStorage.setItem('appThemeV1', root.dataset.theme);
    } catch {}
    reflectTheme();
    FX.play('tap');
  };
  const fx = $('#fxToggle');
  function reflectFX() {
    fx.setAttribute('aria-pressed', String(FX.enabled));
    fx.title = FX.enabled ? '効果音をオフにする' : '効果音をオンにする';
    fx.innerHTML = icon(FX.enabled ? 'sound' : 'mute');
  }
  FX.enabled = load('fxmode') === 1;
  reflectFX();
  fx.onclick = () => {
    FX.enabled = !FX.enabled;
    try {
      localStorage.setItem('fxmode', FX.enabled ? '1' : '0');
    } catch {}
    reflectFX();
    FX.play('powerOn');
    toast(FX.enabled ? '効果音をオンにしました' : '効果音をオフにしました');
  };
  document.addEventListener(
    'pointerdown',
    () => {
      if (FX.enabled) FX.ensure();
    },
    { passive: true }
  );

  const explanation = $('#explanation').cloneNode(true);
  explanation.removeAttribute('id');
  $('#method').append(explanation);
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-close],[data-dialog]');
    if (btn?.hasAttribute('data-close')) btn.closest('dialog').close();
    if (btn?.dataset.dialog) openDialog(btn.dataset.dialog);
    if (e.target instanceof HTMLDialogElement) {
      const { left, right, top, bottom } = e.target.getBoundingClientRect();
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) e.target.close();
    }
  });
}
