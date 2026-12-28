import { test, expect, targetKey } from './helpers.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

test('入力値・学校名をURLや計測イベントに含めない', async ({ page, app }) => {
  const { judge, click, scene, requests } = app;
  await page.evaluate(() => {
    window.actions = [];
    window.gtag = (...values) => window.actions.push(values);
  });
  await judge();
  await click('#tryPanel summary');
  await expect.poll(async () => page.evaluate(() => window.actions.at(-1)[1])).toBe('target_try');
  await click('#compareButton');
  await click('#compare [data-close]');
  await click('#targetSavePrimary');
  await scene('home');
  await click('.mission-open');
  await scene('result');
  const events = await page.evaluate(() => window.actions);
  const keys = [
    'target_start',
    'target_school',
    'target_next',
    'target_result',
    'target_try',
    'target_compare',
    'target_save',
    'target_resume',
  ];
  expect(events).toEqual(keys.map((key) => ['event', key]));
  expect(requests.every((url) => !url.includes('?'))).toBeTruthy();
  expect(requests.filter((s) => s.includes('/school-images/'))).toHaveLength(0);
  expect(requests.some((s) => s.includes('/assets/campuses.webp'))).toBeTruthy();
  await expect(page).toHaveTitle(/沖縄県立高校入試 合格判定シミュレーター/);
  await expect(page).not.toHaveTitle(/那覇/);
});

test('保存できない端末でも操作を続けられ、保存成功と誤表示しない', async ({ page, app }) => {
  const { judge, click, loc, scene } = app;
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('unavailable', 'SecurityError');
      },
    })
  );
  await page.reload();
  await judge();
  await click('#targetSavePrimary');
  await expect(loc('#toast')).toContainText('保存できません');
  await scene('result');
  await click('#targetSaveSkip');
  await scene('home');
  await expect(loc('#saved')).toBeHidden();
});

test('キーボードのみで確定し、戻る・修正・再判定できる', async ({ page, app }) => {
  const { loc, scene, read } = app;
  await loc('#startJudge').press('Enter');
  await scene('school');
  await loc('#schoolSearch').fill('なは高校');
  await loc('#schoolSearch').press('ArrowDown');
  await expect(loc('[data-id=naha-f]')).toBeFocused();
  await page.keyboard.press('Enter');
  await scene('nai');
  await loc('#naishinInput').fill('131');
  await loc('#naishinInput').press('ArrowUp');
  await expect(loc('#naishinInput')).toHaveValue('131.5');
  await loc('#naishinInput').press('Enter');
  await loc('#devInput').fill('56');
  await loc('#devInput').press('Enter');
  await scene('result');
  await expect(loc('#rSchoolTag')).toBeFocused();
  await page.goBack();
  await scene('dev');
  await expect(loc('#devInput')).toHaveValue('56');
  await loc('#devInput').fill('59');
  await loc('#devInput').press('Enter');
  await scene('result');
  await expect(loc('#breakdown')).toContainText('現在 59');
  expect(await read(targetKey)).toBeNull();
});

test('戻る操作で演出を中止し、二重判定を防ぐ', async ({ page, app }) => {
  const { loc, click, choose, fill, scene } = app;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await choose();
  await fill('#naishinInput', '132');
  await click('#nextDev');
  await fill('#devInput', '60');
  await click('#dockBtn');
  await expect(loc('#scanStage')).toBeVisible();
  await page.goBack();
  await scene('nai');
  await expect(loc('#scanStage')).toBeHidden();
  await expect(loc('main')).not.toHaveAttribute('inert', '');
  await click('#nextDev');
  await click('#dockBtn');
  await scene('result');
  await expect(loc('#rLetter')).toHaveText('B');
  await expect(loc('#undoResult')).toBeHidden();
});

test('テーマと音の選択、説明ダイアログのフォーカス、学校画像の出典', async ({ page, app }) => {
  const { loc, click } = app;
  await expect(loc('#fxToggle')).toHaveAttribute('aria-pressed', 'false');
  await click('#themeToggle');
  await click('#fxToggle');
  await page.reload();
  await expect(loc('html')).toHaveAttribute('data-theme', 'light');
  await expect(loc('#fxToggle')).toHaveAttribute('aria-pressed', 'true');
  await click('#fxToggle');
  const help = loc('[data-dialog=guide]');
  await help.press('Enter');
  await expect(loc('#guide [data-close]')).toBeFocused();
  await click('#guide [data-dialog=method]');
  await expect(loc('#method')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(loc('#guide')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await click('[data-dialog=credits]');
  await expect(loc('#creditLinks a:first-child')).toHaveCount(57);
});

for (const theme of ['night', 'light']) {
  test(`${theme} 主要画面のアクセシビリティ自動検査`, async ({ page, app }) => {
    test.setTimeout(120000);
    const { loc, click, fill, scene } = app;
    const errors = [];
    await page.setViewportSize({ width: 390, height: 844 });
    if (theme === 'light') await click('#themeToggle');
    const addAxe = () => page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const audit = async (name) => {
      const violations = await page.evaluate(async () => {
        await document.fonts.ready;
        const r = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
          },
        });
        return r.violations.map((v) => ({
          id: v.id,
          target: v.nodes[0].target,
          reason: v.nodes[0].failureSummary,
        }));
      });
      if (violations.length) errors.push({ name, violations });
    };
    await addAxe();
    await audit('ホーム');
    await click('[data-dialog=guide]');
    await audit('使い方');
    await click('#guide [data-close]');
    await loc('#sceneTitle details').evaluateAll((ds) => ds.forEach((d) => (d.open = true)));
    await audit('出典とFAQ');
    await click('#startJudge');
    await audit('学校検索');
    await fill('#schoolSearch', 'なは');
    await click('.school-row');
    await fill('#naishinInput', '131');
    await audit('内申点');
    await click('#toggleCalc');
    await click('#bulkButtons button:nth-child(4)');
    await audit('評定');
    await click('#toggleDirect');
    await click('#nextDev');
    await fill('#devInput', '55');
    await audit('学力');
    await click('#dockBtn');
    await scene('result');
    await audit('判定結果');
    await click('#tryPanel summary');
    await audit('試算');
    await click('#compareButton');
    await audit('比較');
    await click('#compare [data-close]');
    await click('[data-dialog=share]');
    await audit('共有');
    await click('#share [data-close]');
    await click('#targetSavePrimary');
    await scene('home');
    await audit('保存後');
    await click('#startTime');
    await click('#timeAllocationSection summary');
    await audit('時間設定');
    await click('#timeDockBtn');
    await audit('時間結果');
    await page.goto('/privacy.html');
    await addAxe();
    await audit('プライバシー');
    expect(errors).toEqual([]);
  });
}

test('高校の公式情報は明示操作で別タブに開き、入力値・参照元を渡さない', async ({ page, app }) => {
  const { judge, click, scene, fill, loc } = app;
  await page.evaluate(() => {
    window.outbound = [];
    window.open = (...params) => window.outbound.push(params);
  });
  await judge();
  await expect(loc('[data-school-page]')).toBeVisible();
  expect(await page.evaluate(() => window.outbound)).toHaveLength(0);
  await click('[data-school-page]');
  await scene('result');
  await click('#switchSchool');
  await fill('#schoolSearch', 'とまり やかん');
  await click('[data-id="tomari-night"]');
  await click('#notice [data-school-page]');
  expect(await page.evaluate(() => window.outbound)).toEqual([
    ['https://naha-h-hs.note.jp/', '_blank', 'noopener,noreferrer'],
    ['https://teiji-tomari-h-hs.note.jp/', '_blank', 'noopener,noreferrer'],
  ]);
});

test('計測タグを使えなくても判定と時間計算は続けられる', async ({ page, app }) => {
  const { loc, judge, scene, click } = app;
  await page.evaluate(() => {
    window.gtag = () => {
      throw new Error('blocked');
    };
  });
  await judge();
  await expect(loc('#rLetter')).toHaveText('C');
  await click('#planTime');
  await click('#timeDockBtn');
  await scene('timeResult');
  await click('#timeSaveSkip');
  await scene('result');
  await expect(loc('#rLetter')).toHaveText('C');
});

test('共用端末で保存せずホームに戻った後は、進む操作や次の判定で前の成績が再表示されない', async ({
  page,
  app,
}) => {
  const { judge, click, scene, loc, read, choose } = app;
  await judge();
  await click('#targetSaveSkip');
  await scene('home');
  expect(await read(targetKey)).toBeNull();
  for (let i = 0; i < 4; i++) {
    await page.goForward();
    await scene('home');
    await expect(loc('#sceneResult')).toBeHidden();
    await expect(loc('#saved')).toBeHidden();
  }
  await choose('shuri-f', 'しゅり');
  await expect(loc('#naishinInput')).toHaveValue('');
  await click('#nextDev');
  await expect(loc('#devInput')).toHaveValue('');
  await expect(loc('#scoreInput')).toHaveValue('');
});
