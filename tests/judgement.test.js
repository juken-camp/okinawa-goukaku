import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { tracking } from '../data/tracking.js';
import {
  schools,
  available,
  pastCourses,
  searchSchools,
  fieldValue,
  gradeEstimate,
  judge,
  score2dev,
  scoreAtLine,
  restoreResult,
  snapshot,
  nearby,
  resultCaution,
} from '../scripts/judgement.js';

const naha = available.find((s) => s.id === 'naha-f');

test('2027年度の県の比重表にある59校164区分と募集定員を網羅する', () => {
  assert.equal(new Set(schools.map((s) => s.name)).size, 59);
  assert.equal(new Set(schools.map((s) => s.id)).size, 164);
  assert.deepEqual(
    schools.map((s) => s.row).sort((a, b) => a - b),
    Array.from({ length: 164 }, (_, i) => i + 1)
  );
  assert.equal(
    schools.reduce((n, s) => n + s.capacity, 0),
    14720
  );
  assert.equal(available.length, 147);
  for (const s of schools) {
    assert.ok(s.kana && s.name && s.dept);
    assert.ok(s.weight > 0 && s.weight < 10 && s.capacity > 0);
    assert.ok(s.line ? s.line.nai > 0 && s.line.dev >= 20 : s.trackingId === null);
  }
  assert.equal(available.filter((s) => s.line.dataScopeNote).length, 12);
  assert.deepEqual(
    available.filter((s) => s.line.trackingReviewRequired).map((s) => s.id),
    ['nanbusho-ryu']
  );
});

test('校名・読み・半角カナ・通称・学科を検索し、学校名の完全一致を優先する', () => {
  for (const query of ['沖縄県立那覇高等学校', 'なは', 'ナハ', 'ﾅﾊｺｳｺｳ', ' 那覇高校　'])
    assert.equal(searchSchools(query)[0], naha);
  for (const s of schools) {
    assert.ok(searchSchools(s.kana).includes(s), s.kana);
    assert.match(s.deptKana, /^[ぁ-ゖー]+$/);
    assert.ok(searchSchools(s.kana + s.deptKana).includes(s), s.id);
    assert.ok(searchSchools(s.kana + 'こうこう' + s.deptKana).includes(s), s.id);
    assert.ok(searchSchools(s.name + ' ' + s.dept, s.area).includes(s), s.id);
  }
  assert.equal(searchSchools('那商')[0].name, '那覇商業');
  assert.equal(searchSchools('かいほう びじゅつ')[0].id, 'kaiho-art-art');
  assert.equal(searchSchools('ナハフツウカ')[0].id, 'naha-f');
  assert.equal(searchSchools('沖縄県立那覇高校ふつうか')[0].id, 'naha-f');
  assert.equal(searchSchools('ﾅﾊｼｮｳｷﾞｮｳ しょうぎょうか')[0].name, '那覇商業');
  assert.equal(searchSchools('とみぐすく')[0].name, '豊見城');
  assert.equal(searchSchools('沖縄県立開邦高校 美術')[0].id, 'kaiho-art-art');
  assert.equal(searchSchools('八重山', '南部').length, 0);
  assert.equal(searchSchools('不明な学科').length, 0);
  assert.equal(searchSchools('', '宮古・八重山').length, 23);
});

test('未入力、0、全角を区別し、範囲や桁を外れた入力は丸めずエラーにする', () => {
  assert.equal(fieldValue('score', '　０ ').value, 0);
  assert.equal(fieldValue('nai', '１３６．５').value, 136.5);
  assert.equal(fieldValue('dev', '５９．１').value, 59.1);
  for (const field of ['nai', 'score', 'dev']) {
    assert.equal(fieldValue(field, '').value, null);
    for (const s of ['abc', '1e2', '0x20', '-5', 'Infinity', '50.03', '12.5点', '9999'])
      assert.ok(fieldValue(field, s).error);
  }
  for (const [key, n] of [
    ['nai', '165.5'],
    ['score', '300.1'],
    ['dev', '19.9'],
    ['dev', '80.1'],
  ])
    assert.ok(fieldValue(key, n).error);
});

test('実技4教科に1.5倍を適用し、空欄は既知の評定の平均で補う', () => {
  assert.equal(gradeEstimate([]).nai, null);
  for (let i = 1; i <= 5; i++) {
    assert.equal(gradeEstimate(Array(27).fill(i)).nai, i * 33);
    assert.equal(gradeEstimate([i]).nai, i * 33);
  }
  const grades = Array(27).fill(3);
  grades[5] = 4;
  const first = gradeEstimate(grades);
  assert.equal(first.count, 27);
  assert.deepEqual(first.years, [34.5, 33, 33]);
  assert.equal(first.total, 100.5);
  assert.equal(first.nai, 101);
  const partial = gradeEstimate([4, 2]);
  assert.equal(partial.count, 2);
  assert.equal(partial.nai, 99);
});

test('5教科の全301通りと、基準に届く最小の整数点を照合する', () => {
  for (let i = 0; i <= 300; i++) assert.equal(score2dev(i), Math.round(20 + i / 5));
  for (let v = 20; v <= 80; v++) {
    const s = scoreAtLine(v);
    assert.equal(score2dev(s), v);
    if (s > 0) assert.ok(score2dev(s - 1) < v);
  }
  assert.equal(scoreAtLine(59), 193);
  const r = judge(naha, { rawScore: 0 });
  assert.equal(r.dev, 20);
  assert.equal(r.rawScore, 0);
});

test('A〜E・AA・AAA、片方のみ、食い違い、判定できない場合', () => {
  assert.equal(judge(naha, {}), null);
  assert.equal(judge(naha, { nai: 166 }), null);
  assert.equal(judge(naha, { rawScore: 301 }), null);
  assert.equal(judge(naha, { dev: NaN }), null);
  for (const s of schools.filter((s) => !s.line)) assert.equal(judge(s, { nai: 132, dev: 65 }), null);
  assert.equal(judge(naha, { dev: 59 }).overall, 'A');
  assert.equal(judge(naha, { nai: 136, dev: 59 }).overall, 'AA');
  assert.equal(judge(naha, { nai: 136, dev: 59 }).pct, 80);
  assert.equal(judge(naha, { nai: 165, dev: 76 }).overall, 'AAA');
  assert.equal(judge(naha, { dev: 55 }).pct, 50);
  for (const [i, g] of ['A', 'B', 'C', 'D', 'E'].entries()) {
    assert.equal(judge(naha, { nai: 136 - i * 6 }).overall, g);
    assert.equal(judge(naha, { dev: 59 - i * 3 }).overall, g);
  }
  const r = judge(naha, { nai: 131, dev: 55 });
  assert.deepEqual([r.naiGrade, r.devGrade, r.overall, r.pct], ['B', 'C', 'C', 58]);
  assert.equal(resultCaution(r), '');
  assert.equal(resultCaution(judge(naha, { nai: 135.5, dev: 77 })), 'mixed');
  assert.equal(resultCaution(judge(naha, { nai: 165, dev: 48 })), 'mixed');
  assert.equal(
    resultCaution(
      judge(
        available.find((s) => s.id === 'nanbusho-ryu'),
        { nai: 132 }
      )
    ),
    'review'
  );
});

test('比較では同じ値で再計算し、自校と同一の旧区分を除く', () => {
  const s = available.find((s) => s.id === 'kaiho-art-art');
  const c = nearby(judge(s, { rawScore: 189, nai: 119 }));
  assert.equal(c.length, 145);
  for (const r of c) {
    assert.notEqual(r.school.trackingId, s.trackingId);
    assert.deepEqual(r, judge(r.school, { rawScore: 189, nai: 119 }));
  }
});

test('旧版の全判定可能区分を復元し、新旧の学科改編と領域共通値を区別する', () => {
  for (const s of tracking.filter((s) => s.y[2026]?.dev != null)) {
    const r = restoreResult({ schoolId: s.id, nai: 122, dev: 55 });
    assert.equal(r?.school.trackingId, s.id);
  }
  for (const s of [...available, ...pastCourses]) {
    const value = judge(s, { nai: 107, rawScore: 145, projected: true });
    const restored = restoreResult(snapshot(value));
    assert.equal(restored.school, s);
    assert.equal(restored.dev, 49);
    assert.equal(restored.projected, true);
  }
  for (const id of ['mawashi-f', 'mawashi-arts', 'kaiho-art'])
    assert.equal(restoreResult({ schoolId: id, dev: 48 }).school.past, true);
  assert.equal(restoreResult({ schoolId: 'hokuno-na', nai: 120 }).school.id, 'hokuno-agritech');
  for (const input of [
    null,
    {},
    0,
    { schoolId: 'xxx', nai: 131 },
    { schoolId: 'naha-f', nai: 360 },
    { schoolId: 'naha-f', dev: [] },
  ]) {
    assert.equal(restoreResult(input), null);
  }
});

test('旧サイト c3871d4 の判定結果38,100通りと一致する', () => {
  // 旧版の判定関数に同じ入力を与え、下記の順で得た出力を固定。式・年度を変える時は再検証する。
  const hash = createHash('sha256');
  let cases = 0;
  for (const s of [...available, ...pastCourses]) {
    const d = s.line;
    const n = [
      null,
      0,
      99,
      132,
      165,
      ...[-20, -18.5, -18, -12.5, -12, -6.5, -6, -0.5, 0, 7].map((x) => d.nai + x),
    ];
    const v = [
      null,
      20,
      50,
      80,
      ...[-10, -9.1, -9, -6.1, -6, -3.1, -3, -0.1, 0, 1, 3.5, 6, 10].map((x) => d.dev + x),
    ];
    for (const nai of n)
      for (const dev of v) {
        if (nai == null && dev == null) continue;
        const r = judge(s, { nai, dev });
        hash.update(JSON.stringify([s.trackingId, nai, dev, r.overall, r.pct, r.naiGrade, r.devGrade]));
        cases++;
      }
  }
  assert.equal(cases, 38100);
  assert.equal(hash.digest('hex'), '4adcc17de3131ce03ff4b1dfdfd239286dafdf5b2f67e25dbd40c4eda7245743');
});

test('旧版の全159区分の基準値・倍率・品質に関する注記を保持する', () => {
  const keys = ['nai', 'dev', 'rT', 'rI', 'dummy', 'dataScopeNote', 'verified', 'trackingReviewRequired'];
  const values = tracking.map(({ id, y }) => [id, ...keys.map((key) => y[2026][key])]);
  assert.equal(values.length, 159);
  const hash = createHash('sha256').update(JSON.stringify(values)).digest('hex');
  assert.equal(hash, 'f5f0ff7c7beef6f5d9b288d388b328d3ff5fca1e108ae193ec9645af10c7c4ab');
});

test('部分入力の平均で補った見込み点は、0.5点ちょうどを切り上げる', () => {
  // 主要4教科 2,3,3,3 と実技1教科 3。15.5 + (14/5) × 27.5 = 92.5
  assert.equal(gradeEstimate([0, 2, 3, 3, 3, 3]).nai, 93);
  // 主要5教科・実技4教科の入力数、評定の合計、学年を変えて整数計算と照合。
  const major = [],
    practical = [];
  for (let i = 0; i < 27; i++) (i % 9 < 5 ? major : practical).push(i);
  for (let regular = 0; regular <= major.length; regular++) {
    for (let arts = 0; arts <= practical.length; arts++) {
      const slots = [...major.slice(0, regular), ...practical.slice(0, arts)];
      const count = slots.length;
      if (!count) continue;
      for (let extra = 0; extra <= count * 4; extra++) {
        const grades = Array(27).fill(0);
        slots.forEach((slot, i) => {
          grades[slot] = 1 + Math.min(4, Math.max(0, extra - i * 4));
        });
        const doubled = grades.reduce((n, g, i) => n + g * (i % 9 < 5 ? 2 : 3), 0);
        const missing = 66 - regular * 2 - arts * 3;
        const projected = doubled * count + missing * (count + extra);
        const expected = Math.floor((projected + count) / (2 * count));
        assert.equal(gradeEstimate(grades).nai, expected, grades.join(','));
      }
    }
  }
});
