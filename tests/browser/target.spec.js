import { test, expect, targetKey, timeKey } from './helpers.js';

test('初訪問から判定。保存を押すまで成績は端末内にも残さない', async ({ page, app }) => {
  const { loc, scene, judge, read, click, fill } = app;
  await expect(loc('dialog[open]')).toHaveCount(0);
  await expect(loc('#startJudge')).toBeInViewport();
  await expect(loc('#startTime')).toBeInViewport();
  await expect(loc('#countValue')).toContainText('65');
  await judge('１３１', '５５');
  await expect(loc('#rSchoolTag')).toHaveText('那覇高校');
  await expect(loc('#rLetter')).toHaveText('C');
  await expect(loc('#rPctNum')).toHaveText('58');
  await expect(loc('#breakdown')).toContainText('あと5点');
  await expect(loc('#breakdown')).toContainText('あと4');
  await expect(loc('#courseFacts')).toContainText('400人');
  expect(await read(targetKey)).toBeNull();
  expect(await page.evaluate(() => Object.keys(history.state).sort())).toEqual(['boot', 'depth']);
  expect(page.url()).toMatch(/4413\/$/);
  await click('#targetSavePrimary');
  await scene('home');
  expect((await read(targetKey)).courseId).toBe('naha-f');
  await page.reload();
  await expect(loc('#savedMissionList')).toContainText('那覇高校');
  await expect(loc('.saved-metrics')).toContainText('内申 B −5点');
  await expect(loc('.saved-metrics')).toContainText('学力 C −4');
  await click('.update-target');
  await fill('#naishinInput', '136');
  await click('#nextDev');
  await expect(loc('#devInput')).toHaveValue('55');
  await click('#dockBtn');
  await expect(loc('#vsLast')).toContainText('内申 +5点');
  await click('#targetSaveSkip');
  await scene('home');
  expect((await read(targetKey)).nai).toBe(131);
  await click('#editSaved');
  await click('.delete-saved');
  await click('#notice .confirm-tools [data-close]');
  expect((await read(targetKey)).nai).toBe(131);
  await click('.delete-saved');
  await click('#notice .danger');
  await expect(loc('#saved')).toBeHidden();
  expect(await read(targetKey)).toBeNull();
});

test('入力方法の切り替え、評定の見込み、試算の適用と取り消し', async ({ app }) => {
  const { loc, click, fill, choose, read, scene } = app;
  await choose();
  await click('#toggleCalc');
  await click('#bulkButtons button[data-grade="4"]');
  await expect(loc('#estimate')).toContainText('132');
  await expect(loc('#countGrades')).toContainText('9/27');
  await click('#years button[data-year="1"]');
  await click('#gradeRows [data-subject="5"] [data-grade="5"]');
  await expect(loc('#countGrades')).toContainText('10/27');
  await click('#clearYear');
  await click('#nextDev');
  await click('#toggleScore');
  await fill('#scoreInput', '190');
  await click('#dockBtn');
  await expect(loc('#scopeNote')).toContainText('未入力の評定');
  await expect(loc('#breakdown')).toContainText('簡易偏差値 58');
  await click('#tryPanel summary');
  await click('#trialFields .trial-field:first-child button');
  await click('#trialFields .trial-field:last-child button');
  await expect(loc('#trialResult')).toContainText('AA判定');
  await expect(loc('#trialResult')).toContainText('80%');
  await expect(loc('#rLetter')).toHaveText('B');
  await click('#resetTrial');
  await expect(loc('#useTrial')).toBeDisabled();
  await click('#trialFields .trial-field:last-child button');
  await click('#useTrial');
  await expect(loc('#breakdown')).toContainText('193点');
  await click('#undoResult');
  await expect(loc('#breakdown')).toContainText('190点');
  await click('#editInput');
  await scene('nai');
  await expect(loc('#panelCalc')).toBeVisible();
  await expect(loc('#countGrades')).toContainText('9/27');
  expect(await read(targetKey)).toBeNull();
});

test('内申点の省略・空のままの判定・入力範囲・0点・片方の判定', async ({ app }) => {
  const { loc, click, fill, choose, scene } = app;
  await choose();
  await fill('#naishinInput', '166');
  await click('#nextDev');
  await expect(loc('#naishinError')).toContainText('165');
  await fill('#naishinInput', '99.2');
  await expect(loc('#naishinError')).toContainText('0.5');
  await click('#panelDirect .clear');
  await click('#nextDev');
  await click('#dockBtn');
  await expect(loc('#devError')).toContainText('未入力');
  await fill('#devInput', '19.9');
  await click('#dockBtn');
  await expect(loc('#devError')).toContainText('20');
  await click('#toggleScore');
  await fill('#scoreInput', '120.5');
  await expect(loc('#scoreError')).toContainText('整数');
  await fill('#scoreInput', 0);
  await click('#dockBtn');
  await scene('result');
  await expect(loc('#rScope')).toHaveText('学力だけの目安');
  await expect(loc('#breakdown')).toContainText('5教科 0点');
  await click('#breakdown button:first-child');
  await scene('nai');
  await fill('#naishinInput', '135.5');
  await click('#nextDev');
  await click('#panelScore .clear');
  await expect(loc('#dockBtn')).toContainText('内申点だけ');
  await click('#dockBtn');
  await expect(loc('#rScope')).toHaveText('内申点だけの目安');
  await expect(loc('#nextGoal')).toContainText('0.5点');
});

test('地域、学科名、空検索、判定対象外、検索語の保持', async ({ page, app }) => {
  const { loc, click, fill, scene } = app;
  await click('#startJudge');
  await expect(loc('.school-group')).toHaveCount(59);
  await expect(loc('.school-row')).toHaveCount(164);
  await click('#areaTabs [data-area="北部"]');
  await fill('#schoolSearch', 'なは');
  await expect(loc('#emptySearch')).toBeVisible();
  await expect(loc('#resetSearch')).toContainText('地域を広げて');
  await click('#resetSearch');
  await expect(loc('#schoolSearch')).toHaveValue('なは');
  await expect(loc('[data-id=naha-f]')).toBeVisible();
  await fill('#schoolSearch', 'マワシ');
  await click('[data-id="mawashi-arts"]');
  await expect(loc('#notice')).toContainText('判定対象外');
  await expect(loc('#notice')).toContainText('募集定員');
  await page.keyboard.press('Escape');
  await fill('#schoolSearch', '美術');
  await loc('#schoolSearch').press('Enter');
  await expect(loc('#schoolNote')).toContainText('共通値');
  await page.goBack();
  await scene('school');
  await expect(loc('#schoolSearch')).toHaveValue('美術');
  await expect(loc('[data-id=kaiho-art-art]')).toHaveAttribute('aria-current', 'true');
});

test('同じ成績で比較し、元の結果に戻れる。共有は既定で学校名を含まない', async ({ page, app }) => {
  const { loc, click, fill, judge, read } = app;
  await judge();
  await click('#compareButton');
  await expect(loc('#nearbyList button')).toHaveCount(146);
  await click('#compareAreas [data-area="中部"]');
  await fill('#compareSearch', '八重山');
  await expect(loc('#compareHint')).toContainText('ありません');
  await click('#compareAreas [data-area="すべて"]');
  await fill('#compareSearch', '首里 普通');
  await click('#nearbyList button');
  await expect(loc('#rSchoolTag')).toHaveText('首里高校');
  await expect(loc('#breakdown')).toContainText('131点');
  await click('#undoResult');
  await expect(loc('#rSchoolTag')).toHaveText('那覇高校');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    })
  );
  await click('[data-dialog=share]');
  await expect(loc('#shareText')).not.toContainText('那覇');
  await click('#copyBtn');
  expect(await page.evaluate(() => window.copied)).toContain('C判定');
  await click('#includeSchool');
  await expect(loc('#shareText')).toContainText('那覇高校 普通科');
  await expect(loc('#shareText')).not.toContainText('131');
  await click('#share [data-close]');
  await click('[data-dialog=share]');
  await expect(loc('#includeSchool')).not.toBeChecked();
  expect(await read(targetKey)).toBeNull();
});

test('成績に開きがある場合は試算値を説明と併せて表示する', async ({ app }) => {
  const { loc, click, judge } = app;
  await judge('165', '48');
  await expect(loc('#rLetter')).toHaveText('E');
  await expect(loc('#rPctNum')).toBeHidden();
  await expect(loc('#rPriority')).toContainText('偏差値 あと11');
  await click('#referencePct summary');
  await expect(loc('#referencePct p')).toContainText('平均');
  await click('[data-dialog=share]');
  await expect(loc('#shareText')).not.toContainText('%');
  await click('#share [data-close]');
  await click('#targetSavePrimary');
  await expect(loc('.mission-open')).toContainText('参考判定');
  await expect(loc('.mission-open')).not.toContainText('%');
});

test('時間計算を経由しても未保存の判定を保持する', async ({ app }) => {
  const { loc, click, judge, read, scene } = app;
  await judge();
  await click('#planTime');
  await click('#timeDockBtn');
  await expect(loc('#saveTime')).toContainText('判定へ戻る');
  await click('#saveTime');
  await scene('result');
  await expect(loc('#rPctNum')).toHaveText('58');
  expect(await read(targetKey)).toBeNull();
  expect(await read(timeKey)).toHaveLength(1);
  await click('#targetSavePrimary');
  await scene('home');
  await expect(loc('.saved-card')).toHaveCount(2);
});

test('旧版の判定を現在の区分に誤って引き継がない', async ({ page, app }) => {
  const { loc, click, storage } = app;
  await storage({
    [targetKey]: { schoolId: 'mawashi-arts', nai: 130, dev: 50, inputMode: 'dev', overall: 'AAA', pct: 99 },
  });
  await page.reload();
  await expect(loc('#saved')).toContainText('旧区分');
  await click('.mission-open');
  await expect(loc('#scopeNote')).toContainText('旧区分');
  await expect(loc('#courseFacts')).toContainText('2026年度');
  await expect(loc('#rPctNum')).not.toHaveText('99');
});

test('入力済み5教科の見込み92.5点を93点にし、教科の値は保存しない', async ({ app }) => {
  const { choose, click, loc, read, scene } = app;
  await choose();
  await click('#toggleCalc');
  for (const i of [1, 2, 3, 4, 5]) await click(`[data-subject="${i}"] [data-grade="${i === 1 ? 2 : 3}"]`);
  await expect(loc('#estimate')).toContainText('93');
  await click('#nextDev');
  await click('#dockBtn');
  await scene('result');
  await expect(loc('#scopeNote')).toContainText('平均');
  await expect(loc('#breakdown')).toContainText('現在 93点');
  await click('#targetSavePrimary');
  const saved = await read(targetKey);
  expect(saved.nai).toBe(93);
  expect(saved.projected).toBeTruthy();
  expect(saved.grades).toBeUndefined();
});
