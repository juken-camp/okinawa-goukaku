// 判定と試算・他校比較・保存データの復元は、必ず同じ計算を使う。
import { tracking } from '../data/tracking.js';
import { courses } from '../data/courses.js';

export const DATA_YEAR = 2026;
export const ADMISSION_YEAR = 2027;
export const subjects = ['国語', '社会', '数学', '理科', '英語', '音楽', '美術', '保健体育', '技術家庭'];
export const fields = {
  nai: { name: '内申点', min: 0, max: 165, step: 0.5, unit: '点', example: '120' },
  dev: { name: '偏差値', min: 20, max: 80, step: 0.1, unit: '', example: '55' },
  score: { name: '5教科合計', min: 0, max: 300, step: 1, unit: '点', example: '180' },
};
export const labels = {
  AAA: '内申・学力ともにA判定',
  AA: '内申・学力ともにA判定',
  A: '合格圏',
  B: '合格ラインまであと一歩',
  C: 'ボーダーライン',
  D: '挑戦圏',
  E: '要対策',
};

const original = new Map(tracking.map((row) => [row.id, row]));
function reference(id) {
  const d = original.get(id)?.y[DATA_YEAR];
  return d && !d.dummy && Number.isFinite(d.nai) && Number.isFinite(d.dev) ? d : null;
}

export const schools = courses.map((course) => {
  const { trackingId = course.id } = course;
  return { ...course, trackingId, line: reference(trackingId) };
});
export const available = schools.filter((s) => s.line);
export const areas = ['すべて', '南部', '中部', '北部', '宮古・八重山'];

// 旧データは現行学科に黙って付け替えない。開邦芸術科の旧保存には音楽・美術の区別がない。
export const pastCourses = ['mawashi-f', 'mawashi-arts', 'kaiho-art'].map((id) => {
  const { name, dept, area } = original.get(id);
  return { id: 'old-' + id, trackingId: id, name, dept, area, line: reference(id), past: true };
});

const aliases = {
  那覇国際: 'なはこく なこく 那覇国',
  那覇西: 'なはにし',
  那覇商業: '那商 なしょう',
  那覇工業: '那工 なこう',
  首里: 'しゅりこう',
  浦添商業: '浦商 うらしょう',
  浦添工業: '浦工 うらこう',
  沖縄工業: '沖工 おきこう',
  沖縄水産: '沖水 おきすい',
  豊見城: 'とみぐすく とみこう 豊高',
  豊見城南: 'とみぐすくみなみ とみなん 豊南',
  普天間: 'ふてんま ふてこう 普天',
  北山: 'きたやま',
  南風原: 'はえばる',
  球陽: 'きゅうよう きゅうよー',
  美来工科: '未来工科',
  前原: 'まえはら まえばる',
  与勝: 'よかつ',
  具志川商業: '具商 ぐしょう',
  宮古総合実業: '宮総実 みやそうじつ',
  八重山商工: '八商工 やしょうこう',
  八重山農林: '八農 やのう',
};
const normalize = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(
      /沖縄県立|県立|おきなわけんりつ|けんりつ|高等学校|こうとうがっこう|高校|こうこう(?=$|\s)|[・()]/g,
      ''
    );
const searchIndex = schools.map((s) => {
  const names = [s.name, s.kana].map(normalize);
  const departments = [s.dept, s.deptKana].map(normalize);
  const terms = [
    ...names,
    ...normalize(aliases[s.name] || '')
      .split(' ')
      .filter(Boolean),
  ];
  return {
    s,
    names,
    full: [
      ...terms,
      ...departments,
      ...terms.flatMap((name) => departments.map((department) => name + department)),
      s.area,
    ].join(' '),
  };
});

export function searchSchools(query = '', area = areas[0]) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  // 「なごしょうこう」＋「こうぎょうぎじゅつか」の境界にある「こうこう」は残す。
  const found = searchIndex.filter(
    ({ s, full }) =>
      (area === areas[0] || s.area === area) &&
      terms.every(
        (term) =>
          full.includes(term) || (term.includes('こうこう') && full.includes(term.replace('こうこう', '')))
      )
  );
  if (terms.length) {
    const priority = ({ names }) =>
      names.includes(terms[0]) ? 0 : names.some((n) => n.startsWith(terms[0])) ? 1 : 2;
    found.sort((a, b) => priority(a) - priority(b));
  }
  return found.map((row) => row.s);
}

export function fieldValue(key, raw) {
  const { name, min, max, step, unit } = fields[key];
  const text = String(raw ?? '')
    .normalize('NFKC')
    .trim();
  if (!text) return { value: null };
  const n = Number(text);
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) || !Number.isFinite(n) || n < min || n > max)
    return { error: `${name}は${min}〜${max}${unit}で入力してください。` };
  if (!Number.isInteger(n * (1 / step))) {
    return {
      error:
        step === 1
          ? '5教科合計は整数で入力してください。'
          : `${name}は${step}${unit}刻みで入力してください。`,
    };
  }
  return { value: n };
}

// 5教科×1、実技4教科×1.5。未入力は入力済みの素点の平均で補う（従来の見込み計算）。
export function gradeEstimate(grades) {
  let count = 0,
    sum = 0,
    total = 0,
    missingWeight = 0;
  const years = [0, 0, 0];
  for (let i = 0; i < 27; i++) {
    const factor = i % 9 >= 5 ? 1.5 : 1;
    const n = grades[i];
    if (!n) {
      missingWeight += factor;
      continue;
    }
    count++;
    sum += n;
    years[Math.floor(i / 9)] += n * factor;
    total += n * factor;
  }
  // 平均値の反復加算による 92.5 → 92.499… を避ける。0.5点単位のまま合計して最後に割る。
  const nai = count ? Math.round((total * count + missingWeight * sum) / count) : null;
  return { count, years, total, nai };
}

// 既存の偏差値換算と合否判定式。%は予測モデル上の目安で、調査の合格者割合ではない。
export const score2dev = (score) => Math.max(20, Math.min(80, Math.round(20 + (score / 300) * 60)));
// 丸めの境界まで含めて、換算後に基準を満たす最小の整数点を求める。
export function scoreAtLine(dev) {
  for (let score = 0; score <= 300; score++) if (score2dev(score) >= dev) return score;
  return null;
}
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return sign * y;
}
const Z80 = 0.8416212;
const SIGMA = 4 / Z80;
const NAI_PER_DEV = 2.4;
function probability(margin) {
  const p = 0.5 * (1 + erf((margin / SIGMA + Z80) / Math.SQRT2));
  return Math.max(2, Math.min(98, Math.round(100 * p)));
}
export const distance = (x, y) => Math.round((x - y) * 1e6) / 1e6;
const grade = (x, base, span) =>
  x === null
    ? null
    : x >= base
      ? 'A'
      : x >= base - span
        ? 'B'
        : x >= base - 2 * span
          ? 'C'
          : x >= base - 3 * span
            ? 'D'
            : 'E';
const outOfRange = (key, x) =>
  x !== null && (!Number.isFinite(x) || x < fields[key].min || x > fields[key].max);

export function judge(school, { nai = null, dev = null, rawScore = null, projected = false }) {
  const line = school?.line;
  if (!line || outOfRange('score', rawScore)) return null;
  if (rawScore !== null) dev = score2dev(rawScore);
  if ((nai === null && dev === null) || outOfRange('nai', nai) || outOfRange('dev', dev)) return null;
  const naiGrade = grade(nai, line.nai, 6);
  const devGrade = grade(dev, line.dev, 3);
  const naiGap = nai === null ? null : distance(nai, line.nai);
  const devGap = dev === null ? null : distance(dev, line.dev);
  const margins = [];
  if (nai !== null) margins.push((nai - line.nai) / NAI_PER_DEV);
  if (dev !== null) margins.push(dev - line.dev);
  const margin = margins.reduce((a, b) => a + b, 0) / margins.length;
  const pct = probability(margin);
  // 総合は低い方の判定を採る。両方 A のときだけ上位表示を使う。
  const overall =
    naiGrade === 'A' && devGrade === 'A'
      ? pct >= 90
        ? 'AAA'
        : 'AA'
      : [naiGrade, devGrade].filter(Boolean).sort().at(-1);
  return {
    school,
    nai,
    dev,
    naiGap,
    devGap,
    naiGrade,
    devGrade,
    projected: Boolean(projected && nai !== null),
    inputMode: rawScore === null ? 'dev' : 'score',
    rawScore,
    overall,
    label: overall + '判定',
    pct,
    dataYear: DATA_YEAR,
  };
}

// 判定は低い項目、割合は平均値を使う。両方に隔たりがあるときは差を先に案内する。
// この関数は表示だけを切り替え、判定・試算・保存が参照する値は変更しない。
export function resultCaution(r) {
  if (r.school.line.trackingReviewRequired || r.school.line.verified === false) return 'review';
  if (!r.naiGrade || !r.devGrade) return '';
  const ranks = 'ABCDE';
  const gap = Math.abs(ranks.indexOf(r.naiGrade) - ranks.indexOf(r.devGrade));
  return gap >= 2 || (r.pct >= 80 && (r.naiGap < 0 || r.devGap < 0)) ? 'mixed' : '';
}

export function nearby(result) {
  return available
    .filter((s) => s.id !== result.school.id && s.trackingId !== result.school.trackingId)
    .map((s) => judge(s, result))
    .sort(
      (a, b) => Math.hypot(a.naiGap / NAI_PER_DEV, a.devGap) - Math.hypot(b.naiGap / NAI_PER_DEV, b.devGap)
    );
}

export function restoreResult(saved) {
  if (!saved || typeof saved.schoolId !== 'string') return null;
  const course =
    [...available, ...pastCourses].find((s) => s.id === saved.courseId) ??
    pastCourses.find((s) => s.trackingId === saved.schoolId) ??
    available.find((s) => s.trackingId === saved.schoolId);
  if (!course) return null;
  const read = (n) =>
    n == null || n === ''
      ? null
      : typeof n === 'number'
        ? n
        : typeof n === 'string' && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(n)
          ? Number(n)
          : NaN;
  const result = judge(course, {
    nai: read(saved.nai),
    dev: read(saved.dev),
    projected: saved.projected === true,
    rawScore: saved.inputMode === 'score' ? read(saved.rawScore) : null,
  });
  if (!result) return null;
  return {
    ...result,
    savedAt:
      Number.isSafeInteger(saved.savedAt) && saved.savedAt > 0 && saved.savedAt <= 8640000000000000
        ? saved.savedAt
        : 0,
  };
}

export function snapshot(result) {
  const { school, ...values } = result;
  return {
    ...values,
    schoolId: school.trackingId,
    courseId: school.id,
    schoolName: school.name,
    dept: school.dept,
    savedAt: Date.now(),
  };
}
