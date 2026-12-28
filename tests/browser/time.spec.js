import { test, expect, timeKey } from './helpers.js';

test('入試日から残りを計算し、平日・土日祝、教科別配分、追加時間を設定して保存する', async ({
  page,
  app,
}) => {
  const { click, fill, scene, loc, read } = app;
  await click('#startTime');
  await scene('timeSetup');
  await expect(loc('#timeTargetDate')).toHaveValue('2027-03-03');
  await expect(loc('#timeEndDate')).toHaveValue('2027-03-04');
  await expect(loc('#liveDays')).toHaveText('65');
  await expect(loc('#liveHours')).toHaveText('130');
  await expect(loc('#liveConditions')).toContainText('1日2時間');
  await click('#timeModes [data-mode=split]');
  await expect(loc('#liveHours')).toHaveText('130.5');
  await fill('#timeInputs .hour-row:first-child [type=number]', '2.5');
  await expect(loc('#liveHours')).toHaveText('173.5');
  await click('#timeAllocationSection summary');
  await click('#addSubject');
  await expect(loc('.allocation-row')).toHaveCount(6);
  await fill('#subjectControls .allocation-row:last-child [type=text]', '面接練習');
  await click('#equalize');
  await click('#timeDockBtn');
  await scene('timeResult');
  await expect(loc('#trTotalHours')).toHaveText('173.5');
  await expect(loc('#daySplit')).toContainText('平日 43 日');
  await expect(loc('#trSubjects')).toContainText('面接練習');
  await expect(loc('#trSubjects .allocation-time').first()).toContainText('1日約27分');
  await expect(loc('#trMethod')).toContainText('平日2時間30分・土日祝3時間');
  await expect(loc('#trImpacts')).toContainText('21.5時間');
  await fill('#resultMinutes', 1500);
  await expect(loc('#saveTime')).toBeDisabled();
  await fill('#resultMinutes', 10);
  await expect(loc('#trImpacts')).toContainText('7.17時間');
  await click('#saveTime');
  await scene('home');
  const saved = await read(timeKey);
  expect(saved).toHaveLength(1);
  expect(saved[0].impactMinutes).toBe(10);
  await page.reload();
  await click('.mission-open');
  await expect(loc('#timeModes [data-mode=split]')).toHaveAttribute('aria-pressed', 'true');
  await expect(loc('#liveHours')).toHaveText('173.5');
  await expect(loc('#impactMinutes')).toHaveValue('10');
  await click('#timeAllocationSection summary');
  await expect(loc('#subjectControls .allocation-row:last-child [type=text]')).toHaveValue('面接練習');
  await click('#subjectControls .allocation-row:last-child button');
  await click('#timeDockBtn');
  await click('#saveTime');
  await scene('home');
  expect(await read(timeKey)).toHaveLength(1);
  expect((await read(timeKey))[0].allocations).toHaveLength(5);
});

test('学年別、曜日別、全時間に切り替え、任意の日付と自動日程を区別する', async ({ app }) => {
  const { click, fill, loc, scene } = app;
  await click('#startTime');
  await loc('#timeGrade').selectOption('7');
  await expect(loc('#timeDateStatus')).toContainText('予測日');
  await click('#yearMode');
  await expect(loc('#timeInputs h4')).toHaveCount(2);
  await expect(loc('#timeInputs h4:first-child')).toContainText('中学2年');
  await fill('#timeTargetDate', '2027-02-15');
  await expect(loc('#timeEndDate')).toHaveValue('2027-02-16');
  await expect(loc('#timeDateStatus')).toContainText('手動');
  await click('#restoreAutoDate');
  await expect(loc('#timeTargetDate')).toHaveValue('2028-03-02');
  await loc('#timeGrade').selectOption('8');
  await click('#timeModes [data-mode=weekday]');
  await expect(loc('#timeInputs .hour-row')).toHaveCount(8);
  await fill('#timeInputs .hour-row:first-child [type=number]', 25);
  await expect(loc('#timeDockBtn')).toBeDisabled();
  await fill('#timeInputs .hour-row:first-child [type=number]', 0);
  await expect(loc('#timeDockBtn')).toBeEnabled();
  await click('#scopes [data-scope=all]');
  await expect(loc('#liveHours')).toHaveText('1,560');
  await click('#timeDockBtn');
  await scene('timeResult');
  await expect(loc('#timeAllocationResultCard')).toBeHidden();
  await expect(loc('#timeImpactResultCard')).toBeHidden();
  await click('#editTime');
  await scene('timeSetup');
  await expect(loc('#timeUsableControls')).toBeHidden();
  await click('#scopes [data-scope=usable]');
  await expect(loc('#timeInputs .hour-row:first-child [type=number]')).toHaveValue('0');
});

test('任意の目標と期間。画面の切り替えで入力を失わず、文字をそのまま表示する', async ({ page, app }) => {
  const { click, fill, loc, scene, read } = app;
  await click('[data-dialog=guide]');
  await click('#customGoal');
  await expect(loc('#timeDockBtn')).toBeDisabled();
  await fill('#timeGoalName', '<em>期末</em>テスト');
  await fill('#timeTargetDate', '2026-12-27');
  await expect(loc('#timeDockLock')).toContainText('終了');
  await fill('#timeTargetDate', '2027-01-07');
  await expect(loc('#liveHours')).toHaveText('240');
  await click('#timeUseEndDate');
  await fill('#timeEndDate', '2027-01-07');
  await expect(loc('#timeDockBtn')).toBeDisabled();
  await fill('#timeEndDate', '2027-01-09');
  await click('#timeGoalType [data-type=okinawa_exam]');
  await click('#timeGoalType [data-type=custom]');
  await expect(loc('#timeEndDate')).toHaveValue('2027-01-09');
  await click('#timeDockBtn');
  await expect(loc('#trGoal')).toHaveText('<em>期末</em>テスト');
  await expect(loc('#trGoal em')).toHaveCount(0);
  await click('#saveTime');
  await scene('home');
  await expect(loc('.mission-open')).toContainText('<em>期末</em>テスト');
  await expect(loc('.mission-open em')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2027-01-08T02:00:00+09:00'));
  await page.reload();
  await expect(loc('.mission-open')).toContainText('開催中');
  await click('.mission-open');
  await click('#timeDockBtn');
  await expect(loc('#trDaysLeft')).toHaveText('開催中');
  await click('#timeSaveSkip');
  await scene('home');
  await click('#editSaved');
  await click('.delete-saved');
  await click('#notice .danger');
  await expect(loc('#saved')).toBeHidden();
  expect(await read(timeKey)).toHaveLength(0);
});

test('日本の午前0時、学力検査の初日と2日目、その翌日にカウントを更新する', async ({ page, app }) => {
  const { loc } = app;
  const check = async (utc, text) => {
    await page.clock.setFixedTime(new Date(utc));
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
    await expect(loc('#countValue')).toContainText(text);
  };
  await check('2027-03-02T14:59:00Z', 'あと 1 日');
  await check('2027-03-02T15:00:00Z', '本日 1日目');
  await check('2027-03-03T15:00:00Z', '本日 2日目');
  await check('2027-03-04T15:00:00Z', 'あと');
  await expect(loc('#countLabel')).toContainText('予測');
});

test('複数の目標は日付順にまとめ、管理から終了した項目も個別に削除できる', async ({ page, app }) => {
  const { loc, scene, click, storage, read, judge } = app;
  await page.setViewportSize({ width: 320, height: 568 });
  const goal = (goalName, targetDate) => ({ id: goalName, type: 'custom', goalName, targetDate });
  await storage({
    [timeKey]: [
      goal('終了した目標', '2026-12-20'),
      goal('新学期のテスト', '2027-01-06'),
      goal('今日の目標', '2026-12-28'),
      goal('模試の復習', '2026-12-30'),
    ],
  });
  await page.reload();
  await expect(loc('.saved-card:visible')).toHaveCount(2);
  await expect(loc('.mission-open').first()).toContainText('今日の目標');
  await expect(loc('.mission-open').nth(1)).toContainText('模試の復習');
  await expect(loc('#moreSaved')).toContainText('2件');
  await loc('#moreSaved').press('Enter');
  await expect(loc('.mission-open').nth(2)).toBeFocused();
  await expect(loc('.mission-open').last()).toContainText('終了した目標');
  await click('#moreSaved');
  await judge();
  await click('#targetSavePrimary');
  await scene('home');
  await expect(loc('.saved-card:visible')).toHaveCount(2);
  await expect(loc('#moreSaved')).toContainText('3件');
  await expect(loc('#startJudge')).toBeInViewport();
  await click('#editSaved');
  await expect(loc('.delete-saved:visible')).toHaveCount(5);
  await click('[aria-label="終了した目標を削除"]');
  await click('#notice .danger');
  await expect(loc('.delete-saved:visible')).toHaveCount(4);
  await click('#editSaved');
  await expect(loc('.delete-saved:visible')).toHaveCount(0);
  expect((await read(timeKey)).map((item) => item.goalName)).not.toContain('終了した目標');
  await expect(loc('#moreSaved')).toContainText('2件');
});

test('時間を修正してから「進む」を使っても、範囲外の入力で前の合計を再表示しない', async ({ page, app }) => {
  const { click, fill, scene, loc, read } = app;
  const field = '#timeInputs input[type=number]';
  await click('#startTime');
  await click('#timeDockBtn');
  await scene('timeResult');
  await expect(loc('#trTotalHours')).toHaveText('130');
  await page.goBack();
  await scene('timeSetup');
  await fill(field, 30);
  await expect(loc('#timeDockBtn')).toBeDisabled();
  await page.goForward();
  // ブラウザの履歴も入力画面の位置に戻す。値は消さず、修正できる状態にする。
  await expect.poll(() => page.evaluate(() => history.state.depth)).toBe(1);
  await scene('timeSetup');
  await expect(loc(field)).toHaveValue('30');
  await expect(loc('#timeDockLock')).toContainText('0〜24');
  await expect(loc('#sceneTimeResult')).toBeHidden();
  expect(await read(timeKey)).toBeNull();
  await fill(field, 1);
  await page.goForward();
  await scene('timeResult');
  await expect(loc('#trTotalHours')).toHaveText('65');
  await click('#saveTime');
  await scene('home');
  expect((await read(timeKey))[0].timeValues.average).toBe(1);
});
